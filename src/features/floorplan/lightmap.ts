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
// Outdoor rooms get sunlight over their open sides rather than through windows; windowless rooms get no sun or moon.

import { centre, cross, hitBefore, hitBesides, neighbours, through } from './light-grid.ts';
import type { LampCell, LightGrid } from './light-grid.ts';
import { distance } from '../../home/plan.ts';
import type { Line, Point } from '../../home/plan.ts';

const BEND = 0.35; // share of lamp light that bends around corners
interface Sun { sx: number; sy: number; el: number; k: number }
type HeapEntry = [length: number, cell: number];

// Indexed reads below use bounded heap positions or grid offsets into fixed-size buffers.
// A small binary heap of [length, cell], shortest first.
function push(h: HeapEntry[], x: HeapEntry) {
  h.push(x);
  let i = h.length - 1;
  while (i) {
    const p = (i - 1) >> 1;
    if (h[p]![0] <= h[i]![0]) break;
    [h[p], h[i]] = [h[i]!, h[p]!];
    i = p;
  }
}
function pop(h: HeapEntry[]) {
  const top = h[0];
  if (!top) throw new Error('Empty light heap');
  const last = h.pop();
  if (h.length && last) {
    h[0] = last;
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;
      if (l < h.length && h[l]![0] < h[m]![0]) m = l;
      if (r < h.length && h[r]![0] < h[m]![0]) m = r;
      if (m === i) break;
      [h[m], h[i]] = [h[i]!, h[m]!];
      i = m;
    }
  }
  return top;
}

/** The glow's fall-off from the middle (0) to the edge (1), as the old radial gradient had it. */
const fall = (x: number) => (x >= 1 ? 0 : x < 0.38 ? 0.85 - 1.2368 * x : (0.38 * (1 - x)) / 0.62);

/**
 * What a lamp shines from, and how far (`r`): a line in straight pieces, or a spot, which is a piece without length. `strength`
 * is its share of a whole lamp's light. All of it unless set.
 */
export interface LampShape { r: number; line: readonly Line[]; strength?: number }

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
export function lampReach(g: LightGrid, key: string, { r: R, line }: LampShape) {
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
  const cells: LampCell[] = [];
  const way = new Map<number, [length: number, transmission: number]>();
  // shortest ways from the cells the lamp is in (Dijkstra on the grid)
  const heap: HeapEntry[] = [];
  for (const [x, y] of starts) {
    const si = Math.floor((x - g.x) / g.cell);
    const sj = Math.floor((y - g.y) / g.cell);
    const start = sj * g.w + si;
    if (si < 0 || sj < 0 || si >= g.w || sj >= g.h || way.has(start)) continue;
    const near = away(centre(g, si, sj));
    way.set(start, [near, 1]);
    push(heap, [near, start]);
  }
  const done = new Set<number>();
  while (heap.length) {
    const [, k] = pop(heap);
    if (done.has(k)) continue;
    done.add(k);
    const path = way.get(k);
    if (!path) continue;
    const [len, light] = path;
    neighbours(g, k, (k2, pass, diagonal) => {
      if (!pass || g.room[k2]! < 0 || done.has(k2)) return;
      const l2 = len + (diagonal ? g.cell * Math.SQRT2 : g.cell);
      if (l2 >= R) return;
      const old = way.get(k2);
      if (!old || l2 < old[0]) {
        way.set(k2, [l2, light * pass]);
        push(heap, [l2, k2]);
      }
    });
  }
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
      const seen = d < R ? visible(...at) : 0;
      if (seen || w) cells.push([k, d, seen, w ? w[0] : R, w ? w[1] : 0]);
    }
  g.lamps.set(key, cells);
  return cells;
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
function spread(g: LightGrid, src: Float32Array, times: number) {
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
 * Sunlight or moonlight on each cell (0–1): traced from the cell towards the sun to the opening it
 * comes through; the window head and sill limit how far in it reaches (as in a real room). A short
 * blur softens the edges, and a little of it spreads further as reflected light.
 * sun: { sx, sy (towards the sun, north up), el (degrees above the horizon), k (strength) }
 */
export function sunlight(g: LightGrid, sun: Sun) {
  const N = g.w * g.h;
  const tn = Math.tan((Math.max(sun.el, 1) * Math.PI) / 180);
  const L2w = Math.min(560, (2.1 / tn) * g.unitsPerMetre);
  const L1w = Math.min(L2w * 0.15, (0.5 / tn) * g.unitsPerMetre);
  const L2b = Math.min(700, (2.1 / tn) * g.unitsPerMetre);
  const strength = g.openings.map((o) => {
    const f = sun.sx * o.nx + sun.sy * o.ny;
    return f <= 0.05 ? 0 : Math.min(1, sun.k * (0.4 + 0.6 * f) * (o.outdoor ? 0.6 : 1));
  });
  // Across the whole plan: a wall stops the sun however far away it is. How far in the sun gets is up to L1 and L2.
  const reach = Math.hypot(g.w, g.h) * g.cell;
  const direct = new Float32Array(N);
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
    if (o < 0) continue;
    const t = tOpen * reach;
    const bal = g.openings[o]!.outdoor;
    const L1 = bal ? 0 : L1w;
    const L2 = bal ? L2b : L2w;
    if (t < L1 || t > L2) continue;
    // anything in the way: a wall (also beyond the opening, e.g. the balcony's side wall in front of a
    // window onto it), or from the balcony a window
    if (hitBesides(g.walls, px, py, qx, qy, tOpen) || (outside && hitBefore(g.windows, px, py, qx, qy, tOpen))) continue;
    const s = (t - L1) / (L2 - L1 || 1);
    direct[k] = strength[o]! * (s < 0.55 ? 1 - (0.4 * s) / 0.55 : 0.6 * (1 - (s - 0.55) / 0.45));
  }
  const soft = spread(g, direct, 4);
  const reflected = spread(g, soft, 14);
  const out = new Float32Array(N);
  for (let k = 0; k < N; k++) if (g.room[k]! >= 0 && !g.dark[g.room[k]!]) out[k] = 1 - (1 - soft[k]!) * (1 - 0.35 * reflected[k]!);
  return out;
}

/**
 * The light map's pixels (RGBA, g.w × g.h, `out` starts transparent), to be screen-blended over
 * the floor: each lamp { cells (lampReach), r (radius now), op (strength), rgb } and the sun
 * { a (sunlight), rgb } add up like light does (screen).
 */
export interface Lamp {
  cells: LampCell[];
  r: number;
  op: number;
  rgb: readonly number[];
}
export interface SkyPixels { a: Float32Array; rgb: readonly number[] }

export function paintLight(g: LightGrid, lamps: Lamp[], sun: SkyPixels | null, out: Uint8ClampedArray) {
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
  if (sun) {
    const [cr = 0, cg = 0, cb = 0] = sun.rgb.map((v) => v / 255);
    for (let k = 0; k < N; k++) {
      const a = sun.a[k];
      if (!a) continue;
      kr[k]! *= 1 - a * cr;
      kg[k]! *= 1 - a * cg;
      kb[k]! *= 1 - a * cb;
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
