// What the taps and drags on a room's lights do (room.ts), and the panel that sets one lamp (adjust.ts). A card has one of
// these, tells it which room is open, and draws nothing over a bar while `dragging`.

import { openMoreInfo } from '../../core/ha.ts';
import type { ServiceData } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { dragBrightness, sameLightTargets } from '../../devices/light/brightness.ts';
import { lampState, lampTarget, roomLights } from '../../devices/light/lamps.ts';
import { lightMembers, switchLights } from '../../devices/light/lights.ts';
import { lampsIn } from '../../devices/light/room-lights.ts';
import type { LightRow } from '../../devices/light/room-lights.ts';
import type { HomeLamp } from '../../home/home.ts';
import type { CardHost } from '../../ui/host.ts';
import { draw } from '../../ui/html.ts';
import { bindLevelKeys, dragLevel } from '../../ui/level-bar.ts';
import { adjustHtml } from './adjust.ts';
import { asOneLight } from './model.ts';

export type LightHost = Pick<CardHost, 'home' | 'hass' | 'call' | 'report' | 'toast' | 'shadowRoot'> & EventTarget & {
  /** Shows some lights at another level before they are at it, while a bar is held. `null`: it was let go. */
  previewLights?(ids: readonly string[] | null, level?: number): void;
};
type Lights = Pick<HomeLamp, 'name' | 'lights'>;

/** Anything on turns the room off, else every lamp that answers goes on. The home may have taken every lamp out of that: then none is offline. */
export function toggleRoom(card: LightHost, row: Pick<LightRow, 'name' | 'lamps' | 'groups'>) {
  const { name } = row;
  const { anyOn, ids, off } = roomLights(card.hass, row);
  if (ids.length) {
    void card.report(card.call(...(anyOn ? switchLights('turn_off', off) : switchLights('turn_on', ids))),
      say(anyOn ? '{name} lights off' : '{name} lights on', { name }));
  } else card.toast(say(row.lamps.length ? '{name} lights are offline' : 'The lights of {name} each have a button of their own', { name }));
}

export function toggleLamp(card: LightHost, lamp: Lights) {
  const { on, na } = lampState(card.hass, lamp);
  if (na) card.toast(say('{name} is offline', { name: lamp.name }));
  else void card.call(...switchLights(on ? 'turn_off' : 'turn_on', lampTarget(card.hass, lamp)));
}

export class LightControls {
  /** A bar is held, or was let go so shortly ago that Home Assistant hasn't said the new value yet. */
  dragging = false;
  private card: LightHost;
  private open: () => LightRow | undefined;
  private released: () => void;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private dialog: HTMLDialogElement | null = null;
  /** What the panel sets. */
  private shown: (() => Lights) | null = null;

  /** `open`: the room that is open. `released`: the bars may be drawn again. */
  constructor(card: LightHost, open: () => LightRow | undefined, released: () => void) {
    this.card = card;
    this.open = open;
    this.released = released;
  }

  bind() {
    const root = this.card.shadowRoot;
    root.addEventListener('click', (ev) => {
      if (ev.target === this.dialog) return this.close();
      const el = ev.target instanceof Element ? ev.target.closest<HTMLElement>('[data-light]') : null;
      if (el) this.action(el.dataset, el.textContent?.trim() ?? '');
    });
    root.addEventListener('change', (ev) => {
      if (ev.target instanceof HTMLSelectElement && 'effect' in ev.target.dataset) this.set({ effect: ev.target.value });
    });
    bindLevelKeys(root, '[data-light=bar],[data-lv]', (bar, ev) => this.drag(bar, ev));
    root.addEventListener('pointerdown', (ev) => {
      if (!(ev instanceof PointerEvent) || !ev.isPrimary || ev.button !== 0 || !(ev.target instanceof Element) || ev.target.closest('button')) return;
      const bar = ev.target.closest<HTMLElement>('[data-light=bar],[data-lv]');
      if (bar) this.drag(bar, ev);
    });
  }

  /** Everything that waits is dropped: the card leaves the page or its room is gone. */
  reset() {
    clearTimeout(this.timer);
    this.dragging = false;
    this.close();
  }

