import { isMissing, attrOf, openMoreInfo, stateOf } from '../../core/ha.ts';
import type { HassStates, ServiceData } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';
import { say } from '../../core/say.ts';
import { canDo, playPosition, rememberSeek, trackTime } from '../../devices/player/player.ts';

type Call = (domain: string, service: string, data: ServiceData) => unknown;
/** What a tap on Repeat asks for, by how it is now. */
const NEXT_REPEAT: Record<string, string> = { off: 'all', all: 'one', one: 'off' };
/** How many seconds a key goes on or back in a song. */
const SEEK_KEYS: Record<string, number> = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 30, PageDown: -30 };

interface PlayerContext {
  hass?: HassStates | undefined;
  call: Call;
  card: EventTarget;
  /** Opens the library for a player. Returns false when it has none: then its details open. */
  library(id: string): boolean;
  volumeDrag(active: boolean): void;
}

/**
 * Makes the players in `root` work. ctx() gives { hass, call(domain, service, data), card, library(id) }: `card` for
 * HA's details dialog.
 * The volume is sent when the slider is let go. volumeDrag(active) holds redraws until HA catches up.
 */
export function bindPlayer(root: ShadowRoot | HTMLElement, ctx: () => PlayerContext) {
  let pointer: number | null = null;
  let release: ReturnType<typeof setTimeout> | undefined;
  root.addEventListener('pointerdown', (ev) => {
    if (!(ev instanceof PointerEvent && ev.target instanceof Element && ev.target.classList.contains('pl-v'))) return;
    clearTimeout(release);
    pointer = ev.pointerId;
    ctx().volumeDrag(true);
    // Native range inputs capture the pointer during a drag, including outside the card.
  });
  const finish = (ev: Event) => {
    if (!(ev instanceof PointerEvent) || pointer !== ev.pointerId) return;
    pointer = null;
    release = setTimeout(() => ctx().volumeDrag(false), ev.type === 'pointercancel' ? 0 : 600);
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(type, finish);

  const playerOf = (el: Element) => {
    const pl = el.closest && el.closest('.pl');
    return pl && pl.getAttribute('data-ent');
  };
  const seek = (id: string, position: number) => {
    const { hass, call } = ctx();
    call('media_player', 'media_seek', { entity_id: id, seek_position: Math.round(position) });
    rememberSeek(id, position);
    tickPlayers(root, hass);
  };
  root.addEventListener('click', (ev) => {
    const el = ev.target instanceof Element ? ev.target.closest('[data-pl]') : null;
    const id = el && playerOf(el);
    if (!el || !id) return;
    ev.stopPropagation();
    const { hass, call, card, library } = ctx();
    const media = (service: string, data: ServiceData = {}) => call('media_player', service, { entity_id: id, ...data });
    const act = el.getAttribute('data-pl');
    if (act !== 'lib' && act !== 'info' && isMissing(stateOf(hass, id))) return;
    if (act === 'pp') media('media_play_pause');
    else if (act === 'stop' && canDo(hass, id, 'stop')) media('media_stop');
    else if (act === 'prev') media('media_previous_track');
    else if (act === 'next') media('media_next_track');
    else if (act === 'shuf') media('shuffle_set', { shuffle: !attrOf(hass, id, 'shuffle') });
    else if (act === 'rep') media('repeat_set', { repeat: NEXT_REPEAT[String(attrOf(hass, id, 'repeat') || 'off')] ?? 'off' });
    else if (act === 'mute') toggleMute(call, hass, id);
    else if (act === 'power') media(stateOf(hass, id) === 'off' ? 'turn_on' : 'turn_off');
    else if (act === 'info') openMoreInfo(card, id);
    else if (act === 'lib') {
      if (!library(id)) openMoreInfo(card, id);
    }
    else if (act === 'seek' && ev instanceof MouseEvent) {
      const duration = parseFloat(String(attrOf(hass, id, 'media_duration')));
      if (!(duration > 0)) return;
      const box = el.getBoundingClientRect();
      seek(id, clamp((ev.clientX - box.left) / (box.width || 1), 0, 1) * duration);
    }
  });
  root.addEventListener('keydown', (ev) => {
    if (!(ev instanceof KeyboardEvent && ev.target instanceof Element && ev.target.matches('[data-pl=seek]'))) return;
    const id = playerOf(ev.target);
    const now = id && playPosition(ctx().hass, id);
    if (!id || !now) return;
    const to = { Home: 0, End: now.duration - 1 }[ev.key] ?? now.position + (SEEK_KEYS[ev.key] ?? NaN);
    if (Number.isNaN(to)) return;
    ev.preventDefault();
    ev.stopPropagation();
    seek(id, clamp(to, 0, now.duration - 1));
  });
  root.addEventListener('input', (ev) => {
    const el = ev.target;
    if (el instanceof HTMLInputElement && el.classList.contains('pl-v')) {
      el.style.setProperty('--p', `${el.value}%`);
      const value = el.parentElement?.querySelector('.pl-n');
      if (value) value.textContent = `${el.value}%`;
    }
  });
  root.addEventListener('change', (ev) => {
    const el = ev.target;
    if (!(el instanceof HTMLInputElement) || !el.classList.contains('pl-v')) return;
    const id = playerOf(el);
    if (id) setVolume(ctx().call, id, el.value);
  });
}

/** Moves the progress bars and times of the players in `root` to where the tracks are now. Call every second, and after each drawing. */
export function tickPlayers(root: ShadowRoot | HTMLElement | undefined, hass: HassStates | undefined) {
  if (!root || !hass) return;
  root.querySelectorAll('.pl[data-ent]').forEach((pl) => {
    const prog = pl.querySelector('.pl-prog');
    if (!prog) return;
    const pos = playPosition(hass, pl.getAttribute('data-ent') ?? undefined);
    prog.classList.toggle('off', !pos);
    const bar = prog.querySelector('i');
    const elapsed = prog.querySelector('.pl-pos');
    const left = prog.querySelector('.pl-dur');
    if (bar) bar.style.width = `${pos ? ((pos.position / pos.duration) * 100).toFixed(2) : 0}%`;
    if (elapsed) elapsed.textContent = trackTime(pos?.position ?? 0);
    if (left) left.textContent = pos ? `-${trackTime(pos.duration - pos.position)}` : '';
    const slider = prog.querySelector('[role=slider]');
    if (!slider) return;
    const { position = 0, duration = 0 } = pos ?? {};
    const text = say('{time} of {all}', { time: trackTime(position), all: trackTime(duration) });
    const values = { valuemin: 0, valuemax: Math.round(duration), valuenow: Math.round(position), valuetext: text };
    for (const [name, value] of Object.entries(values)) slider.setAttribute(`aria-${name}`, String(value));
  });
}

export const toggleMute = (call: Call, hass: HassStates | undefined, id: string) =>
  call('media_player', 'volume_mute', { entity_id: id, is_volume_muted: !attrOf(hass, id, 'is_volume_muted') });

/** Sets the volume from a 0–100 slider value. */
export const setVolume = (call: Call, id: string, value: string | number) =>
  call('media_player', 'volume_set', { entity_id: id, volume_level: clamp(parseInt(String(value), 10) / 100, 0, 1) });
