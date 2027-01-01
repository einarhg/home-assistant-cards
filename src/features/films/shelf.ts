// What there is to watch while no film is on: what somebody is in the middle of, and below it what is new. A tap on one starts it on the TV.

import { viewerId } from '../../core/ha.ts';
import { KeptList } from '../../core/kept-list.ts';
import type { Memory } from '../../core/kept-list.ts';
import { say } from '../../core/say.ts';
import { HOUR, MINUTE } from '../../core/time.ts';
import { episodeText, filmModule } from '../../devices/player/film.ts';
import type { FilmSetup, LibraryHass, ShelfItem } from '../../devices/player/types.ts';
import { html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { EDGE, px, SOFT, TEXT, TYPE } from '../../ui/styles.ts';
import { posters } from './posters.ts';
import { canStart } from './starter.ts';

/** The menu is made anew each time it opens. This keeps the last answer for it, as long as the page is there. `posters` has the one from before. */
const memory: Memory<ShelfItem> = { from: [], items: [], at: -Infinity };
/** How many empty places wait for the posters, so that little moves when they come. */
const PLACES = 6;
interface ShelfRead {
  read: unknown;
  result: Promise<ShelfItem[]>;
  consumers: Set<FilmShelf>;
}
interface ShelfSession {
  viewer: string | undefined;
  admin: boolean;
  connection: unknown;
  pending: Map<string, ShelfRead>;
}
let owner: ShelfSession | undefined;
/** How long a list is good for in the menu, and how long before it is open. An old one shows until the new one is there. */
const KEEP = 5 * MINUTE, READY = HOUR;
/** A finger that is on its way when the posters change would start another film. */
const SETTLES = 600;

type ShelfHass = LibraryHass & { connection?: unknown; user?: { id?: string; is_admin?: boolean } };

/** What the module of the home's film app has on its shelf. */
export class FilmShelf {
  /** The posters are other ones than a moment ago. */
  settles = false;
  private list: KeptList<ShelfItem>;
  private shown = '';
  private key = '';
  private release: (() => void) | undefined;
  private source: { session: ShelfSession; key: string; read: unknown } | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(changed: () => void, keep = KEEP) {
    this.list = new KeptList(() => {
      const ids = this.list.items.map(({ media_content_id: id }) => id).join();
      if (this.shown && ids !== this.shown) {
        this.settles = true;
        clearTimeout(this.timer);
        this.timer = setTimeout(() => { this.settles = false; }, SETTLES);
      }
      this.shown = ids;
      changed();
    }, { keep, memory });
  }

  /** With the pictures that are ready. */
  get items() { return this.list.items.map((item) => ({ ...item, thumbnail: posters.of(item, this.key) ?? null })); }
  get waiting() { return this.list.waiting; }

  /** Goes with every drawing of the menu. */
  connect(hass: ShelfHass | undefined, setup: FilmSetup) {
    const module = filmModule(setup), viewer = viewerId(hass), connection = hass?.connection ?? hass?.callWS;
    const admin = hass?.user?.is_admin === true;
    if (!owner || owner.viewer !== viewer || owner.connection !== connection || owner.admin !== admin) {
      owner = { viewer, connection, admin, pending: new Map() };
      posters.clear();
      Object.assign(memory, { from: [], items: [], at: -Infinity });
    }
    const scope = owner, ids = [module.id, setup.player, setup.tv, setup.tvs, setup.others, setup.script, admin];
    const of = this.key = viewer ? JSON.stringify([viewer, ...ids]) : '';
    const key = JSON.stringify(ids);
    const { shelf } = module, from = [scope, shelf, key];
    if (this.source?.session !== scope || this.source.key !== key || this.source.read !== shelf) {
      this.release?.();
      this.source = { session: scope, key, read: shelf };
    }
    const { callWS } = hass ?? {};
    if (!shelf || !hass || !callWS) return this.list.connect(from, undefined);
    const kept = memory.from.length ? undefined : posters.recall(of);
    if (kept) Object.assign(memory, { from, items: kept.items, at: kept.at });
    const load = async (consumers: Set<FilmShelf>) => {
      const items = await shelf(hass, setup);
      if (owner !== scope || !consumers.size) throw new Error('Shelf changed');
      void posters.take({ ...hass, callWS }, of, items);
      return items;
    };
    this.list.connect(from, () => {
      let pending = scope.pending.get(key);
      if (!pending || pending.read !== shelf) {
        pending?.consumers.clear();
        const consumers = new Set<FilmShelf>();
        const result = load(consumers).finally(() => {
          if (scope.pending.get(key)?.consumers === consumers) scope.pending.delete(key);
          consumers.clear();
        });
        pending = { read: shelf, result, consumers };
        scope.pending.set(key, pending);
      }
      const { consumers, result } = pending;
      consumers.add(this);
      this.release = () => {
        consumers.delete(this);
        if (!consumers.size && scope.pending.get(key)?.consumers === consumers) scope.pending.delete(key);
      };
      return result;
    });
    this.shown ||= this.list.items.map(({ media_content_id: id }) => id).join();
  }

  reset() {
    this.release?.();
    this.release = this.source = undefined;
    clearTimeout(this.timer);
    this.shown = this.key = '';
    this.settles = false;
    this.list.reset();
  }
}

const early = new FilmShelf(() => {}, READY);
/**
 * Has the posters ready before anybody opens the menu. It goes with the clock of a card that has the menu behind a button, and asks when what
 * the browser has is old. Not on a page that nobody sees, nor for who wants to save data.
 */
export function readyShelf(hass: ShelfHass | undefined, setup: FilmSetup) {
  const { connection } = navigator as { connection?: { saveData?: boolean } };
  if (!document.hidden && !connection?.saveData) early.connect(hass, setup);
}

/** Its series and which episode it is, or its title. */
const captionHtml = (item: ShelfItem) => html`<span class="name">${item.series ?? item.title}</span>${
  item.series ? html`<span class="which">${episodeText(item)}</span>` : ''}`;

/** The posters, or nothing for a home whose film app has no shelf. `starting`: the ID of the one that was tapped, until the TV shows it. */
export function shelfHtml(hass: LibraryHass | undefined, setup: FilmSetup, { items, waiting }: Pick<FilmShelf, 'items' | 'waiting'>, starting?: string) {
  if (!items.length && !waiting) return '';
  const starts = items.some((item) => canStart(hass, setup, item));
  const poster = (item: ShelfItem, i: number) => {
    const { title, thumbnail, begun } = item, says = say(begun ? 'Go on with {title}' : 'Play {title}', { title });
    const begins = item.media_content_id === starting;
    // A still says little about what it is from, so what was begun has its name below. A poster has it on it, and behind it for when it doesn't load.
    const inside = html`<span class="pic">${begun ? haIcon('mdi:play-circle-outline') : html`<span class="name">${title}</span>`}${
      thumbnail ? html`<img loading="lazy" referrerpolicy="no-referrer" src=${thumbnail} alt="">` : ''}${
      begins ? html`<b>${say('Starting… [film]')}</b>` : ''}</span>${begun ? captionHtml(item) : ''}`;
    if (!starts) return html`<div class="poster" role="img" aria-label=${title} title=${title}>${inside}</div>`;
    return html`<button class="poster" data-a="watch" data-i=${i} title=${title}
      aria-label=${says} aria-busy=${begins}>${inside}</button>`;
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
