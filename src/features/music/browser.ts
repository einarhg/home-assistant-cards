// <home-music-library> browses one player. It sends "library-close" on close and "library-played" after playback starts.
// The room panel shows it inside its music page. Other cards open it over the page with openLibrary() in library.ts.
// With the `embedded` attribute (libraryElement() in music.ts) it lies over a page, which closes it: it starts with what was
// played or added last. It sends "library-shown" when it has drawn a list, and "library-play" at once when something is to play.

import { draw, html } from '../../ui/html.ts';
import { bindPressFeedback } from '../../ui/press.ts';
import { barHtml, itemsHtml, openedHtml, searchHtml, topHtml } from './browser-view.ts';
import { fields, pictureUrl } from '../../core/ha.ts';
import type { Word } from '../../core/languages.ts';
import type { MediaItem } from '../../core/media.ts';
import { say } from '../../core/say.ts';
import { shuffleCall } from '../../devices/player/player.ts';
import type { Folder, LibraryHass, PlayerModule } from '../../devices/player/types.ts';
import { MusicFolders } from './folders.ts';
import { CSS, EMBEDDED_CSS } from './browser-styles.ts';

/** The tabs beside the library's folders. Recent comes first when embedded. */
const SEARCH = { id: 'search', type: '', name: 'Search' satisfies Word, icon: 'mdi:magnify' };
const RECENT = { id: 'recent', type: '', name: 'Recent' satisfies Word, icon: 'mdi:history' };

const PAGE = 60; // items shown before "Show more"

/** What "library-play" says: its name, its picture on the screen, and whether Home Assistant accepts it. */
export interface Played { title: string; cover: HTMLElement | null; accepted: Promise<boolean> }

interface Node extends Folder {
  title: string;
  item?: MediaItem;
  root?: true;
}

const errorMessage = (error: unknown, fallback: string) => {
  if (error instanceof Error) return error.message || fallback;
  const message = fields(error).message;
  return typeof message === 'string' && message ? message : fallback;
};

/** What the list says when it has no items. */
const message = (text: string) => html`<div class="msg">${text}</div>`;

class MusicLibrary extends HTMLElement {
  declare readonly shadowRoot: ShadowRoot;
  entity = '';
  library: PlayerModule | undefined;
  /** What was played last, when the page knows it already. */
  recent: MediaItem[] | undefined;
  private latest: LibraryHass | undefined;
  private built = false;
  private tab = '';
  /** The folders opened in the tab, the last one on screen. */
  private opened: Node[] = [];
  private cache = new MusicFolders();

