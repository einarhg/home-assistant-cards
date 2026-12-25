// The music library window, <home-music-library>: a library's folders (playlists, radio, albums, artists) and search,
// for one player (its `entity`, with its `library` module). Tap to play now or add to the queue; playlists and albums open
// their tracks. It sends "library-close" when closed and "library-played" a moment after something starts playing.
// The room panel shows it inside its music page. Other cards open it over the page with openLibrary() in library.ts.
// With the `embedded` attribute (libraryElement() in music.ts) it lies over a page, which closes it: it starts with what was
// played or added last. It sends "library-shown" when it has drawn a list, and "library-play" at once when something is to play.

import { draw } from '../../ui/html.ts';
import { bindPressFeedback } from '../../ui/press.ts';
import { barHtml, itemsHtml, openedHtml, searchHtml, topHtml } from './browser-view.ts';
import { esc } from '../../core/text.ts';
import { fields, pictureUrl } from '../../core/ha.ts';
import type { Word } from '../../core/languages.ts';
import { say } from '../../core/say.ts';
import type { Folder, LibraryHass, MediaItem, PlayerModule } from '../../devices/player/types.ts';
import { CSS, EMBEDDED_CSS } from './browser-styles.ts';

/** The tabs beside the library's folders. Recent comes first when embedded. */
const SEARCH = { id: 'search', type: '', name: 'Search' satisfies Word, icon: 'mdi:magnify' };
const RECENT = { id: 'recent', type: '', name: 'Recent' satisfies Word, icon: 'mdi:history' };

