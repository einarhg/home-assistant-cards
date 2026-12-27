// The light of the whole sky in the rooms. Not the rays of the sun (sunlight.ts), but the soft light that comes in at every window, whichever way
// it faces. A spot is as light as the piece of sky that it sees: a lot by the window, little to the side of it and further in, some through an open
// doorway, and less below the roof of a balcony. What the walls and the ceiling throw back gets around corners, into every room.

import { centre, cross, hitBefore, veiled } from './light-grid.ts';
import type { LightGrid, Segment } from './light-grid.ts';
import { spread } from './lightmap.ts';
import { HEAD, STOREY } from './sunlight.ts';
import { shortestWays } from './ways.ts';
import type { Point } from '../../home/plan.ts';

/** Its colour on the floor, and how much of it any floor throws back, whatever its own colour. */
export const DAYLIGHT = { rgb: [255, 243, 222], shine: 0.45 };
/** What walls and ceilings throw back: this share of the light, half of it so many metres in. */
const THROWN = { share: 0.3, half: 8 };
/** How soon a spot looks bright: with a third of the light that there is at a window, it is about two thirds as bright. */
const EXPOSED = 3;
/** A window is looked at in pieces of so many metres. One that gives less than this can't be seen. */
const PIECE = 0.8, FAINT = 0.002;
/** So many ways to look out of it. */
const WAYS = 60;

/** This much of it a room still has with all of its curtains closed, from what comes in at the door. */
const VEILED = 0.25;

/** The ends of a straight piece. */
const ends = (s: Segment) => ('p' in s ? [s.p, s.q] as const : s.v ? [[s.c, s.a], [s.c, s.b]] as const : [[s.a, s.c], [s.b, s.c]] as const);

/**
 * A piece of a window: the room behind it, places along it with the cell just inside each, the way out, and how much of the sky each cell sees
 * through it, where 1 is half of all there is.
 */
interface Pane { room: number; spots: { at: Point; cell: number }[]; out: { nx: number; ny: number }; sky: [cell: number, much: number][] }

/** How much light comes from the sky up to a height, on something that lies flat. `rise`: that height for each metre away. */
const below = (rise: number) => rise ** 2 / (1 + rise ** 2);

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

/** What each cell sees of the sky between two ends of a piece of window. */
function skyThrough(g: LightGrid, a: Point, b: Point, out: Pane['out']) {
  const sky: Pane['sky'] = [], { nx, ny } = out, [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const outside = outlook(g, [mx, my], out), [head, storey] = [HEAD * g.unitsPerMetre, STOREY * g.unitsPerMetre];
  let blind: Segment | undefined;
  for (let cell = 0; cell < g.room.length; cell++) {
    const room = g.room[cell]!;
    if (room < 0 || g.outdoor[room] || g.dark[room]) continue;
    const [x, y] = centre(g, cell % g.w, Math.floor(cell / g.w)), dx = mx - x, dy = my - y;
    if (dx * nx + dy * ny <= 0) continue;
    const away = Math.sqrt(dx ** 2 + dy ** 2), { roof, wall } = outside[Math.round(((dy * nx - dx * ny) / away + 1) * 0.5 * WAYS)]!;
    const seen = below(Math.min(head / away, storey / (away + roof))) - below(storey / (away + wall));
    const ax = a[0] - x, ay = a[1] - y, bx = b[0] - x, by = b[1] - y;
    // So much of the way around it is this piece
    const light = (seen * Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by))) / Math.PI;
    if (light < FAINT) continue;
    // The wall that stands before one cell probably stands before the next one too
    if (blind && cross(x, y, mx, my, blind) >= 0) continue;
    blind = g.walls.find((s) => cross(x, y, mx, my, s) >= 0);
    if (!blind && !hitBefore(g.windows, x, y, mx, my, 0.999)) sky.push([cell, light]);
  }
  return sky;
}

const panes = new WeakMap<LightGrid, Pane[]>();

/** All windows of a plan in pieces, worked out once: a curtain that moves only covers some of them. */
function panesOf(g: LightGrid) {
  const known = panes.get(g);
  if (known) return known;
  const all = g.openings.filter(({ outdoor }) => !outdoor).flatMap(({ s, nx, ny }) => {
    const [[x1, y1], [x2, y2]] = ends(s), length = Math.hypot(x2 - x1, y2 - y1), count = Math.max(1, Math.ceil(length / (PIECE * g.unitsPerMetre)));
    const on = (share: number): Point => [x1 + (x2 - x1) * share, y1 + (y2 - y1) * share];
    return Array.from({ length: count }, (_, n): Pane[] => {
      const steps = Math.max(1, Math.ceil(length / count / g.cell));
      const spots = Array.from({ length: steps }, (_, step) => on((n + (step + 0.5) / steps) / count)).flatMap((at) => {
        // Just inside the window
        const i = Math.floor((at[0] - nx * g.cell - g.x) / g.cell), j = Math.floor((at[1] - ny * g.cell - g.y) / g.cell), cell = j * g.w + i;
        return i >= 0 && j >= 0 && i < g.w && j < g.h && g.room[cell]! >= 0 ? [{ at, cell }] : [];
      });
      const first = spots[0];
      return first ? [{ room: g.room[first.cell]!, spots, out: { nx, ny }, sky: skyThrough(g, on(n / count), on((n + 1) / count), { nx, ny }) }] : [];
    }).flat();
  });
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