  /** Play now, or add to the queue. */
  private mode: 'replace' | 'add' = 'replace';
  private query = '';
  /** What the search found, and what is in the folder. */
  private found: MediaItem[] | null = null;
  private items: MediaItem[] | null = null;
  private limit = PAGE;
  /** The number of the newest request. Older answers are dropped. */
  private newest = 0;
  private loading = false;
  private failure = '';
  /** The items on screen, by data-i. */
  private shown: MediaItem[] = [];
  private noRecent = false;
  /** The pictures that didn't load: the icon behind them stays. */
  private broken = new Set<string>();
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  private typingTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    bindPressFeedback(this.shadowRoot);
    this.shadowRoot.addEventListener('click', (ev) => {
      const el = ev.target instanceof Element ? ev.target.closest('[data-a]') : null;
      if (el instanceof HTMLElement) {
        ev.stopPropagation();
        this.act(el.dataset);
      }
    });
    this.shadowRoot.addEventListener('error', ({ target }) => {
      const address = target instanceof HTMLImageElement && target.getAttribute('src');
      if (!address || this.broken.has(address)) return;
      this.broken.add(address);
      this.draw();
    }, true);
    // What is typed must not reach Home Assistant's own shortcuts.
    for (const type of ['keyup', 'keypress', 'keydown'] as const) this.shadowRoot.addEventListener(type, (ev) => this.type(ev as KeyboardEvent));
    this.shadowRoot.addEventListener('input', ({ target }) => {
      if (!(target instanceof HTMLInputElement)) return;
      this.query = target.value;
      clearTimeout(this.typingTimer);
      this.typingTimer = setTimeout(() => this.search(), 500);
    });
  }

  /** A key in the search box. Escape closes the library. */
  private type(ev: KeyboardEvent) {
    if (!(ev.target instanceof HTMLInputElement) || (ev.type === 'keydown' && ev.key === 'Escape')) return;
    ev.stopPropagation();
    if (ev.type !== 'keydown' || ev.key !== 'Enter') return;
    clearTimeout(this.typingTimer);
    this.search();
    ev.target.blur();
  }

  set hass(hass: LibraryHass | undefined) {
    if (this.built && !this.cache.matches(hass, this.entity, this.library)) this.retire();
    this.latest = hass;
    this.start();
  }

  get hass() {
    return this.latest;
  }

  connectedCallback() {
    this.start();
  }

  disconnectedCallback() {
    clearTimeout(this.typingTimer);
    clearTimeout(this.toastTimer);
    queueMicrotask(() => { if (!this.isConnected) this.retire(); });
  }

  private retire() {
    ++this.newest;
    clearTimeout(this.typingTimer);
    clearTimeout(this.toastTimer);
    this.built = this.noRecent = false;
    this.cache = new MusicFolders();
    this.broken.clear();
    this.recent = undefined;
    this.opened = [];
    this.shown = [];
    this.query = '';
    this.mode = 'replace';
    this.found = this.items = null;
    draw(html``, this.shadowRoot);
  }

  private start() {
    if (!this.built && this.latest && this.entity && this.library) {
      this.cache = new MusicFolders(this.latest, this.entity, this.library);
      this.built = true;
      this.tab = this.library.folders[0]!.id;
      if (this.embedded) {
        this.tab = 'recent';
        const cache = this.cache;
        if (this.recent?.length) cache.set(RECENT, this.recent);
        const radio = this.library.folders.find(({ id }) => id === 'radio');
        if (radio) cache.browse(radio, this.library, this.latest, this.entity).then((stations) => {
          if (cache === this.cache && stations.length) this.draw(); // with its tab
        }, () => {});
      }
      this.load();
    }
  }

  private get embedded() {
    return this.hasAttribute('embedded');
  }

  /** The library's folders and search. */
  private get tabs() {
    return [...(this.library?.folders ?? []), SEARCH];
  }

  /** The tabs in the bar when embedded: Recent when the library knows it, Radio when there are stations. */
  private pageTabs() {
    const stations = this.tabs.find(({ id }) => id === 'radio');
    return [...(this.noRecent ? [] : [RECENT]), ...this.tabs.filter((tab) => tab !== SEARCH && (tab !== stations || this.cache.get(tab)?.length))];
  }

  /** The folder on screen: the last one opened, or the tab's. */
  private folder(): Node {
    if (this.opened.length) return this.opened[this.opened.length - 1]!;
    const tab = this.tab === RECENT.id ? RECENT : this.tabs.find((t) => t.id === this.tab) ?? SEARCH;
    return { id: tab.id, type: tab.type, title: tab.name, root: true };
  }

  private load() {
    clearTimeout(this.typingTimer); // its search would take the place of what opens now
    const seq = ++this.newest;
    this.failure = '';
    this.limit = PAGE;
    if (this.tab === 'search' && !this.opened.length) {
      this.loading = false;
      this.items = null;
      this.draw();
      if (this.query.trim().length >= 2) this.search();
      return;
    }
    const node = this.folder();
    this.loading = true;
    this.items = null;
    this.draw();
    this.cache.browse(node, this.library, this.latest, this.entity)
      .then((items) => {
        if (seq !== this.newest) return;
        if (node.id === 'recent' && !items.length) return this.skipRecent();
        this.loading = false;
        this.items = items;
        this.draw();
      })
      .catch((e: unknown) => {
        if (seq !== this.newest) return;
        if (node.id === 'recent') return this.skipRecent();
        this.loading = false;
        this.failure = errorMessage(e, say('Could not load the library'));
        this.draw();
      });
  }

  /** No recent items to show: start with the playlists instead. */
  private skipRecent() {
    this.noRecent = true;
    this.tab = this.tabs[0]!.id;
    this.load();
  }

  private search() {
    const q = this.query.trim();
    const seq = ++this.newest;
    this.limit = PAGE;
    if (q.length < 2) {
      this.found = null;
      this.loading = false;
      this.draw();
      return;
    }
    this.loading = true;
    this.failure = '';
    this.draw();
    (this.library?.search(this.latest, this.entity, q) ?? Promise.resolve([]))
      .then((found) => {
        if (seq !== this.newest) return;
        this.found = found;
        this.loading = false;
        this.draw();
      })
      .catch((e: unknown) => {
        if (seq !== this.newest) return;
        this.loading = false;
        this.failure = errorMessage(e, say('Search failed'));
        this.draw();
      });
  }

  /** Plays (or queues) an item; `shuffle` true/false sets shuffle first. `cover`: its picture. */
  private play(item?: MediaItem | null, shuffle?: boolean, cover: HTMLElement | null = null) {
    const { latest: hass, library } = this;
    if (!hass?.callService || !library || !item) return;
    const { mode, cache, entity } = this;
    // What was tapped plays on when the window closes, but not for another viewer or on another player.
    const wanted = () => cache.matches(this.latest, this.entity, this.library), open = () => this.cache === cache;
    const order = shuffle == null ? undefined : hass.callService(...shuffleCall(this.entity, shuffle));
    const accepted = Promise.resolve(order).catch(() => {})
      .then(() => wanted() ? hass.callService?.(...library.play(entity, item, mode === 'add')) : undefined)
      .then(() => {
        if (!wanted()) return false;
        if (!open()) return true;
        this.toast(say(mode === 'add' ? 'Added to queue: {title}' : 'Playing {title}', { title: item.title }));
        cache.delete(RECENT); // its order just changed
        if (mode !== 'add') setTimeout(() => {
          if (open()) this.dispatchEvent(new CustomEvent('library-played'));
        }, 700);
        return true;
      })
      .catch((e: unknown) => {
        if (!open()) return false;
        this.toast(say('Could not play: {why}', { why: errorMessage(e, say('error')) }), true);
        return false;
      });
    if (mode !== 'add') this.dispatchEvent(new CustomEvent<Played>('library-play', { detail: { title: item.title, cover, accepted } }));
  }

  private act(d: DOMStringMap) {
    const item = d.i != null ? this.shown[parseInt(d.i, 10)] : null;
    switch (d.a) {
      case 'close':
        this.dispatchEvent(new CustomEvent('library-close'));
        break;
      case 'back':
        this.opened.pop();
        if (this.embedded && !this.opened.length && this.tab !== 'search') this.mode = 'replace';
        this.load();
        break;
      case 'tab': {
        const tab = [RECENT, ...this.tabs].find(({ id }) => id === d.t);
        if (!tab) break;
        this.tab = tab.id;
        this.opened = [];
        if (this.embedded) this.mode = 'replace'; // its button is not on the tabs
        this.load();
        if (tab === SEARCH && !this.query) setTimeout(() => this.box?.focus(), 60);
        break;
      }
      case 'mode':
        this.mode = d.m === 'add' ? 'add' : 'replace';
        this.draw();
        break;
      case 'queue':
        this.mode = this.mode === 'add' ? 'replace' : 'add';
        this.draw();
        break;
      case 'play':
        this.play(item, undefined, this.shadowRoot.querySelector<HTMLElement>(`[data-i="${d.i}"] .th`));
        break;
      case 'open':
        if (!item) break;
        this.opened.push({ id: item.media_content_id, type: item.media_content_type, title: item.title, item });
        this.load();
        break;
      case 'playall':
        this.play(this.folder().item, false);
        break;
      case 'shuffle':
        this.play(this.folder().item, true);
        break;
      case 'moreb':
        this.limit += PAGE;
        this.draw();
        break;
      case 'clear':
        this.query = '';
        this.found = null;
        ++this.newest;
        this.draw();
        this.box?.focus();
        break;
      default:
    }
  }

  private toast(text: string, error?: boolean) {
    const el = this.shadowRoot.querySelector('.toast');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('err', !!error);
    el.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('on'), 2600);
  }

  /** The search box, while searching. */
  private get box() {
    return this.shadowRoot.querySelector<HTMLInputElement>('#q');
  }

  private get view() {
    return { embedded: this.embedded, adding: this.mode === 'add', url: (path?: string | null) => {
      const address = pictureUrl(this.latest, path);
      return this.broken.has(address) ? '' : address;
    } };
  }

  private listHtml(items: MediaItem[]) {
    const { list, shown } = itemsHtml(items, { ...this.view, limit: this.limit, grid: this.folder().id === 'recent' });
    this.shown = shown;
    return list;
  }

  /** What is in the folder on screen, or what the search found. */
  private list() {
    this.shown = [];
    if (this.loading) return html`<div class="spin"></div>`;
    if (this.failure) return message(this.failure);
    if (this.tab !== 'search' || this.opened.length) return this.items?.length ? this.listHtml(this.items) : message(say('Nothing here yet'));
    if (this.query.trim().length < 2 || !this.found) return message(say('Type to search your music, radio and playlists'));
    return this.found.length ? this.listHtml(this.found) : message(say('Nothing found'));
  }

  private draw() {
    const open = this.opened[this.opened.length - 1];
    const search = this.tab === 'search' && !open ? searchHtml(this.query) : '';
    const adding = this.mode === 'add';
    const frame = this.embedded ? html`<div class="bar">${barHtml({ tabs: this.pageTabs(), tab: this.tab, open, search, adding })}</div>`
      : topHtml({ tabs: this.tabs, tab: this.tab, open, search, adding, head: open?.item?.can_play ? openedHtml(open.item, this.view) : '' });
    draw(html`<style>${this.embedded ? CSS + EMBEDDED_CSS : CSS}</style><div class="wrap">${frame}
      <div class="list">${this.list()}</div><div class="toast" role="status"></div></div>`, this.shadowRoot);
    if (!this.loading && this.shown.length) this.dispatchEvent(new CustomEvent('library-shown'));
  }
}

/** Defines <home-music-library> (once). */
export function defineMusicLibrary() {
  if (!customElements.get('home-music-library')) customElements.define('home-music-library', MusicLibrary);
}

declare global {
  interface HTMLElementTagNameMap {
    'home-music-library': MusicLibrary;
  }
}
