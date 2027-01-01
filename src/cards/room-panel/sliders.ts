// Dragging on the panel: the light, each lamp, the warmth, what the alarm does, and the thermostat's dial. The page isn't redrawn meanwhile,
// nor for a moment after a change, until HA reports it.

import { dragBrightness } from '../../devices/light/brightness.ts';
import { lightCall } from '../../devices/light/lights.ts';
import { dragDial } from '../../features/climate/dial.ts';
import { bindLevelKeys, dragLevel, scaleEnds } from '../../ui/level-bar.ts';
import { amountText } from './alarm.ts';
import type { RoomPanel } from './index.ts';

export class Sliders {
  private card: RoomPanel;
  private light = false;
  private dial = false;
  private release: ReturnType<typeof setTimeout> | undefined;
  private disposeDrag: (() => void) | undefined;

  constructor(card: RoomPanel) {
    this.card = card;
    bindLevelKeys(card.shadowRoot, '.lvb', (bar, ev) => this.press(ev, bar));
    card.shadowRoot.addEventListener('pointerdown', (ev) => {
      if (ev instanceof PointerEvent && ev.target instanceof Element) this.press(ev, ev.target);
    });
  }

  get active() { return this.light || this.dial; }

  cancel() {
    this.disposeDrag?.();
    this.disposeDrag = undefined;
    clearTimeout(this.release);
    this.light = this.dial = false;
  }

  /** The target marker is dragged around the dial (the ring, not the middle), a bar anywhere but on its own button. */
  private press(ev: PointerEvent | KeyboardEvent, target: Element) {
    const { card, card: { pageModel: model, room } } = this, climate = room?.climate;
    const ring = target.closest<SVGElement>('.dial .hit');
    if (ring && climate && ev instanceof PointerEvent) return dragDial(ev, ring, card.targets, climate, (active) => { this.dial = active; });
    const bar = target.closest<HTMLElement>('.lvb');
    if (!bar || target.closest('button')) return;
    if (model?.page === 'home') {
      const { dimmable, target: lights } = model.light;
      if (dimmable) this.hold((done) => dragBrightness(bar, ev, card, lights, { finish: (pct) => done(pct != null) }));
    } else if (model?.page === 'lights') {
      const lamp = card.lamp(bar.dataset.lamp);
      const { warmth } = model;
      if (lamp?.dimmable) this.hold((done) => dragBrightness(bar, ev, card, lamp.ids, { finish: (pct) => done(pct != null) }));
      else if (bar.id === 'warm' && warmth) this.hold((done) => {
        ev.preventDefault();
        return dragLevel(bar, ev, {
          lo: warmth.lo, hi: warmth.hi, step: 50, ends: scaleEnds(bar),
          onEnd: (kelvin) => {
            if (kelvin != null) void card.call(...lightCall(warmth.ids, { kelvin }));
            done(kelvin != null);
          },
        });
      });
    } else if (model?.page === 'alarm' && room?.alarm) {
      const { alarm } = room, what = bar.dataset.alarm === 'minutes' ? 'minutes' : 'brightness';
      const amount = model.alarm[what], text = bar.querySelector('.lvb-v');
      if (amount && !amount.offline) this.hold((done) => {
        ev.preventDefault();
        return dragLevel(bar, ev, {
          lo: amount.lo, hi: amount.hi, step: amount.step,
          onMove: (value) => { if (text) text.textContent = amountText(what, value); },
          onEnd: (value) => {
            if (value != null) card.alarm.setAmount(alarm, what, value);
            done(value != null);
          },
        });
      });
    }
  }

  /** A bar is held until it is `done`, which says whether that changed something. */
  private hold(drag: (done: (changed: boolean) => void) => (() => void) | undefined) {
    this.disposeDrag?.();
    clearTimeout(this.release);
    this.light = true;
    this.disposeDrag = drag((changed) => {
      this.disposeDrag = undefined;
      this.release = setTimeout(() => {
        this.light = false;
        this.card.redraw();
      }, changed ? 700 : 0);
    });
  }
}
