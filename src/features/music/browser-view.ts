// The music library's items and bar as HTML: tiles, track rows and groups.

import { esc } from '../../core/text.ts';
import type { Folder, MediaItem } from '../../devices/player/types.ts';
import { ICONS } from './icons.ts';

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
const GROUPS: readonly [kind: string, heading: string][] = [
  ['artist', 'Artists'],
  ['album', 'Albums'],
  ['track', 'Songs'],
  ['playlist', 'Playlists'],
  ['music', 'Radio'],
  ['podcast', 'Podcasts'],
  ['directory', 'More'],
];

/** "Artist - Title" as [title, artist]. */
function names(title: string) {
  const cut = title.indexOf(' - ');
  return cut > 0 ? [title.slice(cut + 3), title.slice(0, cut)] as const : [title, ''] as const;
}

/** What a tap on an item does: artists open, playable items play, folders open. */
function tapOf(item: MediaItem) {
  if (item.media_class === 'artist' && item.can_expand) return 'open';
  if (item.can_play) return 'play';
  return item.can_expand ? 'open' : 'none';
}

/** How the items are drawn: inside a page, and with which addresses for their pictures. */
export interface ItemView { embedded: boolean; url(value?: string | null): string }

export function thumbHtml(item: MediaItem, { url }: Pick<ItemView, 'url'>) {
  const src = url(item.thumbnail);
  return `<div class="th"><ha-icon icon="${CLASS_ICONS[item.media_class ?? ''] || 'mdi:music'}"></ha-icon>${src ? `<img loading="lazy" src="${esc(src)}" alt=""/>` : ''}</div>`;
}

function tileHtml(item: MediaItem, i: number, view: ItemView) {
  const act = tapOf(item);
  const tracks = act === 'play' && item.can_expand && ['playlist', 'album', 'podcast'].includes(item.media_class ?? '');
  const round = item.media_class === 'artist' ? 'round' : '';
  if (view.embedded) {
    const [title, artist] = item.media_class === 'album' ? names(item.title) : [item.title, ''];
    return `<div class="tile ${round}" data-a="${act}" data-i="${i}" role="button">${thumbHtml(item, view)}<div class="tt"${tracks ? ` data-a="open" data-i="${i}" role="button" title="Show the songs"` : ''}><div class="tname">${esc(title)}${tracks ? '<ha-icon icon="mdi:chevron-right"></ha-icon>' : ''}</div>${artist ? `<div class="tby">${esc(artist)}</div>` : ''}</div></div>`;
  }
  return `<div class="tile ${round}" data-a="${act}" data-i="${i}" role="button">${thumbHtml(item, view)}<div class="tname">${esc(item.title)}</div>${tracks ? `<button class="more" data-a="open" data-i="${i}" aria-label="Show tracks"><ha-icon icon="mdi:format-list-bulleted"></ha-icon></button>` : ''}</div>`;
}

/** A track; "Artist - Title" shows as the title with the artist below. */
function rowHtml(item: MediaItem, i: number, view: ItemView) {
  const act = tapOf(item);
  const [title, artist] = names(item.title);
  return `<div class="row" data-a="${act}" data-i="${i}" role="button">${thumbHtml(item, view)}<div class="rt"><b>${esc(title)}</b>${artist ? `<span>${esc(artist)}</span>` : ''}</div><ha-icon icon="${act === 'open' ? 'mdi:chevron-right' : 'mdi:play-circle-outline'}"></ha-icon></div>`;
}

/** Items grouped by kind (tracks as rows, the rest as tiles), up to `limit`, or all in one `grid`. `shown`: by data-i. */
export function itemsHtml(items: MediaItem[], { limit, grid, ...view }: ItemView & { limit: number; grid: boolean }) {
  const shown: MediaItem[] = [];
  const tiles = (part: MediaItem[]) => `<div class="grid">${part.map((item) => tileHtml(item, shown.push(item) - 1, view)).join('')}</div>`;
  if (grid) return { html: tiles(items), shown };
  const groups = new Map<string, MediaItem[]>();
  for (const item of items) {
    const kind = CLASS_ICONS[item.media_class ?? ''] ? item.media_class! : 'directory';
    groups.set(kind, [...(groups.get(kind) ?? []), item]);
  }
  let html = '';
  for (const [kind, heading] of GROUPS) {
    const part = (groups.get(kind) ?? []).slice(0, limit - shown.length);
    if (!part.length) continue;
    if (groups.size > 1) html += `<div class="gh">${heading}</div>`;
    html += kind === 'track' ? part.map((item) => rowHtml(item, shown.push(item) - 1, view)).join('') : tiles(part);
  }
  if (items.length > shown.length) html += `<button class="moreb" data-a="moreb">Show more (${items.length - shown.length})</button>`;
  return { html, shown };
}

/** The bar when embedded: the tabs and search, the search box, or what is open with its buttons. */
export function barHtml(x: { tabs: readonly (Folder & { name: string })[]; tab: string; open?: { title: string; item?: MediaItem } | undefined; search: string; adding: boolean }) {
  const button = (a: string, label: string, icon: string, attrs = '') => `<button data-a="${a}" aria-label="${label}" title="${label}"${attrs}>${icon.startsWith('mdi:') ? `<ha-icon icon="${icon}"></ha-icon>` : icon}</button>`;
  const queue = button('queue', 'Add to queue', 'mdi:playlist-plus', ` aria-pressed="${x.adding}"`);
  if (x.open) {
    const { item, title } = x.open;
    const play = item?.can_play ? button('playall', 'Play all', ICONS.play!, ' class="go"') + button('shuffle', 'Shuffle', ICONS.shuffle!) : '';
    return button('back', 'Back', 'mdi:arrow-left') + `<div class="ttl">${esc(item?.media_class === 'album' ? names(title)[0] : title)}</div>${play}${queue}`;
  }
  if (x.search) return x.search + queue + button('tab', 'Close search', 'mdi:close', ` data-t="${x.tabs[0]!.id}"`);
  return `<nav>${x.tabs.map((t) => `<button data-a="tab" data-t="${t.id}" aria-pressed="${t.id === x.tab}">${t.name}</button>`).join('')}</nav>`
    + button('tab', 'Search', 'mdi:magnify', ' data-t="search"');
}
