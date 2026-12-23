// The music library window, <lr-music-browser>: Music Assistant's playlists, radio, albums and artists, and
// search, for one player (its `entity`). Tap to play now or add to the queue; playlists and albums open
// their tracks. It sends "lr-close" when closed and "lr-played" a moment after something starts playing.
// The Living Room panel shows it inside its music page; other cards open it over the page with
// openLibrary() in music.ts. Both define it first (defineMusicLibrary), so every card has it.
// With the `embedded` attribute (libraryElement() in music.ts) it is part of a page: always open, starting with what was
// played or added last. `shelf` then lays everything in one row to swipe.

import { bindPressFeedback } from '../../ui/press.ts';
import { ICONS } from './icons.ts';
import { PICKED, TRAY } from '../../ui/panel.ts';
import { SKY, SKY_INK, boxSizingCss, controlResetCss, u } from '../../ui/styles.ts';
import { esc } from '../../core/text.ts';
import type { HassServices } from '../../core/ha.ts';
import type { HassWebSocket } from '../../core/history.ts';
import type { PlayerHass } from './model.ts';

/** The tabs: each a Music Assistant library folder, except search. */
const TABS = [
  { id: 'playlists', name: 'Playlists', icon: 'mdi:playlist-music' },
  { id: 'radio', name: 'Radio', icon: 'mdi:radio' },
  { id: 'albums', name: 'Albums', icon: 'mdi:album' },
  { id: 'artists', name: 'Artists', icon: 'mdi:account-music' },
  { id: 'search', name: 'Search', icon: 'mdi:magnify' },
] as const;
/** The first tab when embedded. */
const RECENT = { id: 'recent', name: 'Recent', icon: 'mdi:history' } as const;

/** Icon for each kind of item (its media_class). */
const CLASS_ICONS: Readonly<Record<string, string | undefined>> = {
  artist: 'mdi:account-music',
  album: 'mdi:album',
  track: 'mdi:music-note',
  playlist: 'mdi:playlist-music',
  music: 'mdi:radio',
  podcast: 'mdi:podcast',
  directory: 'mdi:folder-music',
};

/** Groups in a mixed list (search results), in this order, with their headings. */
const GROUPS = [
  ['artist', 'Artists'],
  ['album', 'Albums'],
  ['track', 'Songs'],
  ['playlist', 'Playlists'],
  ['music', 'Radio'],
  ['podcast', 'Podcasts'],
  ['directory', 'More'],
];

const PAGE = 60; // items shown before "Show more"

