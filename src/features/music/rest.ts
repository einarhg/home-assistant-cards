// A player at rest: what it played last, with a button to go on, and what was played lately, one tap each.

import { pictureUrl, viewerId, viewerScope } from '../../core/ha.ts';
import { MINUTE } from '../../core/time.ts';
import { KeptList } from '../../core/kept-list.ts';
import type { MediaItem } from '../../core/media.ts';
import { say } from '../../core/say.ts';
import { cssUrl } from '../../core/text.ts';
import { readPlayer } from '../../devices/player/player.ts';
import type { LibraryHass, PlayerModule } from '../../devices/player/types.ts';
import { attributes, html, nothing } from '../../ui/html.ts';
import type { Attributes, Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { EDGE, px, SOFT } from '../../ui/styles.ts';
import { ICONS } from './icons.ts';

type Library = Pick<PlayerModule, 'recent'>;
interface Read {
  connection: unknown;
  result: Promise<MediaItem[]>;
  consumers: Set<RecentMusic>;
}
// Only pending work is shared. A player can use a different private module in another home.
const reads = new WeakMap<Library, Map<string, Read>>();

export class RecentMusic {
  private list: KeptList<MediaItem>;
  private release: ((invalidate?: boolean) => void) | undefined;
  private connection: unknown;
  private source = '';
  private library: Library | undefined;

  constructor(changed: () => void) {
    this.list = new KeptList(changed, { keep: 5 * MINUTE });
  }

  get items() { return this.list.items; }

  /** Goes with every update. */
  connect(hass: LibraryHass | undefined, library: Library | undefined, player: string) {
    const connection = hass && 'connection' in hass ? hass.connection : hass?.callWS;
    const source = JSON.stringify([viewerScope(hass), player]);
    if (this.connection !== connection || this.source !== source || this.library !== library) this.reset();
    this.connection = connection;
    this.source = source;
    this.library = library;
    this.list.connect([connection, source, library], library && hass?.callWS && (() => {
      this.release?.(true);
      if (!viewerId(hass)) return library.recent(hass, player);
      const pending = reads.get(library) ?? new Map<string, Read>();
      reads.set(library, pending);
      const existing = pending.get(source);
      if (existing && existing.connection === connection) {
        this.join(pending, source, existing);
        return existing.result;
      }
      const read = { connection, result: library.recent(hass, player), consumers: new Set<RecentMusic>() };
      pending.set(source, read);
      const finish = () => {
        if (pending.get(source) === read) pending.delete(source);
        for (const consumer of read.consumers) consumer.release = undefined;
        read.consumers.clear();
      };
      read.result.then(finish, finish);
      this.join(pending, source, read);
      return read.result;
    }));
  }

  private join(pending: Map<string, Read>, source: string, read: Read) {
    read.consumers.add(this);
    this.release = (invalidate) => {
      read.consumers.delete(this);
      if ((invalidate || !read.consumers.size) && pending.get(source) === read) pending.delete(source);
      this.release = undefined;
    };
  }

  /** Something was played: the next update asks again. */
  forget() {
    this.release?.(true);
    this.list.forget();
  }
  reset() {
    this.release?.();
    this.connection = this.library = undefined;
    this.source = '';
    this.list.reset();
  }
}

/** How many recent covers to show. */
const COVERS = 3;

/** A shortcut by the recent covers. `tap` tells the card what to open. */
export const restTile = (tap: Attributes, icon: string, name: string) =>
  html`<button class="btn tile rest-tile" ${attributes(tap)}>${haIcon(icon)}<span>${name}</span></button>`;

/**
 * The player, for media player `id` with nothing playing. `name`: where it plays. `tiles`: more buttons (restTile).
 * Buttons carry data-pl like the player's (bindPlayer), and the covers data-recent with their place among the items.
 */
export function restHtml(
  hass: LibraryHass | undefined, id: string, { name, recent, tiles }: { name: string; recent: readonly MediaItem[]; tiles: readonly Html[] },
) {
  const p = readPlayer(hass, id);
  const picture = (url: string) => (url ? `background-image:${cssUrl(url)}` : nothing);
  const covers = recent.slice(0, COVERS).map((item, i) => {
    const url = pictureUrl(hass, item.thumbnail);
    return html`<button class="rest-cover" data-recent=${i} title=${item.title} aria-label=${say('Play {title}', { title: item.title })}
      style=${picture(url)}>${url ? '' : haIcon('mdi:music')}</button>`;
  });
  return html`<div class="pl rest" data-ent=${id}><div class="pl-in"><div class="pl-top">
      <button class="pl-art${p.art ? ' pic' : ''}" data-pl="lib" aria-label=${say('Music library')} style=${picture(p.art)}>${haIcon('mdi:music')}</button>
      <div class="pl-tt" data-pl="lib" role="button" tabindex="0"><div class="pl-k"><span>${p.status}${name ? ` · ${name}` : ''}</span></div>
        <div class="pl-t">${p.title}</div><div class="pl-s">${p.subtitle || '\u00a0'}</div></div>
      ${p.idle ? '' : html`<button class="btn round go" data-pl="pp" aria-label=${say('Play')}>${ICONS.play}</button>`}</div>
    ${covers.length || tiles.length ? html`<div class="rest-row">
      ${covers.length ? html`<div class="rest-covers">${covers}</div>` : ''}
      ${tiles.length ? html`<div class="rest-actions">${tiles}</div>` : ''}
    </div>` : ''}</div></div>`;
}

/** Goes after playerCss. */
export const restCss = `
  .rest-row,.rest-actions{display:flex;flex-wrap:wrap;gap:${px(8)}}
  .rest-row{align-items:center;max-width:${px(400)}}
  .rest-covers{display:flex;gap:inherit;max-width:100%}
  .rest-actions{flex:1 1 auto;min-width:0}
  .pl .rest-cover{-webkit-appearance:none;appearance:none;width:${px(48)};aspect-ratio:1;margin:0;padding:0;border:0;border-radius:${px(12)};
    background:#ffffff14 center/cover;box-shadow:inset 0 0 0 1px ${EDGE};color:${SOFT};cursor:pointer;transition:scale .12s}
  .rest-cover:active{scale:.95}
  .rest-actions>.rest-tile.btn{flex:1 1 auto;max-width:100%}
  .rest-tile.btn>span{max-width:100%;overflow-wrap:break-word}
  .rest-covers+.rest-actions>.rest-tile.btn{min-height:${px(48)};padding:${px(4)} ${px(6)};font-size:${px(12)}}
`;
