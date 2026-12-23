// What Media shows in place of the plan: media-part.ts.

import type { HomeMap } from './card.ts';

export class ScreensPart {
  card: HomeMap;
  /** A tab was just opened: its screen should open on the picked room. */
  private opening = false;

  constructor(card: HomeMap) {
    this.card = card;
  }

  open() {
    this.opening = true;
  }

  draw() {
    const { shadowRoot, tabs, media } = this.card;
    const box = shadowRoot.getElementById('screen');
    if (!box) return;
    if (tabs.onMap) return box.replaceChildren();
    if (this.opening) media.open();
    this.opening = false;
    if (box.firstChild !== media.element) box.replaceChildren(media.element);
    media.draw();
  }
}
