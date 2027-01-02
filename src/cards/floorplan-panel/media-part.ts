// Music and films in the side panel. On Home it is one card: at rest what played last and lately, while music plays the player,
// while a film is on its controls and lights. Opened, it has the whole panel: the record player, with the music library over the
// plan, or Movie night, whose lights show on the plan.

import { isMissing } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { filmSetup } from '../../devices/player/film.ts';
import { filmLights, presetCall, presetsHtml } from '../../features/films/lights.ts';
import type { Preset } from '../../features/films/lights.ts';
import { filmHtml } from '../../features/films/player.ts';
import { readyShelf } from '../../features/films/shelf.ts';
import {
  deckHtml, libraryElement, libraryOf, playerHtml, readPlayer, RecentMusic, restHtml, restTile, speakerName, takeTurn,
} from '../../features/music/music.ts';
import type { Played } from '../../features/music/music.ts';
import { mainPlayer } from '../../home/home.ts';
import { closeButton } from '../../ui/close.ts';
import { EASE } from '../../ui/fly.ts';
import type { Box } from '../../ui/fly.ts';
import { still } from '../../ui/still.ts';
import { html, nothing } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import type { HomeMap } from './card.ts';
import { backToMap } from './overlay-part.ts';
import type { Overlay } from './overlay-part.ts';
import { revealMenu } from './page.ts';

/** How long a cover flies to the speaker, and how far it rises on the way. */
const THROW = 900, RISE = 60;

export class MediaPart {
  card: HomeMap;
  /** What has the whole side panel. */
  opened: 'music' | 'film' | null = null;
  private recent = new RecentMusic(() => this.card.redraw());
  private library: ReturnType<typeof libraryElement> | null = null;
  private movie: HTMLElementTagNameMap['movie-night-card'] | null = null;
  private playing = false;

  constructor(card: HomeMap) {
    this.card = card;
  }

  reset() {
    this.recent.reset();
    this.library = null;
    if (this.movie?.unsaved && this.card.home.films) return;
    this.movie = null;
    this.show(null);
  }

  private get module() {
    return libraryOf(mainPlayer(this.card.home));
  }

  // --- The card on Home ----------------------------------------------------------------------------------------------

  /** Has the posters ready before the menu for films opens. */
  ready() {
    const { hass, home } = this.card;
    if (home.films) readyShelf(hass, filmSetup(home));
  }

  /** Nothing for a home without a player and a film on. */
  html() {
    const { card, card: { hass, home, side: { film } } } = this;
    if (film) return filmHtml(hass, filmSetup(home), film, { extra: this.presets() });
    const id = card.music.player();
    const menu = home.films ? [restTile({ 'data-media': 'film' }, 'mdi:movie-open-outline', home.films.name ?? say('Movie night'))] : [];
    // A home without music has the way to its films all the same.
    if (!id) return menu.length ? html`<div class="rest-actions">${menu}</div>` : nothing;
    const { playing, state } = readPlayer(hass, id);
    if (this.playing && !playing) this.recent.forget(); // the order of what was played last has changed
    this.playing = playing;
    this.recent.connect(hass, this.module, id);
    if (playing || state === 'paused') return playerHtml(hass, home, id);
    return restHtml(hass, id, {
      name: speakerName(home, hass, id), recent: this.recent.items,
      tiles: [
        ...(this.module ? [restTile({ 'data-pl': 'lib' }, 'mdi:music-box-multiple', say('All music'))] : []),
        ...menu,
      ],
    });
  }

  /** The lights for the film, under it. */
  private presets() {
    const { hass, home: { films } } = this.card;
    if (!films) return '';
    const buttons = presetsHtml(filmLights(hass, films), (preset) => ({ 'data-preset': preset }));
    return buttons && html`<div class="btns film-lights" role="group" aria-label=${say('Lights')}>${buttons}</div>`;
  }

  preset(preset: string) {
    const { card, card: { home: { films } } } = this;
    if (films) void card.call(...presetCall(films, preset as Preset));
  }

