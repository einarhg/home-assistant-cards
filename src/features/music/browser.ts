// The music library window, <lr-music-browser>: a library's folders (playlists, radio, albums, artists) and search,
// for one player (its `entity`, with its `library` module). Tap to play now or add to the queue; playlists and albums open
// their tracks. It sends "lr-close" when closed and "lr-played" a moment after something starts playing.
// The Living Room panel shows it inside its music page; other cards open it over the page with
// openLibrary() in music.ts. Both define it first (defineMusicLibrary), so every card has it.
// With the `embedded` attribute (libraryElement() in music.ts) it is part of a page: always open, starting with what was
// played or added last. `shelf` then lays everything in one row to swipe.

import { bindPressFeedback } from '../../ui/press.ts';
import { barHtml, itemsHtml, thumbHtml } from './browser-view.ts';
import { ICONS } from './icons.ts';
import { esc } from '../../core/text.ts';
import { fields } from '../../core/ha.ts';
import type { Folder, LibraryHass, MediaItem, PlayerModule } from '../../devices/player/types.ts';
import { CSS, EMBEDDED_CSS } from './browser-styles.ts';

/** The tabs beside the library's folders. Recent comes first when embedded. */
const SEARCH = { id: 'search', type: '', name: 'Search', icon: 'mdi:magnify' };
const RECENT = { id: 'recent', type: '', name: 'Recent', icon: 'mdi:history' };

const PAGE = 60; // items shown before "Show more"
const key = ({ id, type }: Folder) => `${type}|${id}`;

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

