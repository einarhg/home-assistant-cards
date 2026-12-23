// A tile for each room over the plan, in two columns that follow the plan. What the plan says about a room flies from there
// into its tile and back: its name, its reading, and in Lights its lamps.

import type { Point } from '../../home/plan.ts';
import { EASE, between, fly, still } from '../../ui/fly.ts';
import type { Box } from '../../ui/fly.ts';
import type { HomeMap } from './card.ts';

const FLIGHT = 440;
/** Between one tile's start and the next one's. */
const STEP = 16;

/** Where in a tile the parts are that fly, as selectors. */
export interface TileParts { name: string; value: string; lamps?: string; rest: string }

export class RoomTiles {
  private card: HomeMap;
  private parts: TileParts;
  private landed: ReturnType<typeof setTimeout> | undefined;

  constructor(card: HomeMap, parts: TileParts) {
    this.card = card;
    this.parts = parts;
  }

  private roomOnPlan(id: string | undefined) {
    const { rooms } = this.card.floor;
    const index = rooms.findIndex((room) => room.id === id);
    return index < 0 ? undefined : { room: rooms[index]!, index };
  }

  /** The rooms by twos: what is on the left of the plan on the left, each side from top to bottom. Rooms on no plan come last. */
  arranged<T extends { id: string }>(rooms: readonly T[]): T[] {
    const { model } = this.card;
    const placed = rooms.flatMap((row) => {
      const corners = this.roomOnPlan(row.id)?.room.outline.map((corner) => model.planPercent(...corner));
      if (!corners) return [];
      const middle = (axis: 0 | 1) => (Math.min(...corners.map((p) => p[axis])) + Math.max(...corners.map((p) => p[axis]))) / 2;
      return [{ row, x: middle(0), y: middle(1) }];
    }).sort((a, b) => a.x - b.x);
    const half = Math.ceil(placed.length / 2);
    const [left, right] = [placed.slice(0, half), placed.slice(half)].map((side) => side.sort((a, b) => a.y - b.y).map(({ row }) => row));
    const pairs = left!.flatMap((row, i) => (right![i] ? [row, right![i]!] : [row]));
    return [...pairs, ...rooms.filter((row) => !pairs.includes(row))];
  }

  /** `tiles`: each room's element. How long it takes, in milliseconds. */
  fly(box: HTMLElement, tiles: Map<string, HTMLElement>, out: boolean) {
    const { card, card: { overlay: { sky }, shadowRoot: root }, parts } = this;
    const plan = root.getElementById('plan')?.getBoundingClientRect();
    clearTimeout(this.landed);
    sky.replaceChildren();
    // Closed while it still opened: from where everything was going.
    for (const el of box.querySelectorAll('*')) el.getAnimations().forEach((animation) => animation.cancel());
    if (!plan || still()) return 0;
    const at = (point: Point) => {
      const [left, top] = card.model.planPercent(...point);
      return [plan.x + (plan.width * left) / 100, plan.y + (plan.height * top) / 100] as const;
    };
    box.classList.add('flying');
    [...tiles].forEach(([id, tile], place) => {
      const delay = STEP * (out ? tiles.size - 1 - place : place);
      const timing = { out, delay, duration: FLIGHT };
      const onPlan = this.roomOnPlan(id);
      const ways = (far: Keyframe, near: Keyframe) => (out ? [near, far] : [far, near]);
      const rest = tile.querySelector<HTMLElement>(parts.rest);
      rest?.animate(ways({ opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1 }), { duration: 200, delay: out ? 0 : delay + 240, easing: EASE, fill: 'both' });
      if (!onPlan) return void tile.animate(ways({ opacity: 0 }, { opacity: 1 }), { duration: FLIGHT / 2, delay, fill: 'both' });
      const chip = root.getElementById(`rc${onPlan.index}`);
      for (const [from, to] of [['.n', parts.name], ['.v', parts.value]] as const) {
        const [there, here] = [chip?.querySelector(from)?.getBoundingClientRect(), tile.querySelector<HTMLElement>(to)];
        if (there && here) fly(sky, here, there, timing);
      }
      for (const lamp of parts.lamps ? tile.querySelectorAll<HTMLElement>(parts.lamps) : []) {
        const n = Number(lamp.dataset.n);
        const button = root.getElementById(`fx${onPlan.index}-${n}`)?.getBoundingClientRect();
        const { x, y } = onPlan.room.lamps[n]!;
        const [left, top] = at([x, y]);
        // A phone's plan has the light of a lamp, and no button.
        fly(sky, lamp, button?.width ? button : { x: left - 5, y: top - 5, width: 10, height: 10 }, { ...timing, fade: !button?.width });
      }
      const corners = onPlan.room.outline.map(at);
      const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)];
      const shape: Box = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
      const far = { transform: between(shape, tile.getBoundingClientRect()), transformOrigin: '0 0', opacity: 0 };
      tile.animate(ways(far, { transform: 'none', transformOrigin: '0 0', opacity: 1 }), { duration: FLIGHT, delay, easing: EASE, fill: 'both' });
    });
    const whole = FLIGHT + STEP * tiles.size + 40;
    if (!out) this.landed = setTimeout(() => this.land(box), whole);
    return whole;
  }

  /** The copies make way for the real ones. */
  private land(box: HTMLElement) {
    box.classList.remove('flying');
    this.card.overlay.sky.replaceChildren();
    for (const el of box.querySelectorAll('*')) el.getAnimations().forEach((animation) => animation.cancel());
  }
}
