// What can lie over the plan, one thing at a time: every room's lights, every room's day, or the music library. The plan stays
// where it is behind it. What opened it closes it too, and so do its ✕, Escape, a tap beside it and another tab.

import { say } from '../../core/say.ts';
import { closeButton } from '../../ui/close.ts';
import { still } from '../../ui/fly.ts';
import { nothing } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { Motion } from '../../ui/motion.ts';
import type { HomeMap } from './card.ts';

export interface Overlay {
  /** Its class on the box over the plan. */
  readonly name: string;
  /** What a screen reader calls the box. */
  title(): string;
  /** What the box has. */
  html(): Html;
  /** It stays as it is for now, such as while a bar is held. */
  held?(): boolean;
  /** A step back inside it, for Escape and Back. False when there is none, and it closes. */
  back?(): boolean;
  /** Starts its way in or `out`. Without one it shows at once, and fades out. */
  move?(box: HTMLElement, out: boolean): Motion;
  closed?(): void;
}

/** The ✕ in the head of what lies over the plan. */
export const backToMap = () => closeButton({ 'data-overlay': 'close' }, say('Back to the map'));

function fadeOut(box: HTMLElement) {
  const motion = new Motion(300);
  motion.add(box, [{ opacity: 1 }, { opacity: 0 }]);
  return motion;
}

export class OverlayPart {
  card: HomeMap;
  shown: Overlay | null = null;
  /** Its way in or out, while it lasts. */
  private motion: Motion | undefined;
  /** What opened it: the keyboard goes back there. */
  private opener: Element | null = null;

  constructor(card: HomeMap) {
    this.card = card;
  }

  private get box() { return this.card.shadowRoot.getElementById('overlay'); }
  private get stage() { return this.card.shadowRoot.getElementById('stage'); }
  /** Where something can fly over everything. */
  get sky() { return this.card.shadowRoot.getElementById('sky')!; }

  toggle(overlay: Overlay) {
    if (this.shown === overlay) this.close();
    else this.open(overlay);
  }

  /** `at once` without its way in: it was there a moment ago. */
  open(overlay: Overlay, { atOnce = false } = {}) {
    const { box, stage } = this;
    if (!box || !stage) return;
    this.shown?.closed?.();
    this.clear();
    this.shown = overlay;
    if (!atOnce) this.opener = this.card.shadowRoot.activeElement;
    box.className = `overlay open ${overlay.name}`;
    box.setAttribute('aria-label', overlay.title());
    stage.classList.add('covered');
    this.cover(true);
    document.addEventListener('keydown', this.onKey);
    this.card.redraw();
    box.focus({ preventScroll: true });
    if (overlay.move && !atOnce && !still()) {
      this.play(overlay.move(box, false), () => {
        this.settle();
        this.draw();
      });
    }
  }

  /** A step back in what lies over the plan, or its end. */
  back() {
    if (!this.shown?.back?.()) this.close();
  }

  /** `at once` without its way out: the card starts over. */
  close({ atOnce = false } = {}) {
    const { box, stage, shown, motion } = this;
    document.removeEventListener('keydown', this.onKey);
    this.shown = null;
    if (!shown || !box || !stage) return;
    shown.closed?.();
    const { opener, card: { shadowRoot: { activeElement } } } = this;
    if (box.contains(activeElement) && opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    if (atOnce) return this.clear();
    box.classList.add('leaving');
    box.inert = true;
    stage.classList.replace('covered', 'landing');
    if (still()) this.clear();
    else {
      motion?.turnBack(); // it was still on its way in
      this.play(motion ?? shown.move?.(box, true) ?? fadeOut(box), () => this.clear());
    }
    this.card.redraw();
  }

  private play(motion: Motion, then: () => void) {
    this.motion = motion;
    this.box!.classList.add('moving');
    void motion.ended().then((over) => { if (over) then(); });
  }

  /** Nothing moves any more. */
  private settle() {
    this.motion?.cancel();
    this.motion = undefined;
    this.box?.classList.remove('moving');
  }

  /** What still opens is there at once: something in it was tapped. */
  arrive() {
    if (!this.shown || !this.motion) return;
    this.settle();
    this.draw();
  }

  /** The plan under it can't be seen: neither a key nor a screen reader gets to its lamps. */
  private cover(on: boolean) {
    const plan = this.card.shadowRoot.getElementById('plan');
    if (plan) plan.inert = on;
    if (this.box) this.box.inert = false;
  }

  /** Everything of the last one is gone. */
  private clear() {
    this.settle();
    this.cover(false);
    this.stage?.classList.remove('covered', 'landing', 'peek');
    this.card.fill('overlay', nothing);
    this.box?.classList.remove('open', 'leaving');
  }

  /** Lets the plan show while something on top of it is used. */
  peek(on: boolean) {
    this.stage?.classList.toggle('peek', on);
  }

  /** What is new waits while it moves: it would be there at once, in the middle of the way. */
  draw() {
    const { shown, motion } = this;
    if (shown && !motion && !shown.held?.()) this.card.fill('overlay', shown.html());
  }

  /** Escape closes what is on top first: a panel or a pop-up. */
  private onKey = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape' && !this.card.shadowRoot.querySelector('dialog[open]')) this.back();
  };
}