const PAGE = 60; // items shown before "Show more"
const key = ({ id, type }: Folder) => `${type}|${id}`;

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
const message = (text: string) => `<div class="msg">${esc(text)}</div>`;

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
  private cache: Record<string, MediaItem[] | undefined> = {};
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
  }

  set hass(hass: LibraryHass | undefined) {
    this.latest = hass;
    this.start();
  }

  get hass() {
    return this.latest;
  }

  connectedCallback() {
    this.start();
  }

  private start() {
    if (!this.built && this.latest && this.entity && this.library) {
      this.built = true;
      this.tab = this.library.folders[0]!.id;
      if (this.embedded) {
        this.tab = 'recent';
        if (this.recent?.length) this.cache[key(RECENT)] = this.recent;
        const radio = this.library.folders.find(({ id }) => id === 'radio');
        if (radio) this.browse(radio).then((stations) => {
          if (!stations.length || this.opened.length || this.tab === 'search') return;
          this.draw(); // with its tab
          this.drawList();
        }, () => {});
      }
      this.draw();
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
    return [...(this.noRecent ? [] : [RECENT]), ...this.tabs.filter((tab) => tab !== SEARCH && (tab !== stations || this.cache[key(tab)]?.length))];
  }

  private async browse(folder: Folder) {
    const cached = this.cache[key(folder)];
    if (cached || !this.library) return cached ?? [];
    const items = folder.id === RECENT.id ? await this.library.recent(this.latest, this.entity) : await this.library.open(this.latest, this.entity, folder);
    this.cache[key(folder)] = items;
    return items;
  }

  /** The folder on screen: the last one opened, or the tab's. */
  private folder(): Node {
    if (this.opened.length) return this.opened[this.opened.length - 1]!;
    const tab = this.tab === RECENT.id ? RECENT : this.tabs.find((t) => t.id === this.tab) ?? SEARCH;
    return { id: tab.id, type: tab.type, title: tab.name, root: true };
  }

  private load() {
    const seq = ++this.newest;
    this.failure = '';
    this.limit = PAGE;
    if (this.tab === 'search' && !this.opened.length) {
      this.loading = false;
      this.items = null;
      this.drawList();
      if (this.query.trim().length >= 2) this.search();
      return;
    }
    const node = this.folder();
    this.loading = true;
    this.items = null;
    this.drawList();
    this.browse(node)
      .then((items) => {
        if (seq !== this.newest) return;
        if (node.id === 'recent' && !items.length) return this.skipRecent();
        this.loading = false;
        this.items = items;
        this.drawList();
      })
      .catch((e: unknown) => {
        if (seq !== this.newest) return;
        if (node.id === 'recent') return this.skipRecent();
        this.loading = false;
        this.failure = errorMessage(e, say('Could not load the library'));
        this.drawList();
      });
  }

  /** No recent items to show: start with the playlists instead. */
  private skipRecent() {
    this.noRecent = true;
    this.tab = this.tabs[0]!.id;
    this.draw();
    this.load();
  }

  private search() {
    const q = this.query.trim();
    const seq = ++this.newest;
    this.limit = PAGE;
    if (q.length < 2) {
      this.found = null;
      this.loading = false;
      this.drawList();
      return;
    }
    this.loading = true;
    this.failure = '';
    this.drawList();
    (this.library?.search(this.latest, this.entity, q) ?? Promise.resolve([]))
      .then((found) => {
        if (seq !== this.newest) return;
        this.found = found;
        this.loading = false;
        this.drawList();
      })
      .catch((e: unknown) => {
        if (seq !== this.newest) return;
        this.loading = false;
        this.failure = errorMessage(e, say('Search failed'));
        this.drawList();
      });
  }

  /** Plays (or queues) an item; `shuffle` true/false sets shuffle first. `cover`: its picture. */
  private play(item?: MediaItem | null, shuffle?: boolean, cover: HTMLElement | null = null) {
    const { latest: hass, library } = this;
    if (!hass?.callService || !library || !item) return;
    const mode = this.mode;
    const order = shuffle == null ? undefined : hass.callService('media_player', 'shuffle_set', { entity_id: this.entity, shuffle });
    const accepted = Promise.resolve(order).catch(() => {})
      .then(() => hass.callService?.(...library.play(this.entity, item, mode === 'add')))
      .then(() => {
        this.toast(say(mode === 'add' ? 'Added to queue: {title}' : 'Playing {title}', { title: item.title }));
        delete this.cache[key(RECENT)]; // its order just changed
        if (mode !== 'add') setTimeout(() => this.dispatchEvent(new CustomEvent('library-played')), 700);
        return true;
      })
      .catch((e: unknown) => {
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
        this.draw();
        this.load();
        break;
      case 'tab': {
        const tab = [RECENT, ...this.tabs].find(({ id }) => id === d.t);
        if (!tab) break;
        this.tab = tab.id;
        this.opened = [];
        if (this.embedded) this.mode = 'replace'; // its button is not on the tabs
        this.draw();
        this.load();
        break;
      }
      case 'mode':
        this.mode = d.m === 'add' ? 'add' : 'replace';
        this.shadowRoot.querySelectorAll<HTMLButtonElement>('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.m === this.mode));
        break;
      case 'queue':
        this.mode = this.mode === 'add' ? 'replace' : 'add';
        this.shadowRoot.querySelector('[data-a=queue]')?.setAttribute('aria-pressed', String(this.mode === 'add'));
        break;
      case 'play':
        this.play(item, undefined, this.shadowRoot.querySelector<HTMLElement>(`[data-i="${d.i}"] .th`));
        break;
      case 'open':
        if (!item) break;
        this.opened.push({ id: item.media_content_id, type: item.media_content_type, title: item.title, item });
        this.draw();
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
        this.drawList();
        break;
      case 'clear': {
        this.query = '';
        this.found = null;
        const input = this.shadowRoot.querySelector<HTMLInputElement>('#q');
        if (input) {
          input.value = '';
          input.focus();
        }
        ++this.newest;
        this.drawList();
        break;
      }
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

  /** The frame: top bar, tabs, search box; the list is filled by drawList. */
  private draw() {
    const open = this.opened[this.opened.length - 1];
    const search = this.tab === 'search' && !open ? searchHtml(this.query) : '';
    const adding = this.mode === 'add';
    const frame = this.embedded
      ? `<div class="bar">${barHtml({ tabs: this.pageTabs(), tab: this.tab, open, search, adding })}</div>`
      : topHtml({ tabs: this.tabs, tab: this.tab, open, search, adding });
    const css = this.embedded ? CSS + EMBEDDED_CSS : CSS;
    draw(`<style>${css}</style><div class="wrap">${frame}<div class="list"></div><div class="toast"></div></div>`, this.shadowRoot);
    const input = this.shadowRoot.querySelector<HTMLInputElement>('#q');
    if (input) {
      // keys typed here must not reach HA's own shortcuts
      const keep = (ev: Event) => ev.stopPropagation();
      ['keyup', 'keypress'].forEach((type) => input.addEventListener(type, keep));
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') return; // closes the library
        ev.stopPropagation();
        if (ev.key === 'Enter') {
          clearTimeout(this.typingTimer);
          this.search();
          input.blur();
        }
      });
      input.addEventListener('input', () => {
        this.query = input.value;
        clearTimeout(this.typingTimer);
        this.typingTimer = setTimeout(() => this.search(), 500);
      });
      if (!this.query)
        setTimeout(() => input.focus(), 60);
    }
  }

  private get view() {
    return { embedded: this.embedded, url: (path?: string | null) => pictureUrl(this.latest, path) };
  }

  private listHtml(items: MediaItem[]) {
    const { html, shown } = itemsHtml(items, { ...this.view, limit: this.limit, grid: this.folder().id === 'recent' });
    this.shown = shown;
    return html;
  }

  private drawList() {
    const sr = this.shadowRoot;
    const list = sr.querySelector('.list');
    const head = sr.querySelector('.dh');
    if (!list) return;
    const stack = this.opened;
    const searching = this.tab === 'search' && !stack.length;
    if (head) {
      const node = stack.length ? stack[stack.length - 1] : null;
      const item = node && node.item;
      head.innerHTML = item && item.can_play ? openedHtml(item, this.view) : '';
    }
    let html;
    if (this.loading) html = '<div class="spin"></div>';
    else if (this.failure) html = message(this.failure);
    else if (searching) {
      if (this.query.trim().length < 2 || this.found == null) html = message(say('Type to search your music, radio and playlists'));
      else html = this.found.length ? this.listHtml(this.found) : message(say('Nothing found'));
    } else html = this.items && this.items.length ? this.listHtml(this.items) : message(say('Nothing here yet'));
    list.innerHTML = html;
    // a picture that fails to load leaves the icon behind it
    sr.querySelectorAll('img').forEach((img) =>
      img.addEventListener('error', () => {
        if (img.parentNode) img.parentNode.removeChild(img);
      }),
    );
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
