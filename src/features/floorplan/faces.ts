// What the floor gets of something upright that gives soft light: the sky in a window, or a wall that the sun shines on. A spot is as light as the
// piece of it that it sees, so the light fans out from there: a lot in front of it, little to the side and further away.

import { centre, cross, hitBefore, neighbours } from './light-grid.ts';
import type { LightGrid, Segment } from './light-grid.ts';
import type { Point } from '../../home/plan.ts';

/** Something wide is looked at in pieces of so many metres. */
export const PIECE = 0.8;
/** How soon a spot looks bright: with a third of the light that there is right in front of it, it is about two thirds as bright. */
export const EXPOSED = 3;
/** Less than this of it can't be seen, and isn't worked out. It fades to nothing there, without an edge. */
const FAINT = 0.002;

/** So much of the light each cell gets, where 1 is as much as there is right in front of something wide and high. */
export type Lit = [cell: number, much: number][];

/** An upright piece from `a` to `b`, no higher than `top` metres. `nx`, `ny`: the way through it, away from the floor that it lights. */
interface Face { a: Point; b: Point; nx: number; ny: number; top: number }

/** How much light comes from up to a height, on something that lies flat. `rise`: that height for each metre away. */
const below = (rise: number) => rise ** 2 / (1 + rise ** 2);

const twins = new WeakMap<LightGrid, Int32Array>();

/**
 * Light this soft is worked out for one cell of a block of four, which saves most of the time. For each cell the one that it has its light from, with
 * no wall between them, or -1 for a cell that gets none: outdoors, outside the home, in a room without windows and on top of a closet.
 */
function twinsOf(g: LightGrid) {
  const known = twins.get(g);
  if (known) return known;
  const twin = new Int32Array(g.w * g.h).fill(-1);
  const block = (cell: number) => (cell % g.w >> 1) + (Math.floor(cell / g.w) >> 1) * g.w;
  for (let cell = 0; cell < twin.length; cell++) {
    const room = g.room[cell]!;
    if (room < 0 || g.outdoor[room] || g.dark[room] || g.closet[cell]! >= 0) continue;
    twin[cell] = cell;
    neighbours(g, cell, (other, pass) => {
      if (pass === 1 && other < twin[cell]! && twin[other] === other && block(other) === block(cell)) twin[cell] = other;
    });
  }
  twins.set(g, twin);
  return twin;
}

/** Gives the light of what `litBy` worked out to the cells that share it. */
export function shared(g: LightGrid, light: Float32Array) {
  const twin = twinsOf(g);
  return light.map((_, cell) => (twin[cell]! < 0 ? 0 : light[twin[cell]!]!));
}

/** The ends of a straight piece, and the places that part it into pieces. */
export function inPieces(s: Segment, unitsPerMetre: number) {
  const [[x1, y1], [x2, y2]] = 'p' in s ? [s.p, s.q] : s.v ? [[s.c, s.a], [s.c, s.b]] as const : [[s.a, s.c], [s.b, s.c]] as const;
  const count = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / (PIECE * unitsPerMetre)));
  const at = (share: number): Point => [x1 + (x2 - x1) * share, y1 + (y2 - y1) * share];
  return Array.from({ length: count }, (_, n) => ({ a: at(n / count), b: at((n + 1) / count) }));
}

/**
 * What each cell gets from it, one of each block of four: `shared` gives it to the others. `heights`: between which two it gives light, each for a
 * metre away, seen from so far away and from so far aside (-1 from its one side, 0 straight ahead, 1 from the other). `strong`: how strong that
 * light is.
 */
export function litBy(
  g: LightGrid, { a, b, nx, ny, top }: Face, strong: number, heights: (away: number, aside: number) => readonly [from: number, to: number],
) {
  const lit: Lit = [], twin = twinsOf(g), [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], least = FAINT / strong;
  // Further away it is too faint, even straight ahead
  const width = Math.hypot(b[0] - a[0], b[1] - a[1]), far = Math.cbrt((width * (top * g.unitsPerMetre) ** 2) / (Math.PI * least));
  const cells = (middle: number, start: number, count: number) =>
    [Math.max(0, Math.floor((middle - far - start) / g.cell)), Math.min(count - 1, Math.ceil((middle + far - start) / g.cell))] as const;
  const [i0, i1] = cells(mx, g.x, g.w), [j0, j1] = cells(my, g.y, g.h);
  // The piece itself may be a side of what stands there
  const before = (at: number) => at >= 0 && at < 0.999;
  let blind: Segment | undefined;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const cell = j * g.w + i;
    if (twin[cell] !== cell) continue;
    const [x, y] = centre(g, i, j), dx = mx - x, dy = my - y;
    if (dx * nx + dy * ny <= 0) continue;
    const away = Math.sqrt(dx ** 2 + dy ** 2), [from, to] = heights(away, (dy * nx - dx * ny) / away);
    if (from >= to) continue;
    const ax = a[0] - x, ay = a[1] - y, bx = b[0] - x, by = b[1] - y;
    // So much of the way around the cell is this piece
    const much = ((below(to) - below(from)) * Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by))) / Math.PI;
    if (much < least) continue;
    // What stands before one cell probably stands before the next one too
    if (blind && before(cross(x, y, mx, my, blind))) continue;
    blind = g.solid.find((s) => before(cross(x, y, mx, my, s)));
    if (!blind && !hitBefore(g.windows, x, y, mx, my, 0.999)) lit.push([cell, (much - least) * strong]);
  }
  return lit;
}