  /** Plays something that was played lately. */
  play(index: number, cover: HTMLElement) {
    const { card, module } = this;
    const [item, id] = [this.recent.items[index], card.music.player()];
    if (!item || !module || !id) return;
    let call;
    try { call = module.play(id, item, false); } catch { return card.toast(say('Command failed')); } // the home's own module: Home settings says why
    takeTurn(id, card.hass);
    this.toSpeaker(cover);
    void card.report(card.call(...call), say('Playing {title}', { title: item.title }));
  }

  // --- Opened --------------------------------------------------------------------------------------------------------

  /** Movie night in the panel, or back to Home's. */
  toggleFilm() {
    const { card } = this;
    const open = this.opened !== 'film';
    card.overlay.close();
    if (card.room) card.showRoom(undefined);
    this.show(open ? 'film' : null);
  }

  close() {
    if (this.opened === 'film') this.show(null);
  }

  private show(opened: MediaPart['opened']) {
    if (this.opened === opened) return;
    this.opened = opened;
    const { card, card: { shadowRoot: root } } = this;
    if (opened !== 'film') this.movie = null;
    card.redraw();
    // Where the panel is below the plan, the menu for films slides it up. Anything else shows on the plan, which the panel may cover.
    if (opened === 'film' && card.matches('.compact,.isport,.stacked')) revealMenu(root, '#media-film');
    else root.getElementById('root')?.scrollTo({ top: 0, behavior: still(root) ? 'auto' : 'smooth' });
  }

  /** Goes with every update: the menu for films has helpers of its own, and the library has to know whose it is. */
  setHass(hass: HomeMap['hass']) {
    if (this.movie) this.movie.hass = hass;
    if (this.library) this.library.hass = hass;
  }

  draw() {
    const { card, library, opened, card: { hass, music, shadowRoot: root } } = this;
    const rail = root.getElementById('rail')!;
    if (opened) rail.dataset.opened = opened;
    else delete rail.dataset.opened;
    // They are dimmed for the film, and a tap on them does nothing. Nor does a key.
    for (const el of root.querySelectorAll<HTMLElement>('.over>:is(.bd,.spk)')) el.inert = opened === 'film';
    if (library) {
      library.entity = music.player() ?? '';
      library.hass = hass;
    }
    card.fill('media-film', opened === 'film' ? this.filmMenu() : nothing);
    if (opened !== 'music') return card.fill('media-deck', nothing);
    if (music.volumeDrag) return; // the volume slider is held: redraw when it is let go
    const id = music.player();
    const { state, status, idle } = readPlayer(hass, id);
    const says = isMissing(state) ? say('Offline') : idle && state !== 'off' ? '' : status;
    card.fill('media-deck', html`<header><h2>${haIcon('mdi:music')}${say('Music')}</h2><span role="status">${says}</span></header>
      ${deckHtml(hass, id, music.speakersHtml())}`);
    card.side.tick();
  }

  /** Movie night, a card of its own. */
  private filmMenu() {
    const { card } = this;
    if (!this.movie) {
      this.movie = document.createElement('movie-night-card');
      this.movie.setAttribute('embedded', '');
      this.movie.setConfig({});
    }
    this.movie.toggleAttribute('buttons-first', card.matches('.isport,.stacked'));
    this.movie.hass = card.hass;
    return html`${this.movie}${closeButton({ 'data-media': 'close' }, say('Back'))}`;
  }

  // --- The library over the plan -------------------------------------------------------------------------------------

  /** Opens the library. False when the player has none. */
  openLibrary() {
    const { card, module } = this;
    if (!module) return false;
    if (card.tabs.tab !== 'home') card.tabs.open('home');
    if (card.room) card.showRoom(undefined);
    if (card.overlay.shown === this.overlay) return true;
    const from = this.covers();
    const library = this.library = libraryElement();
    library.toggleAttribute('still', card.hasAttribute('still'));
    library.library = module;
    library.recent = this.recent.items;
    library.addEventListener('library-shown', () => this.deal(from), { once: true });
    library.addEventListener('library-play', (ev) => { if (ev instanceof CustomEvent) this.played(ev.detail as Played); });
    card.overlay.open(this.overlay);
    this.show('music');
    card.header.hint(say('Cover to play · Title for songs'));
    return true;
  }

