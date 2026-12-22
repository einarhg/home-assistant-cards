// The Media tab: the shared player as a whole page, or Plex while it plays on the TV, with the Movie night menu
// (movie-night-card) beside it.

import { playerHtml } from '../../shared/music.ts';
import { plexHtml } from '../../shared/plex.ts';
import type { HomeMap } from './card.ts';

export class MediaPart {
  card: HomeMap;
  element = document.createElement('div');
  private play = document.createElement('div');
  private movie: HTMLElementTagNameMap['movie-night-card'] | null = null;
  private source: 'plex' | 'music' = 'plex';
  private rendered = '';

  constructor(card: HomeMap) {
    this.card = card;
    this.element.className = 'media';
    this.play.className = 'play';
    this.element.append(this.play);
  }

  /** The next Movie night menu gets the new config. */
  reset() {
    this.movie?.parentElement?.remove();
    this.movie = null;
  }

  pick(source: string) {
    this.source = source === 'music' ? 'music' : 'plex';
    this.draw();
  }

  draw() {
    const { card } = this;
    if (card.tabs.tab !== 'media') return;
    this.drawMovie();
    if (card.music.volumeDrag) return; // the volume slider is held: redraw when it is let go
    const { plex } = card.side;
    const showPlex = !!plex && this.source === 'plex';
    const button = (id: 'plex' | 'music', name: string) =>
      `<button class="${showPlex === (id === 'plex') ? 'on' : ''}" aria-pressed="${showPlex === (id === 'plex')}" data-source="${id}"><ha-icon icon="mdi:${id}"></ha-icon>${name}</button>`;
    const html = (plex ? `<div class="seg sources" role="group" aria-label="Player">${button('plex', 'Plex')}${button('music', 'Music')}</div>` : '')
      + (showPlex ? plexHtml(card.hass, plex, { page: true }) : playerHtml(card.hass, card.music.player(), { page: true, power: true }));
    if (html !== this.rendered) {
      this.rendered = html;
      this.play.innerHTML = html;
      card.side.tick();
    }
  }

  private drawMovie() {
    const { config: c, hass } = this.card;
    if (!this.movie && c.movie && customElements.get('movie-night-card')) {
      const tv = c.tv?.[0];
      this.movie = document.createElement('movie-night-card');
      this.movie.setAttribute('embedded', '');
      this.movie.setConfig(tv ? { tv, ...c.movie } : c.movie);
      const box = document.createElement('div');
      box.className = 'film';
      box.append(this.movie);
      this.element.append(box);
    }
    if (this.movie) this.movie.hass = hass;
  }
}
