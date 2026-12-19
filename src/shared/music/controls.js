import { profile } from '../profile.js';
import { attrOf, openMoreInfo, stateOf } from '../ha.ts';
import { clamp } from '../num.ts';
import { playPosition, rememberSeek, trackTime } from './model.js';

/**
 * Makes the players in `root` work. ctx() gives { hass, call(domain, service, data), card, library(id) }:
 * `card` for HA's details dialog, `library(id)` opens the music library for a player.
 * The volume is sent when the slider is let go. volumeDrag(active) holds redraws until HA catches up.
 */
export function bindPlayer(root, ctx) {
  let pointer = null;
  let release;
  root.addEventListener('pointerdown', (ev) => {
    if (!ev.target.classList?.contains('pl-v')) return;
    clearTimeout(release);
    pointer = ev.pointerId;
    ctx().volumeDrag(true);
    // Native range inputs capture the pointer during a drag, including outside the card.
  });
  const finish = (ev) => {
    if (pointer !== ev.pointerId) return;
    pointer = null;
    release = setTimeout(() => ctx().volumeDrag(false), ev.type === 'pointercancel' ? 0 : 600);
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(type, finish);

  const playerOf = (el) => {
    const pl = el.closest && el.closest('.pl');
    return pl && pl.getAttribute('data-ent');
  };
  root.addEventListener('click', (ev) => {
    const el = ev.target.closest && ev.target.closest('[data-pl]');
    const id = el && playerOf(el);
    if (!id) return;
    ev.stopPropagation();
    const { hass, call, card, library } = ctx();
    const media = (service, data = {}) => call('media_player', service, { entity_id: id, ...data });
    const act = el.getAttribute('data-pl');
    if (act === 'pp') media('media_play_pause');
    else if (act === 'prev') media('media_previous_track');
    else if (act === 'next') media('media_next_track');
    else if (act === 'shuf') media('shuffle_set', { shuffle: !attrOf(hass, id, 'shuffle') });
    else if (act === 'mute') toggleMute(call, hass, id);
    else if (act === 'power') media(stateOf(hass, id) === 'off' ? 'turn_on' : 'turn_off');
    else if (act === 'info') openMoreInfo(card, id);
    else if (act === 'lib') {
      if (profile.devices.music_library === 'music_assistant') library(id);
      else openMoreInfo(card, id);
    }
    else if (act === 'seek') {
      const duration = parseFloat(attrOf(hass, id, 'media_duration'));
      if (!(duration > 0)) return;
      const box = el.getBoundingClientRect();
      const f = clamp((ev.clientX - box.left) / (box.width || 1), 0, 1);
      media('media_seek', { seek_position: Math.round(f * duration) });
      rememberSeek(id, f * duration);
      tickPlayers(root, hass);
    }
  });
  root.addEventListener('input', (ev) => {
    const el = ev.target;
    if (el.classList && el.classList.contains('pl-v')) el.style.setProperty('--p', `${el.value}%`);
  });
  root.addEventListener('change', (ev) => {
    const el = ev.target;
    const id = el.classList && el.classList.contains('pl-v') && playerOf(el);
    if (id) setVolume(ctx().call, id, el.value);
  });
}

/** Moves the progress bars and times of the players in `root` to where the tracks are now. Call every second. */
export function tickPlayers(root, hass) {
  if (!root || !hass) return;
  root.querySelectorAll('.pl[data-ent]').forEach((pl) => {
    const prog = pl.querySelector('.pl-prog');
    if (!prog) return;
    const pos = playPosition(hass, pl.getAttribute('data-ent'));
    prog.classList.toggle('off', !pos);
    if (!pos) return;
    prog.querySelector('i').style.width = `${((pos.position / pos.duration) * 100).toFixed(2)}%`;
    prog.querySelector('.pl-pos').textContent = trackTime(pos.position);
    prog.querySelector('.pl-dur').textContent = `-${trackTime(pos.duration - pos.position)}`;
  });
}

export const toggleMute = (call, hass, id) => call('media_player', 'volume_mute', { entity_id: id, is_volume_muted: !attrOf(hass, id, 'is_volume_muted') });

/** Sets the volume from a 0–100 slider value. */
export const setVolume = (call, id, value) => call('media_player', 'volume_set', { entity_id: id, volume_level: clamp(parseInt(value, 10) / 100, 0, 1) });
