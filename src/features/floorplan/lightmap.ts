// Light on the floor as one small picture (a light map): a cell per 8 plan units, drawn stretched over
// the plan so the browser smooths it. Walls block light and windows let half of it through. Lamp light
// goes straight through a doorway (with soft shadow edges) and also bends a little around the frame, so
// it flows into the next room. Sun and moon rays are traced back from each spot on the floor to the
// window they come through, so they also carry on through doorways.
//
// What depends only on the plan is worked out once (the grid, and a lamp's reach the first time it is
// on). A change of a lamp only adds up prepared numbers (about 1 ms); a new sun position is traced again
// (several ms).
//
// Outdoor rooms get sunlight over their open sides rather than through windows; windowless rooms get no sun or moon. A door to an outdoor
// room is of glass: light falls in from the threshold on, and as far as through a window. The railing of a balcony and the edge of its
// roof stand in the sun for its floor and for the rooms behind it.

import { beamAway, beamLight } from './beam.ts';
import { centre, cross, hitBefore, hitBesides, through } from './light-grid.ts';
import type { LampCell, LightGrid, Segment } from './light-grid.ts';
import { shortestWays } from './ways.ts';
import { distance } from '../../home/plan.ts';
import type { Line, Point } from '../../home/plan.ts';

const BEND = 0.35; // share of lamp light that bends around corners
/** `sharp`: draws the windows on the floor, with their posts. */
interface Sun { sx: number; sy: number; el: number; k: number; sharp?: boolean }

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
  /** How much of the lamp a place sees. Of a line, what is near counts most: its far end adds little light. */
  const visible = (cx: number, cy: number) => {
    let all = 0;
    let seen = 0;
    for (const [x, y] of samples) {
      const weight = length ? fall(Math.hypot(cx - x, cy - y) / R) : 1;
      if (!weight) continue;
      all += weight;
      seen += weight * through(g, x, y, cx, cy);
    }
    return all && seen / all;
  };
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const k = j * g.w + i;
      if (g.room[k]! < 0) continue;
      const at = centre(g, i, j);
      const d = away(at);
      const w = way.get(k);
      if (d >= R && !w) continue;
      const { straight, round } = beam?.(at) ?? { straight: 1, round: 1 };
      const seen = d < R && straight ? straight * visible(...at) : 0;
      if (seen || w) cells.push([k, beam ? beamAway(d, R) : d, seen, w ? w[0] : R, w ? round * w[1] : 0]);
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
 * Which cells light spreads between (right and down neighbours on floor, no wall between), and how many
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
    if ((k + 1) % g.w && g.pass[k * 4] && g.room[k + 1]! >= 0) {
      right[k] = 1;
      cnt[k]!++;
      cnt[k + 1]!++;
    }
    if (k + g.w < N && g.pass[k * 4 + 1] && g.room[k + g.w]! >= 0) {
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

/** How high the roof of a balcony is, and the walls of the home, in metres, and how high up a window goes. */
export const STOREY = 2.5, HEAD = 2.1;
/** How wide the shadow of a post between two panes is, in metres. */
const POST = 0.13;

/** Whether a ray comes in where a window has a post. */
const onPost = (g: LightGrid, x: number, y: number) => g.posts.some((post) => Math.hypot(post[0] - x, post[1] - y) < (POST * g.unitsPerMetre) / 2);

/**
 * Sunlight or moonlight on each cell (0–1): traced from the cell towards the sun to the opening it
 * comes through; the window head and sill limit how far in it reaches (as in a real room). A short
 * blur softens the edges, and a little of it spreads further as reflected light.
 * sun: { sx, sy (towards the sun, north up), el (degrees above the horizon), k (strength), sharp }
 * cloths: curtains and blinds, as far as they are closed.
 */
export function sunlight(g: LightGrid, sun: Sun, cloths: Segment[] = []) {
  const N = g.w * g.h;
  const tn = Math.tan((Math.max(sun.el, 1) * Math.PI) / 180);
  const L2w = Math.min(560, (HEAD / tn) * g.unitsPerMetre);
  const L1w = Math.min(L2w * 0.15, (0.5 / tn) * g.unitsPerMetre);
  // As far from its edge as the sun gets in under a roof, and as long as the shadow of the home on what is open to the sky
  const under = (STOREY / tn) * g.unitsPerMetre;
  const strength = g.openings.map((o) => {
    const f = sun.sx * o.nx + sun.sy * o.ny;
    return f <= 0.05 ? 0 : Math.min(1, sun.k * (0.4 + 0.6 * f) * (o.outdoor ? 0.6 : 1));
  });
  // Across the whole plan: a wall stops the sun however far away it is. How far in the sun gets is up to L1 and L2.
  const reach = Math.hypot(g.w, g.h) * g.cell;
  const direct = new Float32Array(N), { sharp } = sun;
  const edges = g.openings.filter(({ rail, roofed }) => rail || roofed);
  /** On what lies open to the sky. */
  const sky = Math.min(1, sun.k * 0.6);
  for (let k = 0; k < N; k++) {
    const room = g.room[k]!;
    if (room < 0 || g.dark[room]) continue;
    const outside = g.outdoor[room] === 1;
    const i = k % g.w;
    const [px, py] = centre(g, i, (k - i) / g.w);
    const qx = px + sun.sx * reach;
    const qy = py + sun.sy * reach;
    // the nearest opening facing the sun; from the balcony only its open sides (a window is the house)
    let tOpen = 2;
    let o = -1;
    for (let n = 0; n < g.openings.length; n++) {
      if (!strength[n] || (outside && !g.openings[n]!.outdoor)) continue;
      const t = cross(px, py, qx, qy, g.openings[n]!.s);
      if (t >= 0 && t < tOpen) {
        tOpen = t;
        o = n;
      }
    }
    // The sun comes in over the railing of a balcony, and below the edge of its roof: the floor, windows and doors behind them alike
    if (edges.some((edge) => {
      const away = cross(px, py, qx, qy, edge.s) * reach;
      return away >= 0 && (away < (edge.rail / tn) * g.unitsPerMetre || (edge.roofed && away > under));
    })) continue;
    if (outside && !g.roofed[room]) {
      // Open to the sky: only a wall that is near enough stands in the sun
      const near = under / reach;
      if (sky && !hitBefore(g.walls, px, py, qx, qy, near) && !hitBefore(g.windows, px, py, qx, qy, near)) direct[k] = sky;
      continue;
    }
    if (o < 0) continue;
    const t = tOpen * reach;
    const bal = g.openings[o]!.outdoor;
    const L1 = bal ? 0 : L1w;
    const L2 = bal ? under : L2w;
    // Below its sill a window is wall, and a door is glass
    if ((t < L1 && !g.openings[o]!.door) || t > L2) continue;
    if (hitBefore(cloths, px, py, qx, qy, tOpen)) continue;
    // anything in the way: a wall (also beyond the opening, e.g. the balcony's side wall in front of a
    // window onto it), or from the balcony a window
    if (hitBesides(g.walls, px, py, qx, qy, tOpen) || (outside && hitBefore(g.windows, px, py, qx, qy, tOpen))) continue;
    const s = Math.max(0, t - L1) / (L2 - L1 || 1);
    if (sharp) direct[k] = strength[o]! * (onPost(g, px + sun.sx * t, py + sun.sy * t) ? 0.35 : 1);
    else direct[k] = strength[o]! * (s < 0.55 ? 1 - (0.4 * s) / 0.55 : 0.6 * (1 - (s - 0.55) / 0.45));
  }
  const soft = spread(g, direct, sharp ? 1 : 4);
  const reflected = spread(g, soft, 14);
  const out = new Float32Array(N);
  for (let k = 0; k < N; k++) if (g.room[k]! >= 0 && !g.dark[g.room[k]!]) out[k] = 1 - (1 - soft[k]!) * (1 - 0.35 * reflected[k]!);
  return out;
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
