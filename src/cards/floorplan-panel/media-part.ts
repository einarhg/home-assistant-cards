// The Media tab: the music card (the player, its speakers, and the library always open) with the films menu
// (movie-night-card) beside it, which shows the film and its controls while one is on.

import { isMissing } from '../../core/ha.ts';
import '../../features/films/movie-card.ts';
import { Deck, libraryElement, libraryOf, readPlayer } from '../../features/music/music.ts';
import { mainPlayer } from '../../home/home.ts';
import type { HomeMap } from './card.ts';

/** Up to this width the music card is one column, with the library in one row (the same width as in screens-styles.ts). */
const NARROW = 1100;

export class MediaPart {
  card: HomeMap;
  element = document.createElement('div');
  private music = document.createElement('section');
  private status: HTMLElement;
  private deck = new Deck();
  private library: ReturnType<typeof libraryElement> | null = null;
  private movie: HTMLElementTagNameMap['movie-night-card'] | null = null;
  private narrow = false;

  constructor(card: HomeMap) {
    this.card = card;
    this.element.className = 'media';
    this.music.className = 'music';
    this.music.innerHTML = '<header><h2><ha-icon icon="mdi:music"></ha-icon>Music</h2><span role="status"></span></header>';
    this.status = this.music.querySelector('span')!;
    this.music.append(this.deck.element);
    this.element.append(this.music);
    new ResizeObserver(() => {
      if (!this.element.clientWidth) return;
      this.narrow = this.element.clientWidth <= NARROW;
      this.library?.toggleAttribute('shelf', this.narrow);
    }).observe(this.element);
  }

  /** The next Movie night menu gets the new config. */
  reset() {
    this.movie?.parentElement?.remove();
    this.movie = null;
  }

  /** The tab was opened: the library starts afresh, with what was played last. */
  open() {
    this.library?.parentElement?.remove();
    this.library = null;
    const library = libraryOf(mainPlayer(this.card.home));
    if (!library) return;
    const box = document.createElement('div');
    box.className = 'lib';
    this.library = libraryElement();
    this.library.library = library;
    this.library.toggleAttribute('shelf', this.narrow);
    box.append(this.library);
    this.music.append(box);
  }

  draw() {
    const { card } = this;
    const { hass, music, side, tabs } = card;
    if (tabs.tab !== 'media') return;
    this.drawMovie();
    this.element.classList.toggle('film-on', !!side.film); // on a phone Movie night then comes first
    if (music.volumeDrag) return; // the volume slider is held: redraw when it is let go
    const id = music.player();
    const { state, status, idle } = readPlayer(hass, id);
    this.status.textContent = isMissing(state) ? 'Offline' : idle && state !== 'off' ? '' : status;
    this.deck.draw(hass, id, { more: music.speakersHtml('speakers'), library: !!this.library });
    if (this.library) {
      this.library.entity = id ?? '';
      this.library.hass = hass;
    }
    side.tick();
  }

  private drawMovie() {
    const { home, hass } = this.card;
    if (!this.movie && home.films) {
      this.movie = document.createElement('movie-night-card');
      this.movie.setAttribute('embedded', '');
      this.movie.setAttribute('fill', '');
      this.movie.setConfig({});
      const box = document.createElement('div');
      box.className = 'film-menu';
      box.append(this.movie);
      this.element.append(box);
    }
    if (this.movie) this.movie.hass = hass;
  }
}