  readonly overlay: Overlay = {
    name: 'over-music',
    title: () => say('Music library'),
    html: () => html`${this.library}${backToMap()}`,
    closed: () => {
      this.library = null;
      this.show(null);
    },
  };

  /** Something was picked: the plan comes back, and its cover flies to the speaker. */
  private played({ title, cover, accepted }: Played) {
    const { card } = this;
    if (cover) this.toSpeaker(cover);
    card.overlay.close();
    void card.report(accepted, say('Playing {title}', { title }));
  }

  /** Where the covers come from: the ones on Home, in the order that the library has them, else the player's. */
  private covers(): Box[] {
    const { shadowRoot: root } = this.card;
    const seen = (selector: string) =>
      Array.from(root.querySelectorAll(`#rc-mu ${selector}`), (el) => el.getBoundingClientRect()).filter(({ width }) => width);
    const small = seen('.rest-cover');
    return small.length ? small : seen('.pl-art');
  }

  /** Deals the covers out over the plan. */
  private deal(from: Box[]) {
    const list = this.library?.shadowRoot.querySelector('.list');
    const last = from[from.length - 1];
    if (!list || !last || still(list)) return;
    const bottom = list.getBoundingClientRect().bottom;
    [...list.querySelectorAll('.tile')].forEach((tile, i) => {
      const [to, cover] = [tile.getBoundingClientRect(), tile.querySelector('.th')?.getBoundingClientRect()];
      if (!(tile instanceof HTMLElement) || !cover?.width || to.top > bottom) return;
      const start = from[i] ?? last;
      tile.style.transformOrigin = '0 0';
      tile.animate([
        { transform: `translate(${start.x - to.x}px,${start.y - to.y}px) scale(${start.width / cover.width})`, opacity: from[i] ? 1 : 0 },
        { opacity: 1, offset: 0.35 }, { transform: 'none', opacity: 1 },
      ], { duration: 520, delay: 14 * i, easing: EASE, fill: 'backwards' });
    });
  }

  /** The cover becomes a record on its way to the speaker that will play it, if that is on the plan. */
  private toSpeaker(cover: HTMLElement) {
    const { overlay: { sky }, music, shadowRoot: root } = this.card;
    const id = music.player();
    const speaker = [...root.querySelectorAll<HTMLElement>('.spk')].find((el) => el.dataset.e === id)?.getBoundingClientRect();
    const [from, origin] = [cover.getBoundingClientRect(), sky.getBoundingClientRect()];
    if (!speaker?.width || !from.width || still(root)) return;
    const record = document.createElement('i');
    record.className = 'record';
    const picture = cover.querySelector('img')?.src;
    Object.assign(record.style, {
      left: `${from.x - origin.x}px`, top: `${from.y - origin.y}px`, width: `${from.width}px`, height: `${from.width}px`,
      backgroundImage: picture ? `url("${picture}")` : cover.style.backgroundImage,
    });
    sky.append(record);
    const size = Math.max(34, speaker.width);
    const scale = size / from.width;
    const [x, y] = [speaker.x + (speaker.width - size) / 2 - from.x, speaker.y + (speaker.height - size) / 2 - from.y];
    const at = (part: number, up: number, by: number, turn: number) => `translate(${x * part}px,${y * part - up}px) scale(${by}) rotate(${turn}turn)`;
    const landed = () => record.remove();
    record.animate([
      { transform: 'none', borderRadius: '10%' }, { transform: at(0.45, RISE, (1 + scale) / 2, 0.4), borderRadius: '50%', offset: 0.45 },
      { transform: at(1, 0, scale, 1), borderRadius: '50%', offset: 0.9 }, { transform: at(1, 0, scale, 1.1), borderRadius: '50%', opacity: 0 },
    ], { duration: THROW, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'both' }).finished.then(landed, landed);
  }
}
