// The light of the whole sky in the rooms. Not the rays of the sun (sunlight.ts), but the soft light that comes in at every window, whichever way
// it faces. A spot is as light as the piece of sky that it sees: a lot by the window, little to the side of it and further in, some through an open
// doorway, and less below the roof of a balcony. What the walls and the ceiling throw back gets around corners, into every room.

import { EXPOSED, inPieces, litBy } from './faces.ts';
import type { Lit } from './faces.ts';
import { cross, veiled } from './light-grid.ts';
import type { LightGrid, Segment } from './light-grid.ts';
import { spread } from './lightmap.ts';
import { HEAD, STOREY } from './sunlight.ts';
import { shortestWays } from './ways.ts';
import type { Point } from '../../home/plan.ts';

/** Its colour on the floor, and how much of it any floor throws back, whatever its own colour. */
export const DAYLIGHT = { rgb: [255, 243, 222], shine: 0.45 };
/** What walls and ceilings throw back: this share of the light, half of it so many metres in. */
const THROWN = { share: 0.3, half: 8 };
/** So many ways to look out of a window. */
const WAYS = 60;

/** This much of it a room still has with all of its curtains closed, from what comes in at the door. */
const VEILED = 0.25;

/**
 * A piece of a window: the room behind it, places along it with the cell just inside each, the way out, and what each cell gets
 * of the sky through it.
 */
interface Pane { room: number; spots: { at: Point; cell: number }[]; out: { nx: number; ny: number }; sky: Lit }

/**
 * What stands outside a window, from its left to its right: how far off the edge of a roof above it is, and the next wall of the home. The sky ends at
 * the one and begins above the other. A railing is as light as the sky behind it.
 */
function outlook(g: LightGrid, [x, y]: Point, { nx, ny }: Pane['out']) {
  const reach = Math.hypot(g.w, g.h) * g.cell, roofs = g.openings.filter(({ roofed }) => roofed).map(({ s }) => s);
  return Array.from({ length: WAYS + 1 }, (_, n) => {
    const aside = (2 * n) / WAYS - 1, ahead = Math.sqrt(1 - aside ** 2);
    const [dx, dy] = [nx * ahead - ny * aside, ny * ahead + nx * aside];
    const next = (list: readonly Segment[], none: number) => {
      const found = list.map((s) => cross(x + dx, y + dy, x + dx * reach, y + dy * reach, s)).filter((at) => at >= 0);
      return found.length ? Math.min(...found) * reach : none;
    };
    // Without a roof the house itself is the edge, right above the window
    return { roof: next(roofs, 0), wall: next(g.walls, Infinity) };
  });
}

/** What each cell gets of the sky between two ends of a piece of window. */
function skyThrough(g: LightGrid, a: Point, b: Point, out: Pane['out']) {
  const outside = outlook(g, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], out), [head, storey] = [HEAD * g.unitsPerMetre, STOREY * g.unitsPerMetre];
  return litBy(g, { a, b, ...out, top: HEAD }, 1, (away, aside) => {
    const { roof, wall } = outside[Math.round((aside + 1) * 0.5 * WAYS)]!;
    return [storey / (away + wall), Math.min(head / away, storey / (away + roof))];
  });
}

const panes = new WeakMap<LightGrid, Pane[]>();

/** All windows of a plan in pieces, worked out once: a curtain that moves only covers some of them. */
function panesOf(g: LightGrid) {
  const known = panes.get(g);
  if (known) return known;
  const all = g.openings.filter(({ outdoor }) => !outdoor).flatMap(({ s, nx, ny }) => inPieces(s, g.unitsPerMetre).flatMap(({ a, b }): Pane[] => {
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / g.cell));
    const spots = Array.from({ length: steps }, (_, step) => (step + 0.5) / steps).flatMap((share) => {
      const at: Point = [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
      // Just inside the window
      const i = Math.floor((at[0] - nx * g.cell - g.x) / g.cell), j = Math.floor((at[1] - ny * g.cell - g.y) / g.cell), cell = j * g.w + i;
      return i >= 0 && j >= 0 && i < g.w && j < g.h && g.room[cell]! >= 0 ? [{ at, cell }] : [];
    });
    const first = spots[0];
    return first ? [{ room: g.room[first.cell]!, spots, out: { nx, ny }, sky: skyThrough(g, a, b, { nx, ny }) }] : [];
  }));
  panes.set(g, all);
  return all;
}

/**
 * How bright it makes each cell, 0 to 1, as the plan is: neither the hour nor the weather changes that. An outdoor room has none, as it
 * shows the sky itself, and like the sun it doesn't get into a windowless one. `cloths`: curtains and blinds, as far as they are closed.
 */
export function daylight(g: LightGrid, cloths: Segment[] = []) {
  const from = new Map<number, number>(), seen = new Float32Array(g.w * g.h);
  /** How much window each room has, and how much of it no curtain covers. */
  const windows = Array.from(g.outdoor, () => ({ all: 0, open: 0 }));
  for (const { room, spots, out, sky } of panesOf(g)) {
    const open = spots.filter(({ at }) => !veiled(cloths, at, out, g.unitsPerMetre));
    windows[room]!.all += spots.length;
    windows[room]!.open += open.length;
    for (const { cell } of open) from.set(cell, 0);
    if (open.length) for (const [cell, much] of sky) seen[cell]! += (much * open.length) / spots.length;
  }
  const outdoors = (cell: number) => g.outdoor[g.room[cell]!] === 1;
  // Outside it is as light as at the window, so that no dark edge comes in when the light is softened
  const light = Float32Array.from(g.room, (_, cell) => (outdoors(cell) ? 1 : 0));
  for (const [cell, [length, through]] of shortestWays(g, from, Infinity)) {
    if (outdoors(cell)) continue;
    const { all, open } = windows[g.room[cell]!]!, uncovered = all ? VEILED + (1 - VEILED) * (open / all) : 1;
    const thrown = (uncovered * through * THROWN.share) / (1 + (length / g.unitsPerMetre / THROWN.half) ** 2);
    light[cell] = 1 - (1 - thrown) * Math.exp(-EXPOSED * seen[cell]!);
  }
  return spread(g, light, 4).map((v, cell) => (g.room[cell]! < 0 || outdoors(cell) || g.dark[g.room[cell]!] ? 0 : v));
}
