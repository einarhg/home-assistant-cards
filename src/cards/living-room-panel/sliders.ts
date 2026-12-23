// Dragging on the panel: the light, each lamp, the warmth, and the thermostat's dial. The page isn't redrawn meanwhile,
// nor for a moment after a change, until HA reports it.

import { dragBrightness } from '../../devices/light/brightness.ts';
import { dragDial } from '../../features/climate/dial.ts';
import { dragLevel } from '../../ui/level-bar.ts';
import type { RoomPanel } from './index.ts';

export class Sliders {
  private card: RoomPanel;
  private light = false;
  private dial = false;
  private release: ReturnType<typeof setTimeout> | undefined;

  constructor(card: RoomPanel) {
    this.card = card;
  }

  get active() { return this.light || this.dial; }

  cancel() {
    clearTimeout(this.release);
    this.light = this.dial = false;
  }

  /** Drag anywhere on `bar`, except on its own button. `done` says whether it changed something. */
  private slider(bar: HTMLElement | null, start: (ev: PointerEvent, done: (changed: boolean) => void) => void) {
    bar?.addEventListener('pointerdown', (ev) => {
      if (ev.target instanceof Element && ev.target.closest('button')) return;
      clearTimeout(this.release);
      this.light = true;
      start(ev, (changed) => {
        this.release = setTimeout(() => {
          this.light = false;
          this.card.redraw();
        }, changed ? 700 : 0);
      });
    });
  }

  /** Wires the page just drawn. */
  bind() {
    const { card } = this;
    const { pageModel: model, shadowRoot: root, room } = card;
    if (model?.page === 'home') {
      const bar = root.querySelector<HTMLElement>('#lsl');
      if (bar && model.light.dimmable) this.slider(bar, (ev, done) => dragBrightness(bar, ev, card, room.light, { finish: (pct) => done(pct != null) }));
      this.bindDial();
    } else if (model?.page === 'lights') {
      root.querySelectorAll<HTMLElement>('[data-lamp]').forEach((bar) => {
        const lamp = card.lamp(bar.dataset.lamp);
        if (lamp?.dimmable) this.slider(bar, (ev, done) => dragBrightness(bar, ev, card, lamp.ids, { finish: (pct) => done(pct != null) }));
      });
      const { warmth } = model;
      const bar = root.querySelector<HTMLElement>('#warm');
      if (bar && warmth) this.slider(bar, (ev, done) => {
        ev.preventDefault();
        dragLevel(bar, ev, {
          lo: warmth.lo, hi: warmth.hi, step: 50,
          onEnd: (kelvin) => {
            if (kelvin != null) void card.call('light', 'turn_on', { entity_id: warmth.ids, color_temp_kelvin: kelvin });
            done(kelvin != null);
          },
        });
      });
    }
  }

  /** Drag the target marker around the dial (the ring, not the middle); sent to HA when let go. */
  private bindDial() {
    const { card } = this;
    const ring = card.shadowRoot.querySelector<SVGElement>('.dial .hit');
    const { climate } = card.room;
    if (!ring || !climate) return;
    ring.addEventListener('pointerdown', (ev) => {
      dragDial(ev, ring, card.targets, climate, {
        dot: ring.ownerSVGElement?.querySelector('.mk') ?? null,
        lock: (active) => { this.dial = active; },
      });
    });
  }
}
