// What can lie over the plan, one thing at a time: every room's lights, every room's day, or the music library. The plan stays
// where it is behind it. What opened it closes it too, and so do its ✕, Escape, a tap beside it and another tab.

import { say } from '../../core/say.ts';
import { closeButton } from '../../ui/close.ts';
import type { HomeMap } from './card.ts';

export interface Overlay {
  /** Its class on the box over the plan. */
  readonly name: string;
  /** What the box has. The part draws it. */
  html(): string;
  draw(box: HTMLElement): void;
  /** Starts its way in or `out`, and says how many milliseconds that takes. */
  move?(box: HTMLElement, out: boolean): number;
  closed?(): void;
}

/** The ✕ in the head of what lies over the plan. */
export const backToMap = () => closeButton('data-overlay="close"', say('Back to the map'));

export class OverlayPart {
  card: HomeMap;
  shown: Overlay | null = null;
  private leaving: ReturnType<typeof setTimeout> | undefined;

  constructor(card: HomeMap) {
    this.card = card;
  }

  private get box() { return this.card.shadowRoot.getElementById('overlay'); }
  private get stage() { return this.card.shadowRoot.getElementById('stage'); }
  /** Where copies fly, over everything. */
  get sky() { return this.card.shadowRoot.getElementById('sky')!; }

  toggle(overlay: Overlay) {
    if (this.shown === overlay) this.close();
    else this.open(overlay);
  }

  open(overlay: Overlay) {
    const { box, stage } = this;
    if (!box || !stage) return;
    this.shown?.closed?.();
    this.clear();
    this.shown = overlay;
    box.className = `overlay open ${overlay.name}`;
    box.innerHTML = overlay.html();
    stage.classList.add('covered');
    document.addEventListener('keydown', this.onKey);
    this.card.redraw();
    overlay.move?.(box, false);
  }

  /** `at once` without its way out: the card starts over. */
  close({ atOnce = false } = {}) {
    const { box, stage, shown } = this;
    document.removeEventListener('keydown', this.onKey);
    this.shown = null;
    if (!shown || !box || !stage) return;
    shown.closed?.();
    if (atOnce) return this.clear();
    box.classList.add('leaving');
    stage.classList.replace('covered', 'landing');
    this.leaving = setTimeout(() => this.clear(), shown.move?.(box, true) ?? 300);
    this.card.redraw();
  }

  /** Everything of the last one is gone. */
  private clear() {
    clearTimeout(this.leaving);
    this.stage?.classList.remove('covered', 'landing', 'peek');
    this.box?.replaceChildren();
    this.box?.classList.remove('open', 'leaving');
    this.sky?.replaceChildren();
  }

  /** Lets the plan show while something on top of it is used. */
  peek(on: boolean) {
    this.stage?.classList.toggle('peek', on);
  }

  draw() {
    if (this.shown && this.box) this.shown.draw(this.box);
  }

  /** Escape closes what is on top first: a panel or a pop-up. */
  private onKey = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape' && !this.card.shadowRoot.querySelector('dialog[open]')) this.close();
  };
}
