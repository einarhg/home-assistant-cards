// What the tabs beside Home and Chores show in place of the plan. Lights and Climate are the cards of their own pages
// (lights-panel-card, heating-history-card), made the first time their tab opens. Media is media-part.ts.
// The room open on the map, or picked on one of these screens, is the one the next screen opens on.

import '../../features/climate/heating-card.ts';
import '../../features/lights/panel.ts';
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
    if (box.firstChild !== screen) {
      box.replaceChildren(screen);
      screen.hass = hass;
    }
    if (this.opening) this.showRoom(screen);
    this.opening = false;
  }

  private make(tab: keyof typeof CARDS): Screen {
    const screen = document.createElement(CARDS[tab]);
    screen.setConfig({});
    screen.setAttribute('framed', '');
    screen.addEventListener('room-picked', (ev) => {
      if (ev instanceof CustomEvent) this.card.picked = this.card.home.rooms.find((room) => room.id === ev.detail || (room.climate && room.climate === ev.detail))?.id;
    });
    this.made[tab] = screen;
    return screen;
  }

  /** The Climate screen knows its rooms by their thermostat. */
  private showRoom(screen: Screen) {
    const room = this.card.home.rooms.find(({ id }) => id === this.card.picked);
    const id = screen.localName === CARDS.climate ? room?.climate : room?.id;
    if (id) screen.showRoom(id);
  }
}
