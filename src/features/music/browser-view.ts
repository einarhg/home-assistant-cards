// The music library's items and bar: tiles, track rows and groups.

import { fields } from '../../core/ha.ts';
import type { Word } from '../../core/languages.ts';
import type { MediaItem } from '../../core/media.ts';
import { say, sayWord } from '../../core/say.ts';
import { attributes, html, live } from '../../ui/html.ts';
import type { Attributes, Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import type { Folder } from '../../devices/player/types.ts';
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

/** How the items are drawn: inside a page, whether what is tapped goes to the queue, and with which addresses for their pictures. */
export interface ItemView { embedded: boolean; adding: boolean; url(value?: string | null): string }

export function thumbHtml(item: MediaItem, { url }: Pick<ItemView, 'url'>) {
  const src = url(item.thumbnail);
  return html`<div class="th">${haIcon(CLASS_ICONS[item.media_class ?? ''] || 'mdi:music')}${src ? html`<img loading="lazy" src=${src} alt="">` : ''}</div>`;
}

function tileHtml(item: MediaItem, i: number, view: ItemView) {
  const act = tapOf(item);
  const tracks = act === 'play' && item.can_expand && ['playlist', 'album', 'podcast'].includes(item.media_class ?? '');
  const round = item.media_class === 'artist' ? 'round' : '';
  const whole = (text: Html) => html`<button class="tile ${round}" data-a=${act} data-i=${i}>${thumbHtml(item, view)}${text}</button>`;
  /** Two buttons beside each other: one plays it, the other shows what is in it. */
  const two = (inCover: Html | '', other: Html) => html`<div class="tile"><button class="cover" data-a="play" data-i=${i}
    aria-label=${say(view.adding ? 'Add {title} to the queue' : 'Play {title}', { title: item.title })}>${thumbHtml(item, view)}${inCover}</button>
    ${other}</div>`;
  if (view.embedded) {
    const [title, artist] = item.media_class === 'album' ? names(item.title) : [item.title, ''];
    const words = html`<div class="tname">${title}${tracks ? haIcon('mdi:chevron-right') : ''}</div>${artist ? html`<div class="tby">${artist}</div>` : ''}`;
    if (!tracks) return whole(html`<div class="tt">${words}</div>`);
    return two(html`<span class="go">${view.adding ? haIcon('mdi:playlist-plus') : ICONS.play}</span>`,
      html`<button class="tt" data-a="open" data-i=${i} title=${say('Show the songs')}>${words}</button>`);
  }
  const name = html`<div class="tname">${item.title}</div>`;
  if (!tracks) return whole(name);
  return two(name, html`<button class="more" data-a="open" data-i=${i} aria-label=${say('Show tracks')}>${haIcon('mdi:format-list-bulleted')}</button>`);
}

/** A track; "Artist - Title" shows as the title with the artist below. */
function rowHtml(item: MediaItem, i: number, view: ItemView) {
  const act = tapOf(item);
  const [title, artist] = names(item.title);
  return html`<button class="row" data-a=${act} data-i=${i}>${thumbHtml(item, view)}
    <div class="rt"><b>${title}</b>${artist ? html`<span>${artist}</span>` : ''}</div>
    ${haIcon(act === 'open' ? 'mdi:chevron-right' : 'mdi:play-circle-outline')}</button>`;
}

/** Items grouped by kind (tracks as rows, the rest as tiles), up to `limit`, or all in one `grid`. `shown`: by data-i. */
export function itemsHtml(items: MediaItem[], { limit, grid, ...view }: ItemView & { limit: number; grid: boolean }): { list: unknown; shown: MediaItem[] } {
  const shown: MediaItem[] = [];
  const tiles = (part: MediaItem[]) => html`<div class="grid">${part.map((item) => tileHtml(item, shown.push(item) - 1, view))}</div>`;
  if (grid) return { list: tiles(items), shown };
  const groups = new Map<string, MediaItem[]>();
  for (const item of items) {
    const kind = CLASS_ICONS[item.media_class ?? ''] ? item.media_class! : 'directory';
    const group = groups.get(kind);
    if (group) group.push(item);
    else groups.set(kind, [item]);
  }
  const list: unknown[] = [];
  for (const [kind, heading] of GROUPS) {
    const part = (groups.get(kind) ?? []).slice(0, limit - shown.length);
    if (!part.length) continue;
    if (groups.size > 1) list.push(html`<div class="gh">${say(heading)}</div>`);
    list.push(kind === 'track' ? part.map((item) => rowHtml(item, shown.push(item) - 1, view)) : tiles(part));
  }
  const more = items.length - shown.length;
  if (more > 0) list.push(html`<button class="btn moreb" data-a="moreb">${say('Show more ({n})', { n: more })}</button>`);
  return { list, shown };
}

interface Bar {
  tabs: readonly (Folder & { name: string })[];
  tab: string;
  /** The album, artist or playlist that is open. */
  open?: { title: string; item?: MediaItem } | undefined;
  /** The search box, while searching. */
  search: Html | '';
  /** What is tapped goes to the queue. */
  adding: boolean;
}

/** The bar when embedded: the tabs and search, the search box, or what is open with its buttons. */
export function barHtml(x: Bar) {
  const button = (a: string, label: string, icon: Html | string | undefined, more: Attributes = {}, go = '') =>
    html`<button class="btn round${go}" data-a=${a} aria-label=${label}
        title=${label} ${attributes(more)}>${typeof icon === 'string' ? haIcon(icon) : icon}</button>`;
  const queue = button('queue', say('Add to queue'), 'mdi:playlist-plus', { 'aria-pressed': x.adding });
  if (x.open) {
    const { item, title } = x.open;
    const play = [button('playall', say('Play all'), ICONS.play, {}, ' go'), button('shuffle', say('Shuffle'), ICONS.shuffle)];
    const name = item?.media_class === 'album' ? names(title)[0] : title;
    return html`${button('back', say('Back'), 'mdi:arrow-left')}<div class="ttl">${name}</div>${item?.can_play ? play : ''}${queue}`;
  }
  if (x.search) return html`${x.search}${queue}${button('tab', say('Close search'), 'mdi:close', { 'data-t': x.tabs[0]!.id })}`;
  return html`<nav class="pick">${x.tabs.map((t) => html`<button data-a="tab" data-t=${t.id}
      aria-pressed=${t.id === x.tab}>${sayWord(t.name)}</button>`)}</nav>${
    button('tab', say('Search'), 'mdi:magnify', { 'data-t': 'search' })}`;
}

/** The search box with what is in it. */
export const searchHtml = (query: string) => html`<div class="sbar">${haIcon('mdi:magnify')}
  <input id="q" type="text" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"
    placeholder=${say('Search songs, artists, playlists')} value=${query} .value=${live(query)}>
  <button data-a="clear" aria-label=${say('Clear [button]')}>${haIcon('mdi:close-circle')}</button></div>`;

/** The top of the library as a window of its own: back or close, its title, play or queue, the tabs, and the `head` of what is open. */
export function topHtml({ tabs, tab, open, search, adding, head }: Omit<Bar, 'tabs'> & {
  tabs: readonly (Folder & { name: string; icon?: string })[]; head: Html | '';
}) {
  const [action, label, icon] = open ? ['back', say('Back'), 'mdi:arrow-left'] : ['close', say('Close'), 'mdi:close'];
  const mode = (id: string, on: boolean, name: string) => html`<button data-a="mode" data-m=${id} aria-pressed=${on}>${name}</button>`;
  return html`<div class="top"><button class="btn round" data-a=${action} aria-label=${label}>${haIcon(icon)}</button>
      <div class="ttl">${open?.title ?? say('Music library')}</div>
      <div class="pick">${mode('replace', !adding, say('Play now'))}${mode('add', adding, say('Add to queue'))}</div></div>
    <div class="pick tabs">${tabs.map(({ id, name, icon: symbol }) =>
      html`<button data-a="tab" data-t=${id} aria-pressed=${id === tab}>${
        haIcon(symbol)}${sayWord(name)}</button>`)}</div>
    ${search}<div class="dh">${head}</div>`;
}

/** The head of an open album or playlist: its cover and name, and buttons to play all of it. */
export const openedHtml = (item: MediaItem, view: ItemView) => html`<div class="dhead">${thumbHtml(item, view)}<div class="dn">${item.title}</div>
  <button class="btn go" data-a="playall">${ICONS.play}${say('Play')}</button>
  <button class="btn" data-a="shuffle">${ICONS.shuffle}${say('Shuffle')}</button></div>`;

/** What went wrong, in the words of Home Assistant if it has any. */
export const errorMessage = (error: unknown, fallback: string) => {
  if (error instanceof Error) return error.message || fallback;
  const message = fields(error).message;
  return typeof message === 'string' && message ? message : fallback;
};

/** What the list says when it has no items. */
export const message = (text: string) => html`<div class="msg">${text}</div>`;
