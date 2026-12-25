// The music library's items and bar as HTML: tiles, track rows and groups.

import type { Word } from '../../core/languages.ts';
import { say, sayWord } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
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
const GROUPS: readonly [kind: string, heading: Word][] = [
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
  const picture = src ? `<img loading="lazy" src="${esc(src)}" alt=""/>` : '';
  return `<div class="th">${haIcon(CLASS_ICONS[item.media_class ?? ''] || 'mdi:music')}${picture}</div>`;
}

function tileHtml(item: MediaItem, i: number, view: ItemView) {
  const act = tapOf(item);
  const tracks = act === 'play' && item.can_expand && ['playlist', 'album', 'podcast'].includes(item.media_class ?? '');
  const round = item.media_class === 'artist' ? 'round' : '';
  const tile = (text: string) =>
    `<div class="tile ${round}" data-a="${act}" data-i="${i}" role="button">${thumbHtml(item, view)}${text}</div>`;
  if (view.embedded) {
    const [title, artist] = item.media_class === 'album' ? names(item.title) : [item.title, ''];
    return tile([
      `<div class="tt"${tracks ? ` data-a="open" data-i="${i}" role="button" title="${say('Show the songs')}"` : ''}>`,
      `<div class="tname">${esc(title)}${tracks ? haIcon('mdi:chevron-right') : ''}</div>`,
      artist ? `<div class="tby">${esc(artist)}</div>` : '', '</div>',
    ].join(''));
  }
  const more = `<button class="more" data-a="open" data-i="${i}" aria-label="${say('Show tracks')}">${haIcon('mdi:format-list-bulleted')}</button>`;
  return tile(`<div class="tname">${esc(item.title)}</div>${tracks ? more : ''}`);
}

/** A track; "Artist - Title" shows as the title with the artist below. */
function rowHtml(item: MediaItem, i: number, view: ItemView) {
  const act = tapOf(item);
  const [title, artist] = names(item.title);
  return [
    `<div class="row" data-a="${act}" data-i="${i}" role="button">${thumbHtml(item, view)}`,
    `<div class="rt"><b>${esc(title)}</b>${artist ? `<span>${esc(artist)}</span>` : ''}</div>`,
    haIcon(act === 'open' ? 'mdi:chevron-right' : 'mdi:play-circle-outline'), '</div>',
  ].join('');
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
    if (groups.size > 1) html += `<div class="gh">${say(heading)}</div>`;
    html += kind === 'track' ? part.map((item) => rowHtml(item, shown.push(item) - 1, view)).join('') : tiles(part);
  }
  if (items.length > shown.length) html += `<button class="moreb" data-a="moreb">${say('Show more ({n})', { n: items.length - shown.length })}</button>`;
  return { html, shown };
}

interface Bar {
  tabs: readonly (Folder & { name: string })[];
  tab: string;
  /** The album, artist or playlist that is open. */
  open?: { title: string; item?: MediaItem } | undefined;
  /** The search box, while searching. */
  search: string;
  /** What is tapped goes to the queue. */
  adding: boolean;
}

/** The bar when embedded: the tabs and search, the search box, or what is open with its buttons. */
export function barHtml(x: Bar) {
  const button = (a: string, label: string, icon: Html | string, attrs = '') =>
    `<button data-a="${a}" aria-label="${label}" title="${label}"${attrs}>${typeof icon === 'string' ? haIcon(icon) : icon}</button>`;
  const queue = button('queue', say('Add to queue'), 'mdi:playlist-plus', ` aria-pressed="${x.adding}"`);
  if (x.open) {
    const { item, title } = x.open;
    const play = item?.can_play ? button('playall', say('Play all'), ICONS.play!, ' class="go"') + button('shuffle', say('Shuffle'), ICONS.shuffle!) : '';
    const name = item?.media_class === 'album' ? names(title)[0] : title;
    return button('back', say('Back'), 'mdi:arrow-left') + `<div class="ttl">${esc(name)}</div>${play}${queue}`;
  }
  if (x.search) return x.search + queue + button('tab', say('Close search'), 'mdi:close', ` data-t="${x.tabs[0]!.id}"`);
  return `<nav>${x.tabs.map((t) => `<button data-a="tab" data-t="${t.id}" aria-pressed="${t.id === x.tab}">${esc(sayWord(t.name))}</button>`).join('')}</nav>`
    + button('tab', say('Search'), 'mdi:magnify', ' data-t="search"');
}

/** The search box with what is in it. */
export const searchHtml = (query: string) => [
  `<div class="sbar">${haIcon('mdi:magnify')}<input id="q" type="text" autocomplete="off" autocorrect="off" spellcheck="false"`,
  ` enterkeyhint="search" placeholder="${say('Search songs, artists, playlists')}" value="${esc(query)}"/>`,
  `<button data-a="clear" aria-label="${say('Clear [button]')}">${haIcon('mdi:close-circle')}</button></div>`,
].join('');

/** The top of the library as a window of its own: back or close, its title, play or queue, the tabs. */
export function topHtml({ tabs, tab, open, search, adding }: Omit<Bar, 'tabs'> & { tabs: readonly (Folder & { name: string; icon?: string })[] }) {
  const [action, label, icon] = open ? ['back', say('Back'), 'mdi:arrow-left'] : ['close', say('Close'), 'mdi:close'];
  const mode = (id: string, on: boolean, name: string) => `<button data-a="mode" data-m="${id}" class="${on ? 'on' : ''}">${name}</button>`;
  const buttons = tabs.map(({ id, name, icon: symbol }) =>
    `<button class="tab ${id === tab ? 'on' : ''}" data-a="tab" data-t="${id}">${haIcon(symbol)}${esc(sayWord(name))}</button>`);
  return [
    `<div class="top"><button class="ib" data-a="${action}" aria-label="${label}">${haIcon(icon)}</button>`,
    `<div class="ttl">${esc(open?.title ?? say('Music library'))}</div>`,
    `<div class="seg">${mode('replace', !adding, say('Play now'))}${mode('add', adding, say('Add to queue'))}</div></div>`,
    `<div class="tabs">${buttons.join('')}</div>${search}<div class="dh"></div>`,
  ].join('');
}

/** The head of an open album or playlist: its cover and name, and buttons to play all of it. */
export const openedHtml = (item: MediaItem, view: ItemView) => [
  `<div class="dhead">${thumbHtml(item, view)}<div class="dn">${esc(item.title)}</div>`,
  `<button class="pbtn" data-a="playall">${ICONS.play}${say('Play')}</button>`,
  `<button class="pbtn alt" data-a="shuffle">${ICONS.shuffle}${say('Shuffle')}</button></div>`,
].join('');
