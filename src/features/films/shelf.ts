// What there is to watch: a row of posters while no film is on. The second tap on one starts it on the TV.

import { KeptList } from '../../core/kept-list.ts';
import type { Memory } from '../../core/kept-list.ts';
import { say } from '../../core/say.ts';
import { MINUTE } from '../../core/time.ts';
import type { Call } from '../../devices/facts.ts';
import { filmModule } from '../../devices/player/film.ts';
import type { FilmSetup, LibraryHass, ShelfItem } from '../../devices/player/types.ts';
import { armedAttributes } from '../../ui/confirm-tap.ts';
import type { ConfirmTap } from '../../ui/confirm-tap.ts';
import { attributes, html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { EDGE, px, SOFT, TEXT, TYPE } from '../../ui/styles.ts';

/** The menu is made anew each time it opens. This keeps the last answer for it, as long as the page is there. */
const memory: Memory<ShelfItem> = { from: [], items: [], at: -Infinity };
/** How many empty places wait for the posters, so that nothing moves when they come. */
const PLACES = 6;

/** What the module of the home's film app has on its shelf. */
export class FilmShelf {
  private list: KeptList<ShelfItem>;

  constructor(changed: () => void) {
    this.list = new KeptList(changed, { keep: 30 * MINUTE, memory });
  }

  get items() { return this.list.items; }
  get waiting() { return this.list.waiting; }

  /** Goes with every drawing of the menu. */
  connect(hass: (LibraryHass & { connection?: unknown }) | undefined, setup: FilmSetup) {
    const module = filmModule(setup);
    const { shelf } = module, from = [hass?.connection ?? hass?.callWS, module.id, setup.player, setup.tv];
    this.list.connect(from, shelf && hass?.callWS && (async () => shelf(hass, setup)));
  }

  reset() { this.list.reset(); }
}

/** What starts something from the shelf now, or nothing. */
export function startCall(hass: LibraryHass | undefined, setup: FilmSetup, item: ShelfItem): Call | undefined {
  try { return filmModule(setup).play?.(hass, setup, item); } catch { return undefined; } // the home's own module: Home settings says why
}

/** Which poster a tap is on, for `ConfirmTap`. */
export const posterKey = (i: number) => `watch-${i}`;

/** The posters, or nothing for a home whose film app has no shelf. */
export function shelfHtml(hass: LibraryHass | undefined, setup: FilmSetup, { items, waiting }: Pick<FilmShelf, 'items' | 'waiting'>, confirm: ConfirmTap) {
  if (!items.length && !waiting) return '';
  const starts = items.some((item) => startCall(hass, setup, item));
  const poster = (item: ShelfItem, i: number) => {
    const { title, thumbnail, begun } = item, says = say(begun ? 'Go on with {title}' : 'Play {title}', { title });
    confirm.settle(posterKey(i), item.media_content_id);
    const armed = confirm.isArmed(posterKey(i), item.media_content_id);
    const inside = html`<span class="name">${title}</span>${thumbnail ? html`<img loading="lazy" referrerpolicy="no-referrer" src=${thumbnail} alt="">` : ''}
      ${begun ? haIcon('mdi:play-circle-outline') : ''}${armed ? html`<b>${say('Tap again')}</b>` : ''}`;
    if (!starts) return html`<div class="poster" role="img" aria-label=${title} title=${title}>${inside}</div>`;
    return html`<button class="poster" data-a="watch" data-i=${i} title=${title}
      ${attributes({ 'aria-label': says, ...(armed && armedAttributes(true, says)) })}>${inside}</button>`;
  };
  return html`<section class="shelf"><h3>${say('New to watch')}</h3>
    <div class="posters">${items.length ? items.map(poster) : Array.from({ length: PLACES }, () => html`<i class="poster"></i>`)}</div>
    ${items.length && !starts ? html`<p>${say('Turn the TV on to start one from here')}</p>` : ''}</section>`;
}

export const shelfCss = `
  .shelf{margin-top:${px(16)}}
  .shelf h3{margin:0 0 ${px(8)};font-size:${TYPE.words};font-weight:600}
  .shelf p{margin:${px(8)} 0 0;font-size:${TYPE.small};color:${SOFT}}
  .posters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${px(8)}}
  @container (min-width:560px){.posters{grid-template-columns:repeat(6,minmax(0,1fr))}}
  .poster{position:relative;display:block;width:100%;min-width:0;aspect-ratio:2/3;overflow:hidden;border-radius:${px(12)};background:#ffffff14;
    box-shadow:inset 0 0 0 1px ${EDGE};color:${TEXT}}
  button.poster{transition:scale .12s}
  button.poster:active{scale:.97}
  .poster .name{position:absolute;inset:0;padding:${px(8)};overflow:hidden;font-size:${TYPE.small};line-height:1.3;overflow-wrap:anywhere;
    text-align:left}
  .poster img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .poster ha-icon{position:absolute;right:${px(6)};bottom:${px(6)};display:grid;border-radius:50%;background:#08101ecc;--mdc-icon-size:${px(22)}}
  .poster b{position:absolute;inset:0;display:grid;place-items:center;padding:${px(6)};background:#08101ed9;font-size:${TYPE.words};font-weight:600;
    text-align:center}
`;
