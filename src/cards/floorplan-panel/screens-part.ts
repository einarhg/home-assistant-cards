// What the tabs beside Home and Chores show in place of the plan. Lights and Climate are the cards of their own pages
// (lights-panel-card, heating-history-card), made the first time their tab opens. Media is media-part.ts.
// The room open on the map, or picked on one of these screens, is the one the next screen opens on.

import type { HomeMap } from './card.ts';
import type { MapHass } from './model.ts';

const CARDS = { lights: 'lights-panel-card', climate: 'heating-history-card' } as const;
type Screen = HTMLElementTagNameMap[typeof CARDS[keyof typeof CARDS]];

export class ScreensPart {
  card: HomeMap;
  private made: Partial<Record<keyof typeof CARDS, Screen>> = {};
  /** The tab whose screen should open on the picked room. */
  private opening = false;

  constructor(card: HomeMap) {
    this.card = card;
  }

  /** Forgets the screens: the next ones get the new config. */
  reset() {
    this.made = {};
  }

  setHass(hass: MapHass | undefined) {
    const { tab } = this.card.tabs;
    if (tab === 'lights' || tab === 'climate') {
      const screen = this.made[tab];
      if (screen) screen.hass = hass;
    }
  }

  open() {
    this.opening = true;
  }

  draw() {
    const { shadowRoot, tabs, media, hass } = this.card;
    const box = shadowRoot.getElementById('screen');
    if (!box) return;
    const { tab } = tabs;
    if (tab === 'home' || tab === 'chores') return box.replaceChildren();
    if (tab === 'media') {
      if (this.opening) media.open();
      this.opening = false;
      if (box.firstChild !== media.element) box.replaceChildren(media.element);
      return media.draw();
    }
    const screen = this.made[tab] ?? this.make(tab);
    if (!screen) {
      box.textContent = 'Loading…';
      return;
    }
    if (box.firstChild !== screen) {
      box.replaceChildren(screen);
      screen.hass = hass;
    }
    if (this.opening) this.showRoom(screen);
    this.opening = false;
  }

  private make(tab: keyof typeof CARDS) {
    const tag = CARDS[tab];
    if (!customElements.get(tag)) {
      void customElements.whenDefined(tag).then(() => this.card.refresh());
      return;
    }
    let screen: Screen;
    if (tab === 'climate') {
      screen = document.createElement(CARDS.climate);
      screen.setConfig(this.card.config.heating ?? {});
    } else {
      screen = document.createElement(CARDS.lights);
      screen.setConfig({});
    }
    screen.setAttribute('framed', '');
    screen.addEventListener('room-picked', (ev) => {
      if (ev instanceof CustomEvent) this.card.picked = this.card.config.rooms.findIndex((room) => room.id === ev.detail || (room.climate && room.climate === ev.detail));
    });
    this.made[tab] = screen;
    return screen;
  }

  /** The Climate screen knows its rooms by their thermostat. */
  private showRoom(screen: Screen) {
    const room = this.card.config.rooms[this.card.picked];
    const id = screen.localName === CARDS.climate ? room?.climate : room?.id;
    if (id) screen.showRoom(id);
  }
}
