// What there is to watch while no film is on: what somebody is in the middle of, and below it what is new. The second tap on one starts it on the TV.

import { KeptList } from '../../core/kept-list.ts';
import type { Memory } from '../../core/kept-list.ts';
import { say } from '../../core/say.ts';
import { signedUrl } from '../../core/signed.ts';
import { MINUTE } from '../../core/time.ts';
import type { Call } from '../../devices/facts.ts';
import { episodeText, filmModule } from '../../devices/player/film.ts';
import type { FilmSetup, LibraryHass, ShelfItem } from '../../devices/player/types.ts';
import { armedAttributes } from '../../ui/confirm-tap.ts';
import type { ConfirmTap } from '../../ui/confirm-tap.ts';
import { attributes, html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { EDGE, px, SOFT, TEXT, TYPE } from '../../ui/styles.ts';

/** The menu is made anew each time it opens. This keeps the last answer for it, as long as the page is there. */
const memory: Memory<ShelfItem> = { from: [], items: [], at: -Infinity };
/** How many empty places wait for the posters, so that little moves when they come. */
const PLACES = 6;
/** How long a list is good for, and the addresses of its pictures: longer, because an old list shows until the new one is there. */
const KEEP = 30 * MINUTE, SIGNED = 2 * 60 * 60;

type ShelfHass = LibraryHass & { connection?: unknown };
/** With a picture that the page can load. One in Home Assistant needs a signed address. Without it the title shows. */
async function shown(hass: ShelfHass, item: ShelfItem): Promise<ShelfItem> {
  const { thumbnail } = item, { callWS } = hass;
  if (!thumbnail || !/^\/(?!\/)/.test(thumbnail) || !callWS) return item;
  return { ...item, thumbnail: await signedUrl({ ...hass, callWS }, thumbnail, SIGNED).catch(() => null) };
}

/** What the module of the home's film app has on its shelf. */
export class FilmShelf {
  private list: KeptList<ShelfItem>;

  constructor(changed: () => void) {
    this.list = new KeptList(changed, { keep: KEEP, memory });
  }

  get items() { return this.list.items; }
  get waiting() { return this.list.waiting; }

  /** Goes with every drawing of the menu. */
  connect(hass: ShelfHass | undefined, setup: FilmSetup) {
    const module = filmModule(setup);
    const { shelf } = module, from = [hass?.connection ?? hass?.callWS, module.id, setup.player, setup.tv];
    this.list.connect(from, shelf && hass?.callWS && (async () => Promise.all((await shelf(hass, setup)).map((item) => shown(hass, item)))));
  }

  reset() { this.list.reset(); }
}

/** What starts something from the shelf now, or nothing. */
export function startCall(hass: LibraryHass | undefined, setup: FilmSetup, item: ShelfItem): Call | undefined {
  try { return filmModule(setup).play?.(hass, setup, item); } catch { return undefined; } // the home's own module: Home settings says why
}

/** Which poster a tap is on, for `ConfirmTap`. */
export const posterKey = (i: number) => `watch-${i}`;

/** Its series and which episode it is, or its title. */
const captionHtml = (item: ShelfItem) => html`<span class="name">${item.series ?? item.title}</span>${
  item.series ? html`<span class="which">${episodeText(item)}</span>` : ''}`;

/** The posters, or nothing for a home whose film app has no shelf. */
export function shelfHtml(hass: LibraryHass | undefined, setup: FilmSetup, { items, waiting }: Pick<FilmShelf, 'items' | 'waiting'>, confirm: ConfirmTap) {
  if (!items.length && !waiting) return '';
  const starts = items.some((item) => startCall(hass, setup, item));
  const poster = (item: ShelfItem, i: number) => {
    const { title, thumbnail, begun } = item, says = say(begun ? 'Go on with {title}' : 'Play {title}', { title });
    confirm.settle(posterKey(i), item.media_content_id);
    const armed = confirm.isArmed(posterKey(i), item.media_content_id);
    // A still says little about what it is from, so what was begun has its name below. A poster has it on it, and behind it for when it doesn't load.
    const inside = html`<span class="pic">${begun ? haIcon('mdi:play-circle-outline') : html`<span class="name">${title}</span>`}${
      thumbnail ? html`<img loading="lazy" referrerpolicy="no-referrer" src=${thumbnail} alt="">` : ''}${
      armed ? html`<b>${say('Tap again')}</b>` : ''}</span>${begun ? captionHtml(item) : ''}`;
    if (!starts) return html`<div class="poster" role="img" aria-label=${title} title=${title}>${inside}</div>`;
    return html`<button class="poster" data-a="watch" data-i=${i} title=${title}
      ${attributes({ 'aria-label': says, ...(armed && armedAttributes(true, says)) })}>${inside}</button>`;
  };
  const all = items.map((item, i) => ({ begun: !!item.begun, tile: poster(item, i) }));
  const [begun, fresh] = [true, false].map((which) => all.filter((one) => one.begun === which).map(({ tile }) => tile));
  const places = Array.from({ length: PLACES }, () => html`<i class="poster"><span class="pic"></span></i>`);
  return html`<section class="shelf">
    ${begun!.length ? html`<h3>${say('Continue watching')}</h3><div class="posters begun">${begun}</div>` : ''}
    ${fresh!.length || !items.length ? html`<h3>${say('New to watch')}</h3><div class="posters">${items.length ? fresh : places}</div>` : ''}
    ${items.length && !starts ? html`<p>${say('Turn the TV on to start one from here')}</p>` : ''}</section>`;
}

export const shelfCss = `
  .shelf{margin-top:${px(16)}}
  .shelf h3{margin:0 0 ${px(8)};font-size:${TYPE.words};font-weight:600}
  .shelf p{margin:${px(8)} 0 0;font-size:${TYPE.small};color:${SOFT}}
  .posters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${px(8)}}
  .posters+h3{margin-top:${px(16)}}
  @container (min-width:560px){.posters{grid-template-columns:repeat(6,minmax(0,1fr))}}
  .poster{display:flex;flex-direction:column;justify-content:flex-start;align-items:stretch;width:100%;min-width:0;
    color:${TEXT};font-size:${TYPE.small};line-height:1.3;text-align:left}
  button.poster{transition:scale .12s}
  button.poster:active{scale:.97}
  .pic{position:relative;min-height:0;aspect-ratio:2/3;overflow:hidden;border-radius:${px(12)};background:#ffffff14;box-shadow:inset 0 0 0 1px ${EDGE}}
  .pic .name{position:absolute;inset:0;padding:${px(8)};overflow:hidden;overflow-wrap:anywhere}
  .pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .pic b{position:absolute;inset:0;display:grid;place-items:center;padding:${px(6)};background:#08101ed9;font-size:${TYPE.words};font-weight:600;
    text-align:center}
  .begun .pic{display:grid;place-items:center;aspect-ratio:16/9;margin-bottom:${px(4)};color:${SOFT};--mdc-icon-size:${px(24)}}
  .begun img{object-position:50% 25%}
  .begun .poster>span:not(.pic){display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
  .which{color:${SOFT}}
`;
