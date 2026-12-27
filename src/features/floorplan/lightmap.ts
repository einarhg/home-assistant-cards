// Light on the floor as one small picture (a light map): a cell per 8 plan units, drawn stretched over
// the plan so the browser smooths it. Walls block light and windows let half of it through. Lamp light
// goes straight through a doorway (with soft shadow edges) and also bends a little around the frame, so
// it flows into the next room. The sun and the moon are in sunlight.ts, and the light of the whole sky in daylight.ts.
//
// What depends only on the plan is worked out once (the grid, and a lamp's reach the first time it is
// on). A change of a lamp only adds up prepared numbers (about 1 ms).

import { beamAway, beamLight } from './beam.ts';
import { centre, hitBefore, through } from './light-grid.ts';
import type { LampCell, LightGrid, Segment } from './light-grid.ts';
import { shortestWays } from './ways.ts';
import { distance, inside } from '../../home/plan.ts';
import type { Line, Point } from '../../home/plan.ts';

const BEND = 0.35; // share of lamp light that bends around corners

// Indexed reads below use grid offsets into fixed-size buffers.

/** The glow's fall-off from the middle (0) to the edge (1), as the old radial gradient had it. */
const fall = (x: number) => (x >= 1 ? 0 : x < 0.38 ? 0.85 - 1.2368 * x : (0.38 * (1 - x)) / 0.62);

/**
 * What a lamp shines from, and how far (`r`): a line in straight pieces, or a spot, which is a piece without length. `strength`
 * is its share of a whole lamp's light. All of it unless set. `to`: a spot that shines in a cone, towards this place.
 */
export interface LampShape { r: number; line: readonly Line[]; strength?: number; to?: Point }

const lengthOf = ([[x1, y1], [x2, y2]]: Line) => Math.hypot(x2 - x1, y2 - y1);
/** Places on a line, so far apart, its two ends among them. */
function along(line: readonly Line[], apart: number) {
  const out: Point[] = [line[0]![0]];
  let next = apart;
  for (const piece of line) {
    const [[x1, y1], [x2, y2]] = piece;
    const length = lengthOf(piece);
    for (; next < length; next += apart) out.push([x1 + ((x2 - x1) * next) / length, y1 + ((y2 - y1) * next) / length]);
    next -= length;
  }
  return [...out, line[line.length - 1]![1]];
}
/** Places on a spot, around its middle. */
const around = ([x, y]: Point): Point[] => [[x, y], [x + 12, y], [x - 12, y], [x, y + 12], [x, y - 12]];

/**
 * A lamp's reach, worked out the first time it is on: for each cell within its radius, the straight
 * distance and how much of the lamp it sees (five points on a spot, or all along a line, so shadow edges
 * are soft), and the shortest way around walls with what gets through on it.
 */
export function lampReach(g: LightGrid, key: string, { r: R, line, to }: LampShape) {
  const cached = g.lamps.get(key);
  if (cached) return cached;
  const length = line.reduce((sum, piece) => sum + lengthOf(piece), 0);
  const starts = along(line, g.cell);
  // Forty places show the shadows of any line. More of them only take longer, on a slow tablet long enough to notice.
  const samples = length ? along(line, Math.max(12, length / 40)) : around(line[0]![0]);
  const away = (p: Point) => Math.min(...line.map((piece) => distance(p, piece)));
  const [xs, ys] = [line.flat().map(([x]) => x), line.flat().map(([, y]) => y)];
  const i0 = Math.max(0, Math.floor((Math.min(...xs) - R - g.x) / g.cell));
  const j0 = Math.max(0, Math.floor((Math.min(...ys) - R - g.y) / g.cell));
  const i1 = Math.min(g.w - 1, Math.ceil((Math.max(...xs) + R - g.x) / g.cell));
  const j1 = Math.min(g.h - 1, Math.ceil((Math.max(...ys) + R - g.y) / g.cell));
  const beam = to && beamLight(line[0]![0], to, g.cell);
  const cells: LampCell[] = [];
  // from the cells the lamp is in
  const from = new Map<number, number>();
  for (const [x, y] of starts) {
    const si = Math.floor((x - g.x) / g.cell);
    const sj = Math.floor((y - g.y) / g.cell);
    const start = sj * g.w + si;
    if (si < 0 || sj < 0 || si >= g.w || sj >= g.h || from.has(start)) continue;
    from.set(start, away(centre(g, si, sj)));
  }
  const way = shortestWays(g, from, R);
  /** Whether a closet stands in between. The one that the place is on top of doesn't, nor one that the lamp hangs over. */
  const behind = (lamp: Point, place: Point, closet: number) =>
    g.closets.some(({ corners, sides }, n) => n !== closet && hitBefore(sides, ...lamp, ...place, 1) && !inside(lamp, corners));
  /** How much of the lamp a place sees. Of a line, what is near counts most: its far end adds little light. */
  const visible = (cx: number, cy: number, closet: number) => {
    let all = 0;
    let seen = 0;
    for (const [x, y] of samples) {
      const weight = length ? fall(Math.hypot(cx - x, cy - y) / R) : 1;
      if (!weight) continue;
      all += weight;
      seen += behind([x, y], [cx, cy], closet) ? 0 : weight * through(g, x, y, cx, cy);
    }
    return all && seen / all;
  };
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const k = j * g.w + i;
      if (g.room[k]! < 0) continue;
      const at = centre(g, i, j);
      const d = away(at);
      const reached = way.length[k]! < Infinity;
      if (d >= R && !reached) continue;
      const { straight, round } = beam?.(at) ?? { straight: 1, round: 1 };
      const seen = d < R && straight ? straight * visible(...at, g.closet[k]!) : 0;
      if (seen || reached) cells.push([k, beam ? beamAway(d, R) : d, seen, reached ? way.length[k]! : R, reached ? round * way.through[k]! : 0]);
    }
  g.lamps.set(key, cells);
  return cells;
}

