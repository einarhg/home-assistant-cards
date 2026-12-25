// Reads a day's chart where the mouse is, or a finger: what it was at that time, and what the thermostat did. A finger moves
// sideways for it, so a tap on a chart that is in a button still presses that. What it said stays for a moment after the finger.

import { draw } from '../../ui/html.ts';
import type { Html, nothing } from '../../ui/html.ts';

const STAYS = 2500;
const chartAt = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>('[data-day]') : null);

type Read = (room: string, share: number) => Html | typeof nothing;

export class ChartReader {
  private root: ShadowRoot;
  /** What the chart of a room says at a share of its width. */
  private read: Read;
  private at: { x: number; y: number; finger: boolean } | undefined;
  private shown: HTMLElement | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(root: ShadowRoot, read: Read) {
    this.root = root;
    this.read = read;
    const listen = (kind: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', then: (event: PointerEvent) => void) =>
      root.addEventListener(kind, (event) => then(event as PointerEvent), { passive: true });
    const follow = ({ target, clientX: x, clientY: y, pointerType }: PointerEvent) => {
      const finger = pointerType !== 'mouse';
      // A mouse that rests elsewhere says so again when something on the page moves. That isn't the end of what a finger reads.
      if (this.at?.finger && !finger && !chartAt(target)) return;
      clearTimeout(this.timer);
      this.at = { x, y, finger };
      this.show(target);
    };
    listen('pointermove', follow);
    listen('pointerdown', (event) => {
      if (event.pointerType !== 'mouse' && event.target instanceof Element && !event.target.closest('button')) follow(event);
    });
    const lift = ({ pointerType }: PointerEvent) => {
      if (pointerType === 'mouse' || !this.at) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.hide(), STAYS);
    };
    listen('pointerup', lift);
    listen('pointercancel', lift);
    root.host.addEventListener('pointerleave', (event) => {
      if ((event as PointerEvent).pointerType === 'mouse' && !this.at?.finger) this.hide();
    });
  }

  /** The card has drawn its charts again: goes on with what they say now. */
  drawn() {
    if (this.at) this.show(this.root.elementFromPoint(this.at.x, this.at.y));
  }

  private hide() {
    this.at = undefined;
    this.clear();
  }

  private clear() {
    this.shown?.remove();
    this.shown = undefined;
  }

  private show(target: EventTarget | null) {
    const chart = chartAt(target);
    const plot = chart?.querySelector('.day-in');
    if (!chart || !plot || !this.at) return this.clear();
    const { left, width } = plot.getBoundingClientRect();
    const share = (this.at.x - left) / width;
    if (share < -0.02 || share > 1.02) return this.clear();
    if (this.shown?.parentElement !== plot) {
      this.clear();
      this.shown = document.createElement('div');
      this.shown.className = 'reading';
      plot.append(this.shown);
    }
    draw(this.read(chart.dataset.day!, share), this.shown!);
  }
}