const CSS = [
  `:host{position:absolute;top:0;left:0;right:0;bottom:0;z-index:4;display:block;--u:1vmin;color:#fff;font-family:var(--paper-font-body1_-_font-family,Roboto,-apple-system,sans-serif);-webkit-tap-highlight-color:transparent}`,
  boxSizingCss,
  `ha-icon{--mdc-icon-size:${u(5)};display:inline-flex}`,
  controlResetCss(),
  `.wrap{position:absolute;top:0;left:0;right:0;bottom:0;display:flex;flex-direction:column;padding:${u(2.2)} ${u(2.2)} 0;background:linear-gradient(180deg,rgba(8,12,30,.97),rgba(16,24,52,.97))}`,
  '.top{display:flex;align-items:center;flex:none}',
  `.ib{width:${u(12)};height:${u(12)};border-radius:50%;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;flex:none}`,
  `.ib ha-icon{--mdc-icon-size:${u(6.5)}}`,
  `.ttl{flex:1;min-width:0;margin:0 ${u(2.4)};font-size:${u(5)};font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
  `.seg{display:flex;flex:none;background:rgba(255,255,255,.1);border-radius:${u(6)};padding:${u(0.6)}}`,
  `.seg button{padding:${u(1.8)} ${u(3)};border-radius:${u(5)};font-size:${u(3.2)};font-weight:600;opacity:.75}`,
  '.seg button.on{background:#fff;color:#111;opacity:1}',
  `.tabs{display:flex;flex:none;overflow-x:auto;margin-top:${u(2)};padding-bottom:${u(0.6)};-webkit-overflow-scrolling:touch}`,
  `.tab{display:flex;align-items:center;flex:none;padding:${u(2)} ${u(3.2)};margin-right:${u(1.4)};border-radius:${u(6)};background:rgba(255,255,255,.1);font-size:${u(3.4)};font-weight:600;white-space:nowrap}`,
  `.tab ha-icon{margin-right:${u(1.2)};--mdc-icon-size:${u(4.8)}}`,
  '.tab.on{background:#fff;color:#111}',
  `.sbar{display:flex;align-items:center;flex:none;margin-top:${u(2)};padding:0 ${u(3)};height:${u(11)};border-radius:${u(6)};background:rgba(255,255,255,.12)}`,
  `.sbar input{flex:1;min-width:0;background:none;border:0;outline:none;color:#fff;font-size:${u(4)};margin:0 ${u(2)};font-family:inherit;-webkit-appearance:none;appearance:none}`,
  '.sbar input::placeholder{color:rgba(255,255,255,.5)}',
  '.sbar button{opacity:.7}',
  `.dhead{display:flex;align-items:center;flex:none;margin-top:${u(2)};padding:${u(1.6)};border-radius:${u(3.4)};background:rgba(255,255,255,.08)}`,
  `.dhead .th{width:${u(13)};height:${u(13)};padding-top:0;flex:none;border-radius:${u(2)}}`,
  `.dhead .dn{flex:1;min-width:0;margin:0 ${u(2.4)};font-size:${u(4)};font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
  `.pbtn{display:flex;align-items:center;flex:none;padding:${u(2.2)} ${u(3.4)};margin-left:${u(1.4)};border-radius:${u(6)};background:#fff;color:#111;font-weight:700;font-size:${u(3.3)}}`,
  '.pbtn.alt{background:rgba(255,255,255,.16);color:#fff}',
  `.pbtn ha-icon{margin-right:${u(1)};--mdc-icon-size:${u(5)}}`,
  '.mi{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.mi .f{fill:currentColor;stroke-width:1.2}',
  '.pbtn .mi{width:1.25em;height:1.25em;display:inline-block;vertical-align:-.25em;margin-right:.3em}',
  `.list{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;margin-top:${u(2)};padding-bottom:${u(5)}}`,
  `.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${u(2.6)} ${u(2.4)}}`,
  '@media (orientation:landscape){.grid{grid-template-columns:repeat(5,minmax(0,1fr))}}',
  '.tile{position:relative;min-width:0;cursor:pointer}',
  `.th{position:relative;width:100%;padding-top:100%;border-radius:${u(2.6)};overflow:hidden;background:rgba(255,255,255,.1);transition:transform .12s}`,
  `.th ha-icon{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);--mdc-icon-size:${u(10)};opacity:.45}`,
  '.th img{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;display:block}',
  '.tile.round .th{border-radius:50%}',
  '.tile:active .th{transform:scale(.95)}',
  `.tname{font-size:${u(3.1)};font-weight:600;margin-top:${u(1.2)};line-height:1.2;max-height:2.4em;overflow:hidden}`,
  `.more{position:absolute;top:${u(1.2)};right:${u(1.2)};width:${u(9)};height:${u(9)};border-radius:50%;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center}`,
  `.more ha-icon{--mdc-icon-size:${u(5)}}`,
  `.row{display:flex;align-items:center;width:100%;padding:${u(1.4)} ${u(0.6)};border-bottom:1px solid rgba(255,255,255,.07);cursor:pointer}`,
  `.row .th{width:${u(11)};height:${u(11)};padding-top:0;flex:none;border-radius:${u(1.6)}}`,
  `.row .th ha-icon{--mdc-icon-size:${u(6)}}`,
  `.rt{flex:1;min-width:0;margin-left:${u(2.4)}}`,
  `.rt b{display:block;font-size:${u(3.6)};font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
  `.rt span{display:block;font-size:${u(3)};opacity:.65;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
  `.row>ha-icon{opacity:.6;margin-left:${u(1.4)}}`,
  '.row:active{background:rgba(255,255,255,.08)}',
  `.gh{font-size:${u(3.8)};font-weight:700;margin:${u(3.4)} 0 ${u(1.6)}}`,
  '.gh:first-child{margin-top:0}',
  `.msg{text-align:center;opacity:.7;font-size:${u(3.8)};padding:${u(10)} ${u(4)}}`,
  `.spin{width:${u(9)};height:${u(9)};margin:${u(10)} auto;border-radius:50%;border:${u(1)} solid rgba(255,255,255,.2);border-top-color:#fff;animation:sp 1s linear infinite}`,
  '@keyframes sp{to{transform:rotate(360deg)}}',
  `.moreb{display:block;margin:${u(3.4)} auto 0;padding:${u(2.4)} ${u(6)};border-radius:${u(6)};background:rgba(255,255,255,.12);font-weight:600;font-size:${u(3.4)}}`,
  `.toast{position:absolute;left:50%;bottom:${u(4)};transform:translateX(-50%);padding:${u(2.2)} ${u(4.4)};border-radius:${u(6)};background:rgba(255,255,255,.96);color:#111;font-weight:600;font-size:${u(3.4)};opacity:0;transition:opacity .3s;pointer-events:none;white-space:nowrap;max-width:90%;overflow:hidden;text-overflow:ellipsis;box-shadow:0 ${u(1)} ${u(4)} rgba(0,0,0,.4)}`,
  '.toast.on{opacity:1}',
  '.toast.err{background:#e5484d;color:#fff}',
].join('');

/** As part of a page: the page's own card is round it. */
const EMBEDDED_CSS = `
  :host{--u:4.2px;z-index:0}
  .wrap{padding:0;background:none}
  .bar{display:flex;align-items:center;gap:8px;flex:none}
  .bar .ttl{margin:0 4px;font-size:16px}
  .bar button{flex:none;width:52px;height:52px;border-radius:17px;background:${TRAY};color:#acd7ff;display:grid;place-items:center;--mdc-icon-size:24px}
  .bar button[aria-pressed=true]{background:${PICKED};color:#fff}
  .bar .go{background:${SKY};color:${SKY_INK}}
  .bar .mi{width:24px;height:24px}
  .bar nav{flex:1;min-width:0;display:flex;padding:4px;gap:4px;border-radius:17px;background:${TRAY}}
  .bar nav button{flex:1 1 auto;width:auto;min-width:0;height:44px;padding:0 4px;border-radius:13px;background:none;color:inherit;font-size:14px;font-weight:500}
  .bar nav button[aria-pressed=true]{background:${PICKED}}
  .bar .sbar{flex:1;min-width:0;height:52px;margin:0;padding:0 14px;border-radius:17px;background:${TRAY}}
  .bar .sbar input{font-size:16px}
  .bar .sbar button{width:32px;height:44px;background:none;color:inherit}
  .list{margin-top:14px;padding:2px 2px 28px;scrollbar-width:none;-webkit-mask:linear-gradient(#000 calc(100% - 36px),#0000);mask:linear-gradient(#000 calc(100% - 36px),#0000)}
  .grid{grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:16px 14px}
  .th{border-radius:12px}
  .tt{padding-top:7px;min-height:44px}
  .tname{position:relative;margin:0;font-weight:500;line-height:1.3;white-space:nowrap;text-overflow:ellipsis}
  .tt[data-a] .tname{width:fit-content;max-width:100%;padding-right:16px}
  .tname ha-icon{position:absolute;top:0;right:-2px;--mdc-icon-size:17px;color:#8ea0c4}
  .tby{font-size:13px;line-height:1.3;color:#a9b7d2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .round{text-align:center}
  .msg{padding:24px 0;font-size:15px}
  .toast{bottom:14px}
  :host([shelf]){position:static}
  :host([shelf]) .wrap{position:relative}
  :host([shelf]) .list{flex:none;display:flex;gap:12px;min-height:151px;margin:12px -15px 0;padding:3px 15px 0;overflow:auto hidden;-webkit-mask:none;mask:none}
  :host([shelf]) .grid{display:contents}
  :host([shelf]) :is(.tile,.row){flex:0 0 104px;width:104px}
  :host([shelf]) .row{display:block;padding:0;border:0}
  :host([shelf]) .row .th{width:100%;height:auto;padding-top:100%;border-radius:12px}
  :host([shelf]) .rt{margin:7px 0 0}
  :host([shelf]) .rt b{font-size:13px;font-weight:500;line-height:1.3}
  :host([shelf]) .rt span{font-size:13px;line-height:1.3;color:#a9b7d2;opacity:1}
  :host([shelf]) :is(.gh,.row>ha-icon){display:none}
  :host([shelf]) :is(.msg,.spin){margin:auto}
  :host([shelf]) .moreb{flex:none;align-self:center;margin:0}
  @media(max-width:599px){
    .bar nav button{font-size:13px;padding:0 2px}
    :host([shelf]) .list{min-height:129px;margin-top:10px}
    :host([shelf]) .tt{min-height:32px}
    :host([shelf]) :is(.tile,.row){flex-basis:94px;width:94px}
    :host([shelf]) :is(.tby,.rt span){display:none}
  }
`;

export type MusicLibraryHass = PlayerHass & Partial<HassServices & HassWebSocket>;
type Tab = typeof TABS[number]['id'] | 'recent';

interface MediaItem {
  title: string;
  media_content_id: string;
  media_content_type: string;
  media_class?: string | null;
  thumbnail?: string | null;
  can_play?: boolean | null;
  can_expand?: boolean | null;
}
interface Node {
  id: string;
  type: string;
  title: string;
  item?: MediaItem;
  root?: true;
}

function fields(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : {};
}

function isMediaItem(value: unknown): value is MediaItem {
  const item = fields(value);
  return typeof item.title === 'string' && typeof item.media_content_id === 'string' &&
    typeof item.media_content_type === 'string' &&
    (item.media_class == null || typeof item.media_class === 'string') &&
    (item.thumbnail == null || typeof item.thumbnail === 'string') &&
    (item.can_play == null || typeof item.can_play === 'boolean') &&
    (item.can_expand == null || typeof item.can_expand === 'boolean');
}

/** "Artist - Title" as [title, artist]. */
function names(title: string) {
  const cut = title.indexOf(' - ');
  return cut > 0 ? [title.slice(cut + 3), title.slice(0, cut)] as const : [title, ''] as const;
}

const mediaItems = (value: unknown) => Array.isArray(value) ? value.filter(isMediaItem) : [];
const errorMessage = (error: unknown, fallback: string) => {
  if (error instanceof Error) return error.message || fallback;
  const message = fields(error).message;
  return typeof message === 'string' && message ? message : fallback;
};

class MusicLibrary extends HTMLElement {
  declare readonly shadowRoot: ShadowRoot;
  entity = '';
  _hass: MusicLibraryHass | undefined;
  _tab: Tab;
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
    this._tab = 'playlists';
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

  set hass(hass: MusicLibraryHass | undefined) {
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
    if (!this._built && this._hass && this.entity) {
      this._built = true;
      if (this._embedded) {
        this._tab = 'recent';
        this._browse('radio', 'music_assistant').then((stations) => {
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

  /** The tabs in the bar when embedded: Recent when Music Assistant answers, Radio when there are stations. */
  _pageTabs() {
    const has = (id: string) => this._cache[`music_assistant|${id}`]?.length;
    return [...(this._noRecent ? [] : [RECENT]), ...TABS.filter(({ id }) => id !== 'search' && (id !== 'radio' || has(id)))];
  }

  /** Playlists and albums in Music Assistant's own order: played last, then added last. */
  async _recent(): Promise<MediaItem[]> {
    const ask = (message: Record<string, unknown> & { type: string }) => Promise.resolve(this._hass?.callWS?.(message));
    const entry = fields(await ask({ type: 'config/entity_registry/get', entity_id: this.entity })).config_entry_id;
    const [playlists = [], albums = []] = await Promise.all(['playlist', 'album'].map(async (kind) => {
      const answer = await ask({
        type: 'call_service', domain: 'music_assistant', service: 'get_library', return_response: true,
        service_data: { config_entry_id: entry, media_type: kind, order_by: 'last_played_desc', limit: 12 },
      });
      const items = fields(fields(answer).response).items;
      return mediaItems((Array.isArray(items) ? items : []).map(fields).map(({ name, uri, image, artists }) => {
        const artist = Array.isArray(artists) ? artists.map((a) => fields(a).name).filter(Boolean).join('/') : '';
        return {
          title: artist ? `${artist} - ${String(name)}` : name, media_class: kind, media_content_id: uri, media_content_type: 'music',
          thumbnail: image, can_play: true, can_expand: true,
        };
      }));
    }));
    return Array.from({ length: Math.max(playlists.length, albums.length) }, (_, i) => [playlists[i], albums[i]]).flat().filter((item) => !!item);
  }

  _url(value?: string | null) {
    if (!value) return '';
    const url = String(value);
    return url.charAt(0) === '/' && this._hass && this._hass.hassUrl ? this._hass.hassUrl(url) : url;
  }

  async _browse(id: string, type: string) {
    const key = `${type}|${id}`;
    const cached = this._cache[key];
    if (cached) return cached;
    if (id === 'recent') return this._cache[key] = await this._recent();
    const result = await this._hass?.callWS?.({ type: 'media_player/browse_media', entity_id: this.entity, media_content_id: id, media_content_type: type });
    const children = mediaItems(fields(result).children);
    this._cache[key] = children;
    return children;
  }

  /** The folder on screen: the last one opened, or the tab's. */
  _node(): Node {
    if (this._stack.length) return this._stack[this._stack.length - 1]!;
    const tab = this._tab === 'recent' ? RECENT : TABS.find((t) => t.id === this._tab) || TABS[0];
    return { id: tab.id, type: 'music_assistant', title: tab.name, root: true };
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
    this._browse(node.id, node.type)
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
    this._tab = 'playlists';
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
    Promise.resolve(this._hass?.callWS?.({
      type: 'call_service', domain: 'media_player', service: 'search_media',
      service_data: { search_query: q }, target: { entity_id: this.entity }, return_response: true,
    }))
      .then((r) => {
        if (seq !== this._seq) return;
        const resp = fields(fields(r).response);
        const mine = fields(resp[this.entity] || resp);
        this._res = mediaItems(mine.result);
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

  /** What a tap on an item does: artists open, playable items play, folders open. */
  _actOf(item: MediaItem) {
    if (item.media_class === 'artist' && item.can_expand) return 'open';
    if (item.can_play) return 'play';
    return item.can_expand ? 'open' : 'none';
  }

  /** Plays (or queues) an item; `shuffle` true/false sets shuffle first. */
  _play(item?: MediaItem | null, shuffle?: boolean) {
    const hass = this._hass;
    if (!hass?.callService || !item) return;
    const mode = this._mode;
    const before = shuffle == null ? Promise.resolve() : Promise.resolve(hass.callService('media_player', 'shuffle_set', { entity_id: this.entity, shuffle: !!shuffle })).catch(() => {});
    before
      .then(() =>
        hass.callService?.('media_player', 'play_media', { entity_id: this.entity, media_content_id: item.media_content_id, media_content_type: item.media_content_type, enqueue: mode }),
      )
      .then(() => {
        this._toast((mode === 'add' ? 'Added to queue: ' : 'Playing ') + item.title);
        delete this._cache['music_assistant|recent']; // its order just changed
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
        const tab = [RECENT, ...TABS].find(({ id }) => id === d.t);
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

  /** The bar when embedded: the tabs and search, the search box, or what is open with its buttons. */
  _bar(search: string) {
    const button = (a: string, label: string, icon: string, attrs = '') => `<button data-a="${a}" aria-label="${label}" title="${label}"${attrs}>${icon.startsWith('mdi:') ? `<ha-icon icon="${icon}"></ha-icon>` : icon}</button>`;
    const queue = button('queue', 'Add to queue', 'mdi:playlist-plus', ` aria-pressed="${this._mode === 'add'}"`);
    const open = this._stack[this._stack.length - 1];
    if (open) {
      const play = open.item?.can_play ? button('playall', 'Play all', ICONS.play!, ' class="go"') + button('shuffle', 'Shuffle', ICONS.shuffle!) : '';
      return button('back', 'Back', 'mdi:arrow-left') + `<div class="ttl">${esc(open.item?.media_class === 'album' ? names(open.title)[0] : open.title)}</div>${play}${queue}`;
    }
    if (search) return search + queue + button('tab', 'Close search', 'mdi:close', ` data-t="${this._pageTabs()[0]!.id}"`);
    return `<nav>${this._pageTabs().map((t) => `<button data-a="tab" data-t="${t.id}" aria-pressed="${t.id === this._tab}">${t.name}</button>`).join('')}</nav>`
      + button('tab', 'Search', 'mdi:magnify', ' data-t="search"');
  }

  /** The frame: top bar, tabs, search box; the list is filled by _drawList. */
  _draw() {
    const stack = this._stack;
    const searching = this._tab === 'search' && !stack.length;
    const title = stack.length ? stack[stack.length - 1]!.title : 'Music library';
    const tabs = TABS.map((t) => `<button class="tab ${t.id === this._tab ? 'on' : ''}" data-a="tab" data-t="${t.id}"><ha-icon icon="${t.icon}"></ha-icon>${t.name}</button>`).join('');
    const search = searching
      ? `<div class="sbar"><ha-icon icon="mdi:magnify"></ha-icon><input id="q" type="text" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" placeholder="Search songs, artists, playlists" value="${esc(this._q)}"/><button data-a="clear" aria-label="Clear"><ha-icon icon="mdi:close-circle"></ha-icon></button></div>`
      : '';
    this.shadowRoot.innerHTML = this._embedded ? `<style>${CSS}${EMBEDDED_CSS}</style><div class="wrap"><div class="bar">${this._bar(search)}</div><div class="list"></div><div class="toast"></div></div>`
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
        setTimeout(() => {
          try {
            input.focus();
          } catch (e) {
            /* gone already */
          }
        }, 60);
    }
  }

  _thumb(item: MediaItem) {
    const url = this._url(item.thumbnail);
    return `<div class="th"><ha-icon icon="${CLASS_ICONS[item.media_class ?? ''] || 'mdi:music'}"></ha-icon>${url ? `<img loading="lazy" src="${esc(url)}" alt=""/>` : ''}</div>`;
  }

  _tile(item: MediaItem, i: number) {
    const act = this._actOf(item);
    const tracks = act === 'play' && item.can_expand && ['playlist', 'album', 'podcast'].includes(item.media_class ?? '');
    if (this._embedded) {
      const [title, artist] = item.media_class === 'album' ? names(item.title) : [item.title, ''];
      return `<div class="tile ${item.media_class === 'artist' ? 'round' : ''}" data-a="${act}" data-i="${i}" role="button">${this._thumb(item)}<div class="tt"${tracks ? ` data-a="open" data-i="${i}" role="button" title="Show the songs"` : ''}><div class="tname">${esc(title)}${tracks ? '<ha-icon icon="mdi:chevron-right"></ha-icon>' : ''}</div>${artist ? `<div class="tby">${esc(artist)}</div>` : ''}</div></div>`;
    }
    return `<div class="tile ${item.media_class === 'artist' ? 'round' : ''}" data-a="${act}" data-i="${i}" role="button">${this._thumb(item)}<div class="tname">${esc(item.title)}</div>${tracks ? `<button class="more" data-a="open" data-i="${i}" aria-label="Show tracks"><ha-icon icon="mdi:format-list-bulleted"></ha-icon></button>` : ''}</div>`;
  }

  /** A track row; "Artist - Title" shows as the title with the artist below. */
  _row(item: MediaItem, i: number) {
    const act = this._actOf(item);
    const [title, artist] = names(item.title);
    return `<div class="row" data-a="${act}" data-i="${i}" role="button">${this._thumb(item)}<div class="rt"><b>${esc(title)}</b>${artist ? `<span>${esc(artist)}</span>` : ''}</div><ha-icon icon="${act === 'open' ? 'mdi:chevron-right' : 'mdi:play-circle-outline'}"></ha-icon></div>`;
  }

  /** Items grouped by kind (tracks as rows, the rest as tiles), up to the current limit. */
  _listHtml(items: MediaItem[]) {
    this._shown = [];
    if (this._node().id === 'recent') return `<div class="grid">${items.map((item) => this._tile(item, this._shown.push(item) - 1)).join('')}</div>`;
    const limit = this._limit;
    let count = 0;
    let html = '';
    const groups: Record<string, MediaItem[]> = {};
    const order: string[] = [];
    items.forEach((item) => {
      const type = item.media_class ?? '';
      const kind = CLASS_ICONS[type] ? type : 'directory';
      if (!groups[kind]) {
        groups[kind] = [];
        order.push(kind);
      }
      groups[kind].push(item);
    });
    const rank = (kind: string) => {
      const i = GROUPS.findIndex((g) => g[0] === kind);
      return i > -1 ? i : 99;
    };
    order.sort((a, b) => rank(a) - rank(b));
    const headings = order.length > 1;
    for (const kind of order) {
      if (count >= limit) break;
      const part = (groups[kind] ?? []).slice(0, limit - count);
      count += part.length;
      if (headings) html += `<div class="gh">${GROUPS[rank(kind)]?.[1] ?? 'More'}</div>`;
      html +=
        kind === 'track'
          ? part.map((item) => this._row(item, this._shown.push(item) - 1)).join('')
          : `<div class="grid">${part.map((item) => this._tile(item, this._shown.push(item) - 1)).join('')}</div>`;
    }
    if (items.length > count) html += `<button class="moreb" data-a="moreb">Show more (${items.length - count})</button>`;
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
          ? `<div class="dhead">${this._thumb(item)}<div class="dn">${esc(item.title)}</div><button class="pbtn" data-a="playall">${ICONS.play}Play</button><button class="pbtn alt" data-a="shuffle">${ICONS.shuffle}Shuffle</button></div>`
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
