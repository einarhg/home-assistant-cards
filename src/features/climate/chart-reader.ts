// Reads a day's chart where the mouse is, or a finger: what it was at that time, and what the thermostat did. A finger moves
// sideways for it, so a tap on a chart that is in a button still presses that. What it said stays for a moment after the finger.
// With a keyboard a chart is a slider: arrow keys go through the day. One in a button is only that button.

import { clamp } from '../../core/num.ts';
import { say } from '../../core/say.ts';
import { draw } from '../../ui/html.ts';
import type { Html, nothing } from '../../ui/html.ts';

const STAYS = 2500;
const chartAt = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>('[data-day]') : null);

/** How far a key goes, as a share of the width. */
const KEYS: Record<string, number> = { ArrowRight: 1 / 48, ArrowUp: 1 / 48, ArrowLeft: -1 / 48, ArrowDown: -1 / 48, PageUp: 1 / 8, PageDown: -1 / 8 };

/** What a reading says, its parts one after the other. */
function wordsIn(reading: HTMLElement | undefined): string {
  const own = (line: Element) => Array.from(line.childNodes)
    .filter(({ nodeName, nodeType }) => nodeName !== 'SPAN' && nodeType !== Node.COMMENT_NODE).map(({ textContent }) => textContent?.trim());
  return Array.from(reading?.querySelectorAll('.read,.read span') ?? [], (line) => own(line).filter(Boolean).join(' ')).filter(Boolean).join(', ');
}

type Read = (room: string, share: number) => Html | typeof nothing;

export class ChartReader {
  private root: ShadowRoot;
  /** What the chart of a room says at a share of its width. */
  private read: Read;
  private at: { x: number; y: number; finger: boolean } | undefined;
  /** What the keys read: the room's chart, and where in it. */
  private keyed: { room: string; share: number } | undefined;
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
    root.addEventListener('keydown', (event) => this.press(event as KeyboardEvent));
    root.addEventListener('focusin', ({ target }) => {
      if (target instanceof HTMLElement && target.matches('[data-day][role=slider]:focus-visible')) this.go(target, 1);
    });
    root.addEventListener('focusout', ({ target }) => {
      if (this.keyed && chartAt(target)) this.hide();
    });
    root.host.addEventListener('pointerleave', (event) => {
      if ((event as PointerEvent).pointerType === 'mouse' && !this.at?.finger) this.hide();
    });
  }

  /** The card has drawn its charts again: goes on with what they say now. */
  drawn() {
    const charts = [...this.root.querySelectorAll<HTMLElement>('[data-day]')];
    for (const chart of charts) {
      if (chart.closest('button,[role=button]')) continue;
      const label = say('Values of the graph. Arrow keys go through them');
      const about = { role: 'slider', tabindex: 0, 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100 };
      for (const [name, value] of Object.entries(about)) chart.setAttribute(name, String(value));
      if (!chart.hasAttribute('aria-valuenow')) this.tell(chart, 1, this.text(chart, 1));
    }
    const { keyed } = this;
    if (keyed) {
      const chart = charts.find(({ dataset }) => dataset.day === keyed.room);
      if (chart) this.go(chart, keyed.share);
      else this.hide();
    } else if (this.at) this.show(this.root.elementFromPoint(this.at.x, this.at.y));
  }

  private press(event: KeyboardEvent) {
    const { target, key } = event;
    if (!(target instanceof HTMLElement) || !target.matches('[data-day][role=slider]')) return;
    const from = this.keyed?.room === target.dataset.day ? this.keyed!.share : 1;
    const to = { Home: 0, End: 1 }[key] ?? from + (KEYS[key] ?? NaN);
    if (Number.isNaN(to)) return;
    event.preventDefault();
    this.go(target, clamp(to, 0, 1));
  }

  /** Reads a chart at a share of its width, for the keys. */
  private go(chart: HTMLElement, share: number) {
    this.at = undefined;
    this.keyed = { room: chart.dataset.day!, share };
    this.place(chart, share);
    this.tell(chart, share, wordsIn(this.shown));
  }

  private tell(chart: HTMLElement, share: number, text: string) {
    chart.setAttribute('aria-valuenow', String(Math.round(share * 100)));
    chart.setAttribute('aria-valuetext', text);
  }

  private text(chart: HTMLElement, share: number) {
    const box = document.createElement('div');
    draw(this.read(chart.dataset.day!, share), box);
    return wordsIn(box);
  }

  private hide() {
    this.at = this.keyed = undefined;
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
    this.keyed = undefined;
    this.place(chart, share);
  }

  private place(chart: HTMLElement, share: number) {
    const plot = chart.querySelector('.day-in');
    if (!plot) return this.clear();
    if (this.shown?.parentElement !== plot) {
      this.clear();
      this.shown = document.createElement('div');
      this.shown.className = 'reading';
      plot.append(this.shown);
    }
    draw(this.read(chart.dataset.day!, share), this.shown!);
  }
}
