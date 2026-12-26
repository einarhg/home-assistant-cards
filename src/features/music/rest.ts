// A player at rest: what it played last, with a button to go on, and what was played lately, one tap each.

import { pictureUrl } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { cssUrl } from '../../core/text.ts';
import { readPlayer } from '../../devices/player/player.ts';
import type { LibraryHass, MediaItem, PlayerModule } from '../../devices/player/types.ts';
import { attributes, html, nothing } from '../../ui/html.ts';
import type { Attributes, Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { SKY, SKY_INK, u } from '../../ui/styles.ts';
import { ICONS } from './icons.ts';

/** What was played or added last, asked for once and again after `forget()`. */
export class RecentMusic {
  items: MediaItem[] = [];
  private changed: () => void;
  private player: string | undefined;
  private connection: unknown;
  private asked = false;
  private revision = 0;
  private retryAt = 0;

  constructor(changed: () => void) {
    this.changed = changed;
  }

  /** Goes with every update. */
  connect(hass: LibraryHass | undefined, library: Pick<PlayerModule, 'recent'> | undefined, player: string) {
    const connection = hass && 'connection' in hass ? hass.connection : hass?.callWS;
    if (connection !== this.connection || this.player !== player) {
      this.reset();
      this.connection = connection;
      this.player = player;
    }
    if (!library || !hass?.callWS || this.asked || Date.now() < this.retryAt) return;
    const revision = ++this.revision;
    this.asked = true;
    library.recent(hass, player).then((items) => {
      if (revision !== this.revision) return;
      this.items = items;
      this.changed();
    }, () => {
      if (revision !== this.revision) return;
      this.asked = false;
      this.retryAt = Date.now() + 30000;
    });
  }

  /** Something was played: the next update asks again. What it has stays until then. */
  forget() {
    this.revision++;
    this.retryAt = 0;
    this.asked = false;
  }

  reset() {
    this.forget();
    this.items = [];
  }
}

/** How many covers fit beside the two other tiles. */
const COVERS = 3;

/** One of the square buttons beside the covers. `tap`: how the card knows a tap on it. */
export const restTile = (tap: Attributes, icon: string, name: string) =>
  html`<button class="rest-tile" ${attributes(tap)}>${haIcon(icon)}<span>${name}</span></button>`;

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
      ${p.idle ? '' : html`<button class="rest-go" data-pl="pp" aria-label=${say('Play')}>${ICONS.play}</button>`}</div>
    ${covers.length || tiles.length ? html`<div class="rest-row">${covers}${tiles}</div>` : ''}</div></div>`;
}

/** Goes after playerCss. */
export const restCss = `
  .pl.rest .pl-in{gap:12px}
  .pl .rest-go{flex:none;width:${u(6.6)};height:${u(6.6)};border-radius:50%;display:grid;place-items:center;background:${SKY};color:${SKY_INK}}
  .rest-go .mi{width:44%;height:44%}
  .rest-row{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px;max-width:400px}
  .pl .rest-cover,.pl .rest-tile{aspect-ratio:1;border-radius:14px}
  .pl .rest-cover{background:rgba(255,255,255,.08) center/cover;box-shadow:inset 0 0 0 1px #ffffff1f;color:rgba(255,255,255,.45)}
  .pl .rest-tile{display:grid;place-content:center;justify-items:center;gap:5px;background:rgba(255,255,255,.09);font-size:11.5px;font-weight:600;
    line-height:1.12;--mdc-icon-size:22px}
  .rest-tile span{max-width:52px}
`;
