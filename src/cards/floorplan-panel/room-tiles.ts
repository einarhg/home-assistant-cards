// A tile for each room over the plan, in two columns that follow the plan. A room's label on the plan opens into its tile: the tile
// grows out of it, and its name and reading go along. On the way back the tile closes into the label.

import { between, copyWords, EASE } from '../../ui/fly.ts';
import { still } from '../../ui/still.ts';
import { Motion } from '../../ui/motion.ts';
import type { Span } from '../../ui/motion.ts';
import type { HomeMap } from './card.ts';
import { bringInto } from './page.ts';

/** How long a tile is on its way, and how much later than the first one the last one leaves, in milliseconds. */
const OPENING = { way: 320, spread: 40 }, CLOSING = { way: 230, spread: 30 };
/** The label turns into the tile in this time, and back: half of it before the tile leaves, or once it is there again. */
const SWAP = 80;
/** So long does a tile take to get larger among the others, or smaller again, in milliseconds. */
const REARRANGING = 260;

/** Where in a tile the parts are, as selectors. */
export interface TileParts { name: string; value: string; /** What the label doesn't have. */ rest: string }

export class RoomTiles {
  private card: HomeMap;
  private parts: TileParts;

  constructor(card: HomeMap, parts: TileParts) {
    this.card = card;
    this.parts = parts;
  }

  /**
   * Runs `change`, after which the tile of `room` has another place and size among the others. It goes there from where it was, over the
   * others, which fade in where they are now. What scrolled it out of sight scrolls back, and the keyboard goes along.
   */
  rearrange(room: string, change: () => void) {
    const { overlay, shadowRoot } = this.card;
    overlay.arrive();
    const all = () => [...shadowRoot.querySelectorAll<HTMLElement>('#overlay [data-tile]')];
    const its = () => all().find((tile) => tile.dataset.tile === room);
    const from = its()?.getBoundingClientRect(), held = its()?.contains(shadowRoot.activeElement);
    change();
    const tile = its();
    if (held) (tile?.matches('button') ? tile : tile?.querySelector('button'))?.focus({ preventScroll: true });
    if (!tile) return;
    bringInto(tile.closest('.tiles')!, tile);
    bringInto(shadowRoot.getElementById('root')!, tile, shadowRoot.querySelector('.head')!.getBoundingClientRect().bottom);
    if (!from || still(shadowRoot)) return;
    const fade = (el: Element, from = 0) => el.animate([{ opacity: 0 }, { opacity: 0, offset: from }, { opacity: 1 }], REARRANGING);
    all().filter((other) => other !== tile).forEach((other) => fade(other));
    const look = { zIndex: 1 };
    tile.animate([{ ...look, transform: between(from, tile.getBoundingClientRect()) }, { ...look, transform: 'none' }],
      { duration: REARRANGING, easing: EASE });
    for (const part of tile.children) fade(part, 0.4); // it would be squeezed on the way
  }

  private indexOnPlan(id: string) {
    return this.card.floor.rooms.findIndex((room) => room.id === id);
  }

  /** The rooms by twos: what is on the left of the plan on the left, each side from top to bottom. Rooms on no plan come last. */
  arranged<T extends { id: string }>(rooms: readonly T[]): T[] {
    const { floor, model } = this.card;
    const placed = rooms.flatMap((row) => {
      const corners = floor.rooms[this.indexOnPlan(row.id)]?.outline.map((corner) => model.planPercent(...corner));
      if (!corners) return [];
      const middle = (axis: 0 | 1) => (Math.min(...corners.map((p) => p[axis])) + Math.max(...corners.map((p) => p[axis]))) / 2;
      return [{ row, x: middle(0), y: middle(1) }];
    }).sort((a, b) => a.x - b.x);
    const half = Math.ceil(placed.length / 2);
    const [left, right] = [placed.slice(0, half), placed.slice(half)].map((side) => side.sort((a, b) => a.y - b.y).map(({ row }) => row));
    const pairs = left!.flatMap((row, i) => (right![i] ? [row, right![i]!] : [row]));
    return [...pairs, ...rooms.filter((row) => !pairs.includes(row))];
  }

  /** The way in, or `out`. `tiles`: each room's element. */
  move(box: HTMLElement, tiles: Map<string, HTMLElement>, out: boolean) {
    const list = box.querySelector<HTMLElement>('.tiles')!;
    if (list.scrollTop) list.style.overflow = 'auto'; // else it would jump to its top (.moving)
    const view = list.getBoundingClientRect();
    const flights = [...tiles].map(([id, tile]) => this.flight(box, view, id, tile)); // before anything has moved

    const { way, spread } = out ? CLOSING : OPENING;
    const length = SWAP / 2 + spread + way;
    const motion = new Motion(length);
    const swap: Span = out ? [length - SWAP, length] : [0, SWAP];
    const late: Span = out ? [0, SWAP] : [length - way / 2, length];
    const looks = (far: Keyframe, near: Keyframe) => (out ? [near, far] as const : [far, near] as const);
    const show = (el: Element, when: Span) => motion.add(el, looks({ opacity: 0 }, { opacity: 1 }), when);

    flights.forEach(({ tile, far, words, rest }, n) => {
      const nth = (out ? flights.length - 1 - n : n) / Math.max(1, flights.length - 1);
      const start = spread * nth + (out ? 0 : SWAP / 2);
      const go = (el: Element, from: string) => motion.add(el, looks({ transform: from }, { transform: 'none' }), [start, start + way], EASE);
      if (!far) return show(tile, late);
      show(tile, swap);
      go(tile, far);
      for (const el of rest) show(el, late);
      const keep = (el: Element, look: Keyframe) => motion.add(el, [look, look]);
      keep(tile, { zIndex: n }); // a tile and its words lie on the ones before
      for (const { el, copy, from } of words) {
        copy.style.zIndex = `${n}`;
        motion.bring(copy, box);
        keep(el, { visibility: 'hidden' });
        show(copy, swap);
        go(copy, from);
      }
    });
    show(box.querySelector('.over-head')!, late);
    motion.add(this.card.shadowRoot.getElementById('over')!, looks({ opacity: 1 }, { opacity: 0 }), swap);
    return motion;
  }

  /** What of a tile comes from its room's label, and from where: nothing without a label, or when the tile is scrolled out of `view`. */
  private flight(box: HTMLElement, view: DOMRect, id: string, tile: HTMLElement) {
    const { card, parts } = this;
    const label = card.shadowRoot.getElementById(`rc${this.indexOnPlan(id)}`);
    const near = tile.getBoundingClientRect();
    const rest = [...tile.querySelectorAll<HTMLElement>(parts.rest)];
    const words: { el: HTMLElement; copy: HTMLElement; from: string }[] = [];
    if (!label?.offsetWidth || near.top > view.bottom || near.bottom < view.top) return { tile, words, rest };
    const isSeen = (el: HTMLElement) => {
      const { top, bottom } = el.getBoundingClientRect();
      return top >= view.top && bottom <= view.bottom;
    };
    for (const [there, here] of [['.n', parts.name], ['.v', parts.value]] as const) {
      const [other, el] = [label.querySelector(there)!, tile.querySelector<HTMLElement>(here)!];
      const flying = isSeen(el) && copyWords(box, el, other);
      if (flying) words.push({ el, copy: flying.copy, from: flying.far });
      else rest.push(el);
    }
    return { tile, words, rest, far: between(label.getBoundingClientRect(), near) };
  }
}