class MusicLibrary extends HTMLElement {
  declare readonly shadowRoot: ShadowRoot;
  entity = '';
  library: PlayerModule | undefined;
  _hass: LibraryHass | undefined;
  _tab: string;
  _stack: Node[];
  _cache: Record<string, MediaItem[] | undefined>;
  _mode: 'replace' | 'add';
  _q: string;
  _res: MediaItem[] | null;
  _items: MediaItem[] | null;
  _limit: number;
  _seq: number;
  _loading: boolean;
  _err: string;
  _shown: MediaItem[];
  _built: boolean;
  _noRecent = false;
  _tt: ReturnType<typeof setTimeout> | undefined;
  _qt: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    bindPressFeedback(this.shadowRoot);
    this._tab = '';
    this._stack = []; // opened folders: { id, type, title, item }
    this._cache = {};
    this._mode = 'replace'; // play now, or 'add' to the queue
    this._q = '';
    this._res = null; // search results
    this._items = null;
    this._limit = PAGE;
    this._seq = 0; // newest request; older answers are dropped
    this._loading = false;
    this._err = '';
    this._shown = []; // items on screen, by data-i
    this._built = false;
    this.shadowRoot.addEventListener('click', (ev) => {
      const el = ev.target instanceof Element ? ev.target.closest('[data-a]') : null;
      if (el instanceof HTMLElement) {
        ev.stopPropagation();
        this._act(el.dataset);
      }
    });
  }

  set hass(hass: LibraryHass | undefined) {
    this._hass = hass;
    this._start();
  }

  get hass() {
    return this._hass;
  }

  connectedCallback() {
    this._start();
  }

  _start() {
    if (!this._built && this._hass && this.entity && this.library) {
      this._built = true;
      this._tab = this.library.folders[0]!.id;
      if (this._embedded) {
        this._tab = 'recent';
        const radio = this.library.folders.find(({ id }) => id === 'radio');
        if (radio) this._browse(radio).then((stations) => {
          if (!stations.length || this._stack.length || this._tab === 'search') return;
          this._draw(); // with its tab
          this._drawList();
        }, () => {});
      }
      this._draw();
      this._go();
    }
  }

  get _embedded() {
    return this.hasAttribute('embedded');
  }

  /** The library's folders and search. */
  get _tabs() {
    return [...(this.library?.folders ?? []), SEARCH];
  }

  /** The tabs in the bar when embedded: Recent when the library knows it, Radio when there are stations. */
  _pageTabs() {
    const stations = this._tabs.find(({ id }) => id === 'radio');
    return [...(this._noRecent ? [] : [RECENT]), ...this._tabs.filter((tab) => tab !== SEARCH && (tab !== stations || this._cache[key(tab)]?.length))];
  }

  _url(value?: string | null) {
    if (!value) return '';
    const url = String(value);
    return url.charAt(0) === '/' && this._hass && this._hass.hassUrl ? this._hass.hassUrl(url) : url;
  }

  async _browse(folder: Folder) {
    const cached = this._cache[key(folder)];
    if (cached || !this.library) return cached ?? [];
    const items = folder.id === RECENT.id ? await this.library.recent(this._hass, this.entity) : await this.library.open(this._hass, this.entity, folder);
    this._cache[key(folder)] = items;
    return items;
  }

  /** The folder on screen: the last one opened, or the tab's. */
  _node(): Node {
    if (this._stack.length) return this._stack[this._stack.length - 1]!;
    const tab = this._tab === RECENT.id ? RECENT : this._tabs.find((t) => t.id === this._tab) ?? SEARCH;
    return { id: tab.id, type: tab.type, title: tab.name, root: true };
  }

  _go() {
    const seq = ++this._seq;
    this._err = '';
    this._limit = PAGE;
    if (this._tab === 'search' && !this._stack.length) {
      this._loading = false;
      this._items = null;
      this._drawList();
      if (this._q.trim().length >= 2) this._search();
      return;
    }
    const node = this._node();
    this._loading = true;
    this._items = null;
    this._drawList();
    this._browse(node)
      .then((items) => {
        if (seq !== this._seq) return;
        if (node.id === 'recent' && !items.length) return this._skipRecent();
        this._loading = false;
        this._items = items;
        this._drawList();
      })
      .catch((e: unknown) => {
        if (seq !== this._seq) return;
        if (node.id === 'recent') return this._skipRecent();
        this._loading = false;
        this._err = errorMessage(e, 'Could not load the library');
        this._drawList();
      });
  }

  /** No recent items to show: start with the playlists instead. */
  _skipRecent() {
    this._noRecent = true;
    this._tab = this._tabs[0]!.id;
    this._draw();
    this._go();
  }

  _search() {
    const q = this._q.trim();
    const seq = ++this._seq;
    this._limit = PAGE;
    if (q.length < 2) {
      this._res = null;
      this._loading = false;
      this._drawList();
      return;
    }
    this._loading = true;
    this._err = '';
    this._drawList();
    (this.library?.search(this._hass, this.entity, q) ?? Promise.resolve([]))
      .then((found) => {
        if (seq !== this._seq) return;
        this._res = found;
        this._loading = false;
        this._drawList();
      })
      .catch((e: unknown) => {
        if (seq !== this._seq) return;
        this._loading = false;
        this._err = errorMessage(e, 'Search failed');
        this._drawList();
      });
  }

  /** Plays (or queues) an item; `shuffle` true/false sets shuffle first. */
  _play(item?: MediaItem | null, shuffle?: boolean) {
    const { _hass: hass, library } = this;
    if (!hass?.callService || !library || !item) return;
    const mode = this._mode;
    const before = shuffle == null ? Promise.resolve() : Promise.resolve(hass.callService('media_player', 'shuffle_set', { entity_id: this.entity, shuffle: !!shuffle })).catch(() => {});
    before
      .then(() => hass.callService?.(...library.play(this.entity, item, mode === 'add')))
      .then(() => {
        this._toast((mode === 'add' ? 'Added to queue: ' : 'Playing ') + item.title);
        delete this._cache[key(RECENT)]; // its order just changed
        if (mode !== 'add') setTimeout(() => this.dispatchEvent(new CustomEvent('lr-played')), 700);
      })
      .catch((e: unknown) => this._toast(`Could not play: ${errorMessage(e, 'error')}`, true));
  }

  _act(d: DOMStringMap) {
    const item = d.i != null ? this._shown[parseInt(d.i, 10)] : null;
    switch (d.a) {
      case 'close':
        this.dispatchEvent(new CustomEvent('lr-close'));
        break;
      case 'back':
        this._stack.pop();
        if (this._embedded && !this._stack.length && this._tab !== 'search') this._mode = 'replace';
        this._draw();
        this._go();
        break;
      case 'tab': {
        const tab = [RECENT, ...this._tabs].find(({ id }) => id === d.t);
        if (!tab) break;
        this._tab = tab.id;
        this._stack = [];
        if (this._embedded) this._mode = 'replace'; // its button is not on the tabs
        this._draw();
        this._go();
        break;
      }
      case 'mode':
        this._mode = d.m === 'add' ? 'add' : 'replace';
        this.shadowRoot.querySelectorAll<HTMLButtonElement>('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.m === this._mode));
        break;
      case 'queue':
        this._mode = this._mode === 'add' ? 'replace' : 'add';
        this.shadowRoot.querySelector('[data-a=queue]')?.setAttribute('aria-pressed', String(this._mode === 'add'));
        break;
      case 'play':
        this._play(item);
        break;
      case 'open':
        if (!item) break;
        this._stack.push({ id: item.media_content_id, type: item.media_content_type, title: item.title, item });
        this._draw();
        this._go();
        break;
      case 'playall':
        this._play(this._node().item, false);
        break;
      case 'shuffle':
        this._play(this._node().item, true);
        break;
      case 'moreb':
        this._limit += PAGE;
        this._drawList();
        break;
      case 'clear': {
        this._q = '';
        this._res = null;
        const input = this.shadowRoot.querySelector<HTMLInputElement>('#q');
        if (input) {
          input.value = '';
          input.focus();
        }
        ++this._seq;
        this._drawList();
        break;
      }
      default:
    }
  }

  _toast(text: string, error?: boolean) {
    const el = this.shadowRoot.querySelector('.toast');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('err', !!error);
    el.classList.add('on');
    clearTimeout(this._tt);
    this._tt = setTimeout(() => el.classList.remove('on'), 2600);
  }

  /** The frame: top bar, tabs, search box; the list is filled by _drawList. */
  _draw() {
    const stack = this._stack;
    const searching = this._tab === 'search' && !stack.length;
    const title = stack.length ? stack[stack.length - 1]!.title : 'Music library';
    const tabs = this._tabs.map((t) => `<button class="tab ${t.id === this._tab ? 'on' : ''}" data-a="tab" data-t="${t.id}"><ha-icon icon="${t.icon}"></ha-icon>${t.name}</button>`).join('');
    const search = searching
      ? `<div class="sbar"><ha-icon icon="mdi:magnify"></ha-icon><input id="q" type="text" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" placeholder="Search songs, artists, playlists" value="${esc(this._q)}"/><button data-a="clear" aria-label="Clear"><ha-icon icon="mdi:close-circle"></ha-icon></button></div>`
      : '';
    this.shadowRoot.innerHTML = this._embedded ? `<style>${CSS}${EMBEDDED_CSS}</style><div class="wrap"><div class="bar">${barHtml({ tabs: this._pageTabs(), tab: this._tab, open: stack[stack.length - 1], search, adding: this._mode === 'add' })}</div><div class="list"></div><div class="toast"></div></div>`
      : `<style>${CSS}</style><div class="wrap"><div class="top"><button class="ib" data-a="${stack.length ? 'back' : 'close'}" aria-label="${stack.length ? 'Back' : 'Close'}"><ha-icon icon="${stack.length ? 'mdi:arrow-left' : 'mdi:close'}"></ha-icon></button><div class="ttl">${esc(title)}</div><div class="seg"><button data-a="mode" data-m="replace" class="${this._mode === 'replace' ? 'on' : ''}">Play now</button><button data-a="mode" data-m="add" class="${this._mode === 'add' ? 'on' : ''}">Add to queue</button></div></div><div class="tabs">${tabs}</div>${search}<div class="dh"></div><div class="list"></div><div class="toast"></div></div>`;
    const input = this.shadowRoot.querySelector<HTMLInputElement>('#q');
    if (input) {
      // keys typed here must not reach HA's own shortcuts
      const keep = (ev: Event) => ev.stopPropagation();
      ['keyup', 'keypress'].forEach((type) => input.addEventListener(type, keep));
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') return; // closes the library
        ev.stopPropagation();
        if (ev.key === 'Enter') {
          clearTimeout(this._qt);
          this._search();
          input.blur();
        }
      });
      input.addEventListener('input', () => {
        this._q = input.value;
        clearTimeout(this._qt);
        this._qt = setTimeout(() => this._search(), 500);
      });
      if (!this._q)
        setTimeout(() => input.focus(), 60);
    }
  }

  private get _view() {
    return { embedded: this._embedded, url: (value?: string | null) => this._url(value) };
  }

  _listHtml(items: MediaItem[]) {
    const { html, shown } = itemsHtml(items, { ...this._view, limit: this._limit, grid: this._node().id === 'recent' });
    this._shown = shown;
    return html;
  }

  _drawList() {
    const sr = this.shadowRoot;
    const list = sr.querySelector('.list');
    const head = sr.querySelector('.dh');
    if (!list) return;
    const stack = this._stack;
    const searching = this._tab === 'search' && !stack.length;
    if (head) {
      const node = stack.length ? stack[stack.length - 1] : null;
      const item = node && node.item;
      head.innerHTML =
        item && item.can_play
          ? `<div class="dhead">${thumbHtml(item, this._view)}<div class="dn">${esc(item.title)}</div><button class="pbtn" data-a="playall">${ICONS.play}Play</button><button class="pbtn alt" data-a="shuffle">${ICONS.shuffle}Shuffle</button></div>`
          : '';
    }
    let html;
    if (this._loading) html = '<div class="spin"></div>';
    else if (this._err) html = `<div class="msg">${esc(this._err)}</div>`;
    else if (searching) {
      if (this._q.trim().length < 2 || this._res == null) html = '<div class="msg">Type to search your music, radio and playlists</div>';
      else html = this._res.length ? this._listHtml(this._res) : '<div class="msg">Nothing found</div>';
    } else html = this._items && this._items.length ? this._listHtml(this._items) : '<div class="msg">Nothing here yet</div>';
    list.innerHTML = html;
    // a picture that fails to load leaves the icon behind it
    sr.querySelectorAll('img').forEach((img) =>
      img.addEventListener('error', () => {
        if (img.parentNode) img.parentNode.removeChild(img);
      }),
    );
  }
}

/** Defines <lr-music-browser> (once). */
export function defineMusicLibrary() {
  if (!customElements.get('lr-music-browser')) customElements.define('lr-music-browser', MusicLibrary);
}

declare global {
  interface HTMLElementTagNameMap {
    'lr-music-browser': MusicLibrary;
  }
}
