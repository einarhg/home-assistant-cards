// The side panel on Home (below the map in portrait): music or a film (media-part.ts), weather and the home's buttons.

import { filmOn, filmSetup } from '../../devices/player/film.ts';
import { settleActions } from '../../features/actions/actions.ts';
import { tickPlayers } from '../../features/music/music.ts';
import { nothing } from '../../ui/html.ts';
import type { HomeMap } from './card.ts';
import { actionsHtml, weatherCardHtml } from './rail.ts';

export class SidePart {
  card: HomeMap;
  progressTimer: ReturnType<typeof setInterval> | null;

  constructor(card: HomeMap) {
    this.card = card;
    this.progressTimer = null; // moves the music progress every second
  }

  /** The player of the film that is on, or undefined. */
  get film() {
    return filmOn(this.card.hass, filmSetup(this.card.home));
  }

  tick() {
    const { shadowRoot, hass } = this.card;
    tickPlayers(shadowRoot, hass);
  }

  draw() {
    const { card, card: { hass, home, confirm } } = this;
    if (!card.music.volumeDrag) card.fill('rc-mu', card.media.html()); // while its volume is held, the player stays as it is
    card.fill('rc-wx', home.weather ? weatherCardHtml(hass, home, card.forecast(), card.dailyForecast()) : nothing);
    settleActions(hass, home.actions, confirm);
    card.fill('rc-act', actionsHtml(hass, home, confirm.armed));
    this.tick();
    if (!this.progressTimer)
      this.progressTimer = setInterval(() => {
        if (!card.isConnected) {
          clearInterval(this.progressTimer ?? undefined);
          this.progressTimer = null;
          return;
        }
        this.tick();
      }, 1000);
  }
}