/** What a lamp still reaches with some curtains closed: its light doesn't get out through them. */
export function behindCloths(g: LightGrid, cells: LampCell[], { line }: LampShape, cloths: Segment[]) {
  if (!cloths.length) return cells;
  const [x, y] = line[0]![0];
  return cells.filter(([k]) => g.outdoor[g.room[k]!] !== 1 || !hitBefore(cloths, x, y, ...centre(g, k % g.w, Math.floor(k / g.w)), 1));
}

/**
 * Which cells light spreads between (right and down neighbours on floor, no wall and no side of a closet between), and how many
 * each cell averages over (itself included): once per grid.
 */
function spreadLinks(g: LightGrid) {
  if (g.links) return g.links;
  const N = g.w * g.h;
  const right = new Uint8Array(N);
  const down = new Uint8Array(N);
  const cnt = new Float32Array(N).fill(1);
  for (let k = 0; k < N; k++) {
    if (g.room[k]! < 0) continue;
    // The top of a closet and the floor beside it are far apart
    const level = (other: number) => g.room[other]! >= 0 && g.closet[other] === g.closet[k];
    if ((k + 1) % g.w && g.pass[k * 4] && level(k + 1)) {
      right[k] = 1;
      cnt[k]!++;
      cnt[k + 1]!++;
    }
    if (k + g.w < N && g.pass[k * 4 + 1] && level(k + g.w)) {
      down[k] = 1;
      cnt[k]!++;
      cnt[k + g.w]!++;
    }
  }
  g.links = { right, down, cnt };
  return g.links;
}

/** Spreads light to neighbour cells `times` times (not through walls): blurs it within the rooms. Leaves src as it is. */
export function spread(g: LightGrid, src: Float32Array, times: number) {
  const N = g.w * g.h;
  const { right, down, cnt } = spreadLinks(g);
  const bufs = [new Float32Array(N), new Float32Array(N)];
  let b = src;
  for (let it = 0; it < times; it++) {
    const nb = bufs[it % 2]!;
    nb.set(b);
    for (let k = 0; k < N; k++) {
      if (right[k]) {
        nb[k]! += b[k + 1]!;
        nb[k + 1]! += b[k]!;
      }
      if (down[k]) {
        nb[k]! += b[k + g.w]!;
        nb[k + g.w]! += b[k]!;
      }
    }
    for (let k = 0; k < N; k++) nb[k]! /= cnt[k]!;
    b = nb;
  }
  return b;
}

/**
 * The light map's pixels (RGBA, g.w × g.h, `out` starts transparent), to be screen-blended over
 * the floor: each lamp { cells (lampReach), r (radius now), op (strength), rgb } and what comes from the
 * sky { a (sunlight or daylight), rgb, much (of it, all unless set) } add up like light does (screen).
 * `floors`: what the floor of each room throws back of the light from the sky, all of it unless set.
 */
export interface Lamp {
  cells: LampCell[];
  r: number;
  op: number;
  rgb: readonly number[];
}
/** `shine`: the share that comes back from any floor as it is, whatever the floor's colour. */
export interface SkyPixels { a: Float32Array; rgb: readonly number[]; much?: number; shine?: number }

export function paintLight(
  g: LightGrid, lamps: Lamp[], skies: readonly SkyPixels[], out: Uint8ClampedArray, floors: readonly (readonly number[] | undefined)[] = [],
) {
  const N = g.w * g.h;
  const kr = new Float32Array(N).fill(1);
  const kg = new Float32Array(N).fill(1);
  const kb = new Float32Array(N).fill(1);
  lamps.forEach(({ cells, r, op, rgb }) => {
    const [cr = 0, cg = 0, cb = 0] = rgb.map((v) => v / 255);
    cells.forEach(([k, d, seen, len, light]) => {
      const a = op * ((1 - BEND) * seen * fall(d / r) + BEND * light * fall(len / r));
      if (a <= 0) return;
      kr[k]! *= 1 - a * cr;
      kg[k]! *= 1 - a * cg;
      kb[k]! *= 1 - a * cb;
    });
  });
  for (const { a: light, rgb, much = 1, shine = 0 } of skies) {
    const back = floors.map((floor) => floor?.map((v) => shine + (1 - shine) * v));
    const [cr = 0, cg = 0, cb = 0] = rgb.map((v) => v / 255);
    for (let k = 0; k < N; k++) {
      const a = light[k]! * much;
      if (!a) continue;
      const [red = 1, green = 1, blue = 1] = back[g.room[k]!] ?? [];
      kr[k]! *= 1 - a * cr * red;
      kg[k]! *= 1 - a * cg * green;
      kb[k]! *= 1 - a * cb * blue;
    }
  }
  // the light's colour at full strength, and its strength as transparency: screen-blended that adds
  // exactly the light, and unlit floor stays see-through
  for (let k = 0; k < N; k++) {
    const r = 1 - kr[k]!;
    const gr = 1 - kg[k]!;
    const bl = 1 - kb[k]!;
    const a = Math.max(r, gr, bl);
    if (a <= 0) continue;
    out[k * 4] = (255 * r) / a;
    out[k * 4 + 1] = (255 * gr) / a;
    out[k * 4 + 2] = (255 * bl) / a;
    out[k * 4 + 3] = 255 * a;
  }
  return out;
}
