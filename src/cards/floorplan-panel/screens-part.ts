// What the tabs beside the map show in place of the plan. Lights is the card of its own page (lights-panel-card), made the
// first time its tab opens. Media is media-part.ts.
// The room open on the map, or picked in Lights, is the one the next tab opens on.

import type { HomeMap } from './card.ts';
import type { MapHass } from './model.ts';

export class ScreensPart {
  card: HomeMap;
  private lights: HTMLElementTagNameMap['lights-panel-card'] | undefined;
  /** A tab was just opened: its screen should open on the picked room. */
  private opening = false;

  constructor(card: HomeMap) {
    this.card = card;
  }

  /** Forgets the screen: the next one gets the new config. */
  reset() {
    this.lights = undefined;
  }

  setHass(hass: MapHass | undefined) {
    if (this.lights && this.card.tabs.tab === 'lights') this.lights.hass = hass;
  }

  open() {
    this.opening = true;
  }

  draw() {
    const { shadowRoot, tabs, media, hass, picked } = this.card;
    const box = shadowRoot.getElementById('screen');
    if (!box) return;
    if (tabs.onMap) return box.replaceChildren();
    if (tabs.tab === 'media') {
      if (this.opening) media.open();
      this.opening = false;
      if (box.firstChild !== media.element) box.replaceChildren(media.element);
      return media.draw();
    }
    const lights = this.lights ??= this.make();
    if (box.firstChild !== lights) {
      box.replaceChildren(lights);
      lights.hass = hass;
    }
    if (this.opening && picked) lights.showRoom(picked);
    this.opening = false;
  }

  private make() {
    const lights = document.createElement('lights-panel-card');
    lights.setConfig({});
    lights.setAttribute('framed', '');
    lights.addEventListener('room-picked', (ev) => {
      if (ev instanceof CustomEvent) this.card.picked = String(ev.detail);
    });
    return lights;
  }
}
