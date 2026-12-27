// What walls and ceilings throw back and forth: light without a direction. It fills a room, and gets around corners and through doorways into the
// next ones, a little weaker with every metre.

import type { LightGrid } from './light-grid.ts';
import { shortestWays } from './ways.ts';

/** Half of it is left so many metres further on. */
const HALF = 8;

/** The share of it that gets from some cells to each other one. An outdoor room has none, as it is as light as the sky. */
export function carried(g: LightGrid, from: ReadonlyMap<number, number>) {
  const { length, through } = shortestWays(g, from, Infinity), half = HALF * g.unitsPerMetre;
  return Float32Array.from(through, (light, cell) => (light && !g.outdoor[g.room[cell]!] ? light / (1 + (length[cell]! / half) ** 2) : 0));
}

const areas = new WeakMap<LightGrid, number[]>();

/** How large a room is in m². */
export function areaOf(g: LightGrid, room: number) {
  const known = areas.get(g) ?? Array.from(g.outdoor, () => 0);
  if (!areas.has(g)) g.room.forEach((one) => { if (one >= 0) known[one]! += (g.cell / g.unitsPerMetre) ** 2; });
  areas.set(g, known);
  return known[room]!;
}

const rooms = new WeakMap<LightGrid, Map<number, Float32Array>>();

/** The share of what is thrown about in a room that each cell of the home gets, worked out once for each room. */
export function fillOf(g: LightGrid, room: number) {
  const known = rooms.get(g) ?? new Map<number, Float32Array>();
  rooms.set(g, known);
  const share = known.get(room) ?? carried(g, new Map([...g.room.keys()].filter((cell) => g.room[cell] === room).map((cell) => [cell, 0])));
  known.set(room, share);
  return share;
}