  /** The lamp with this number, or what is on in the room ("all"). */
  private lamp(n?: string): Lights | undefined {
    const row = this.open();
    if (n !== 'all') return row && lampsIn(row)[Number(n)];
    return row && { name: row.name, lights: roomLights(this.card.hass, row).ids };
  }

  private action({ light, n, e, k, h, s }: DOMStringMap, text: string) {
    const { card } = this;
    const lamp = this.lamp(n);
    switch (light) {
      case 'switch': {
        const row = this.open();
        if (n === 'all' && row) toggleRoom(card, row);
        else if (lamp) toggleLamp(card, lamp);
        return;
      }
      case 'scene': return void card.report(card.call('scene', 'turn_on', { entity_id: e }), text);
      case 'adjust':
        // What is on in the room can change while the panel is open.
        if (lamp) this.adjust(n === 'all' ? () => this.lamp(n) ?? lamp : () => lamp);
        return;
      case 'power': return this.shown ? toggleLamp(card, this.shown()) : undefined;
      case 'white': return this.set({ color_temp_kelvin: Number(k) });
      case 'colour': return this.set({ hs_color: [Number(h), Number(s)] });
      case 'close': return this.close();
      case 'details': {
        const [first] = this.targets();
        if (first) openMoreInfo(card, first);
        return this.close();
      }
      default:
    }
  }

  private targets() {
    return this.shown ? lampTarget(this.card.hass, this.shown()) : [];
  }

  private set(data: ServiceData) {
    const ids = this.targets();
    if (ids.length) void this.card.call('light', 'turn_on', { entity_id: ids, ...data });
  }

  /** Opens the panel for a lamp. */
  adjust(lamp: () => Lights) {
    this.close();
    const dialog = document.createElement('dialog');
    dialog.className = 'adjust';
    this.dialog = dialog;
    this.shown = lamp;
    dialog.addEventListener('close', () => { if (this.dialog === dialog) this.close(); });
    this.card.shadowRoot.append(dialog);
    this.draw();
    if (this.dialog) dialog.showModal();
  }

  close() {
    this.dialog?.remove();
    this.dialog = this.shown = null;
  }

  /** Draws the panel. The card says when: with each update that isn't held back by a drag. */
  draw() {
    const { card: { hass }, dialog } = this;
    if (!dialog || !this.shown || this.dragging) return;
    const { name, lights } = this.shown();
    const light = asOneLight(hass, lampTarget(hass, { lights }));
    if (!light) return this.close();
    draw(adjustHtml(name, light, lightMembers(hass, lights).length), dialog);
  }

  /** Press or drag along a bar; sets the lights when it is let go. Brightness under 2 % is off. */
  private drag(bar: HTMLElement, ev: PointerEvent | KeyboardEvent) {
    const { card } = this;
    const { light, lv, n } = bar.dataset;
    const lamp = light ? this.lamp(n) : this.shown?.();
    if (!lamp?.lights.length) return;
    const ids = lampTarget(card.hass, lamp);
    clearTimeout(this.timer);
    this.dragging = true;
    if (light || lv === 'brightness') {
      return dragBrightness(bar, ev, card, ids, {
        preview: (v) => card.previewLights?.(ids, v),
        finish: (v) => {
          card.previewLights?.(null);
          this.finish(v);
        },
      });
    }
    ev.preventDefault();
    const unchanged = sameLightTargets(card, ids);
    const num = (name: string, fallback: number) => Number(bar.dataset[name] ?? fallback);
    const value = bar.querySelector('.lvb-v');
    return dragLevel(bar, ev, {
      lo: num('lo', 0), hi: num('hi', 100), step: num('step', 1),
      onMove: (v) => {
        if (value) value.textContent = lv === 'ctk' ? v + 'K' : '';
      },
      onEnd: (v) => {
        const valid = v != null && bar.isConnected && unchanged();
        if (valid) void card.call('light', 'turn_on', { entity_id: ids, ...(lv === 'ctk' ? { color_temp_kelvin: v } : { hs_color: [v, 100] }) });
        this.finish(valid ? v : null);
      },
    });
  }

  private finish(value: number | null) {
    const release = () => {
      this.dragging = false;
      this.released();
    };
    if (value == null) release();
    else this.timer = setTimeout(release, 700);
  }
}
