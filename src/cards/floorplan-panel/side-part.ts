// The side panel on Home (below the map in portrait): music or a film (media-part.ts), weather, the vacuum and the home's
// buttons. Each card redraws only when its HTML changes.

import { filmOn, filmSetup } from '../../devices/player/film.ts';
import { tickPlayers } from '../../features/music/music.ts';
import type { HomeMap } from './card.ts';
import { actionsHtml, vacuumsHtml, weatherCardHtml } from './rail.ts';

export class SidePart {
  card: HomeMap;
  progressTimer: ReturnType<typeof setInterval> | null;
  rendered = new WeakMap<HTMLElement, string>();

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
    const card = this.card;
    const sr = card.shadowRoot;
    const rail = sr.getElementById('rail');
    if (!rail) return;
    const { hass: h, home } = card;
    const put = (id: string, html: string) => {
      let el = sr.getElementById(id);
      if (!el) {
        el = document.createElement('div');
        el.id = id;
        el.className = 'card rc';
        rail.appendChild(el);
      }
      if (this.rendered.get(el) !== html) {
        this.rendered.set(el, html);
        el.innerHTML = html;
      }
    };
    if (!card.music.volumeDrag) { // while its volume is held, the player stays as it is
      const media = card.media.html();
      if (media) put('rc-mu', media);
      else sr.getElementById('rc-mu')?.remove();
    }
    if (home.weather) put('rc-wx', weatherCardHtml(h, home, card.forecast(), card.dailyForecast()));
    const vacuums = vacuumsHtml(h, home, (vacuum) => card.vacuumControl.busy(vacuum), card.confirm.armed);
    if (vacuums) put('rc-vac', vacuums);
    const actions = actionsHtml(h, home, card.confirm.armed);
    if (actions) put('rc-act', actions);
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
