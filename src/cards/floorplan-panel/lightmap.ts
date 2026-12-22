import { profile } from '../../shared/profile.ts';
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
// Rooms flagged outdoor (the balcony) get sunlight over their open sides rather than through windows;
// rooms flagged no_daylight (the laundry) get no sun or moon.

import { VIEW, inPolygon } from './geometry.ts';
import type { Point } from './geometry.ts';
import { moonPosition } from './moon.ts';
import { INNER, OUTER, RAIL, WINDOWS } from './plan.ts';

export const CELL = profile.plan.cell;
// The grid covers the view (VIEW in geometry.ts). Cell centres sit on .5 so never exactly on a wall.
export const GRID = { x: VIEW.x + .5, y: VIEW.y + .5, w: Math.ceil(VIEW.w / CELL), h: Math.ceil(VIEW.h / CELL) };
const N = GRID.w * GRID.h;
const BEND = 0.35; // share of lamp light that bends around corners
const U = profile.plan.unitsPerMetre;

interface Segment { v: boolean; c: number; a: number; b: number }
interface GridRoom { poly: readonly Point[]; no_daylight?: boolean; outdoor?: boolean }
interface Opening { s: Segment; nx: number; ny: number; bal: boolean }
interface Links { right: Uint8Array; down: Uint8Array; cnt: Float32Array }
type LampCell = [cell: number, distance: number, visible: number, pathLength: number, transmission: number];
export interface LightGrid {
  rooms: readonly GridRoom[];
  walls: Segment[];
  windows: Segment[];
  lamps: Map<string, LampCell[]>;
  room: Int16Array;
  pass: Float32Array;
  openings: Opening[];
  outdoor: Uint8Array;
  dark: Uint8Array;
  links?: Links;
}
interface Sun { sx: number; sy: number; el: number; k: number }
type HeapEntry = [length: number, cell: number];

/** Axis-aligned segments of an SVG path of M, H and V commands, each end grown by `grow`. */
export function segments(d: string, grow: number) {
  const out: Segment[] = [];
  let x = 0;
  let y = 0;
  d.replace(/([MHV])\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+))?/g, (m, c, a, b) => {
    if (c === 'M') {
      x = +a;
      y = +b;
      return m;
    }
    const nx = c === 'H' ? +a : x;
    const ny = c === 'V' ? +a : y;
    out.push(c === 'V' ? { v: true, c: x, a: Math.min(y, ny) - grow, b: Math.max(y, ny) + grow } : { v: false, c: y, a: Math.min(x, nx) - grow, b: Math.max(x, nx) + grow });
    x = nx;
    y = ny;
    return m;
  });
  return out;
}

/** Where (0–1 along it) the line p→q crosses segment s, or -1. */
function cross(px: number, py: number, qx: number, qy: number, s: Segment) {
  if (s.v) {
    if ((px - s.c) * (qx - s.c) >= 0) return -1;
    const t = (s.c - px) / (qx - px);
    const y = py + t * (qy - py);
    return y >= s.a && y <= s.b ? t : -1;
  }
  if ((py - s.c) * (qy - s.c) >= 0) return -1;
  const t = (s.c - py) / (qy - py);
  const x = px + t * (qx - px);
  return x >= s.a && x <= s.b ? t : -1;
}

/** Whether the line p→q crosses any of the segments before `tMax` along it. */
function hitBefore(list: Segment[], px: number, py: number, qx: number, qy: number, tMax: number) {
  for (const s of list) {
    const t = cross(px, py, qx, qy, s);
    if (t >= 0 && t < tMax) return true;
  }
  return false;
}

/** Whether the line p→q crosses any of the segments other than at `tAt` along it (one in line with it there is not counted). */
function hitBesides(list: Segment[], px: number, py: number, qx: number, qy: number, tAt: number) {
  for (const s of list) {
    const t = cross(px, py, qx, qy, s);
    if (t >= 0 && (t < tAt || t > tAt + 1e-9)) return true;
  }
  return false;
}

const walls = segments(OUTER, 5).concat(segments(INNER, 5));
const windows = segments(WINDOWS, 0);

/** A gap in the sampled vacuum route mustn't draw a shortcut through a wall or window. */
export function crossesWall(p: Point, q: Point) {
  return hitBefore(walls, ...p, ...q, 1) || hitBefore(windows, ...p, ...q, 1);
}

/** How much light gets from p to q: 0 through a wall, halved by each window. */
function through(g: Pick<LightGrid, 'walls' | 'windows'>, px: number, py: number, qx: number, qy: number) {
  for (const s of g.walls) if (cross(px, py, qx, qy, s) >= 0) return 0;
  let k = 1;
  for (const s of g.windows) if (cross(px, py, qx, qy, s) >= 0) k *= 0.5;
  return k;
}

const centre = (i: number, j: number): Point => [GRID.x + (i + 0.5) * CELL, GRID.y + (j + 0.5) * CELL];

// Moves to a neighbour cell: right, down, down-right, down-left.
// Indexed reads below use bounded heap positions or grid offsets into fixed-size buffers.
const MOVES: [number, number][] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [-1, 1],
];

const grids = new WeakMap<readonly GridRoom[], LightGrid>();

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

/**
 * The plan as a grid, once per rooms list: which room each cell is in, the walls, windows and openings
 * (windows and the balcony's open sides, with the normal pointing outside), and for every move to a
 * neighbour cell how much light gets through (0 wall, .5 window, 1 open).
 */
export function lightGrid(rooms: readonly GridRoom[]): LightGrid {
  const cached = grids.get(rooms);
  if (cached) return cached;
  const g: LightGrid = {
    rooms, walls, windows, lamps: new Map(),
    room: new Int16Array(N).fill(-1), pass: new Float32Array(N * 4), openings: [],
    outdoor: Uint8Array.from(rooms, (r) => (r.outdoor ? 1 : 0)),
    dark: Uint8Array.from(rooms, (r) => (r.no_daylight ? 1 : 0)),
  };
  for (let j = 0; j < GRID.h; j++)
    for (let i = 0; i < GRID.w; i++) {
      const p = centre(i, j);
      g.room[j * GRID.w + i] = rooms.findIndex((r) => inPolygon(p, r.poly));
    }
  for (let j = 0; j < GRID.h; j++)
    for (let i = 0; i < GRID.w; i++) {
      const [px, py] = centre(i, j);
      MOVES.forEach(([di, dj], m) => {
        const i2 = i + di;
        const j2 = j + dj;
        if (i2 < 0 || i2 >= GRID.w || j2 >= GRID.h) return;
        g.pass[(j * GRID.w + i) * 4 + m] = through(g, px, py, px + di * CELL, py + dj * CELL);
      });
    }
  // openings, as in the old sun patches: the normal points away from the room the light falls into
  const at = (x: number, y: number) => rooms.find((r) => !r.no_daylight && inPolygon([x, y], r.poly));
  g.openings = g.windows.concat(segments(RAIL, 0)).map((s) => {
    const [x1, y1, x2, y2] = s.v ? [s.c, s.a, s.c, s.b] : [s.a, s.c, s.b, s.c];
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    let nx = s.v ? 1 : 0;
    let ny = s.v ? 0 : 1;
    const a = at(mx + nx * 8, my + ny * 8);
    const b = at(mx - nx * 8, my - ny * 8);
    let room = b;
    if ((a && !a.outdoor) || !b) {
      room = a;
      nx = -nx;
      ny = -ny;
    }
    return { s, nx, ny, bal: !!room && !!room.outdoor };
  });
  grids.set(rooms, g);
  return g;
}

/** The neighbours of cell k with how much light gets through to each: calls fn(k2, pass, diagonal). */
function neighbours(g: LightGrid, k: number, fn: (cell: number, pass: number, diagonal: number) => void) {
  const i = k % GRID.w;
  const j = (k - i) / GRID.w;
  MOVES.forEach(([di, dj], m) => {
    const i2 = i + di;
    const j2 = j + dj;
    if (i2 >= 0 && i2 < GRID.w && j2 < GRID.h) fn(j2 * GRID.w + i2, g.pass[k * 4 + m]!, di && dj);
    const i3 = i - di;
    const j3 = j - dj;
    if (i3 >= 0 && i3 < GRID.w && j3 >= 0) {
      const k3 = j3 * GRID.w + i3;
      fn(k3, g.pass[k3 * 4 + m]!, di && dj);
    }
  });
}

/**
 * A lamp's reach, worked out the first time it is on: for each cell within its radius, the straight
 * distance and how much of the lamp it sees (five points on the lamp, so shadow edges are soft), and
 * the shortest way around walls with what gets through on it.
 */
export function lampReach(g: LightGrid, key: string, f: { r: number; x: number; y: number }) {
  const cached = g.lamps.get(key);
  if (cached) return cached;
  const R = f.r;
  const i0 = Math.max(0, Math.floor((f.x - R - GRID.x) / CELL));
  const j0 = Math.max(0, Math.floor((f.y - R - GRID.y) / CELL));
  const i1 = Math.min(GRID.w - 1, Math.ceil((f.x + R - GRID.x) / CELL));
  const j1 = Math.min(GRID.h - 1, Math.ceil((f.y + R - GRID.y) / CELL));
  const cells: LampCell[] = [];
  const SAMPLES: [number, number][] = [
    [0, 0],
    [12, 0],
    [-12, 0],
    [0, 12],
    [0, -12],
  ];
  const way = new Map<number, [length: number, transmission: number]>();
  // shortest ways from the lamp's cell (Dijkstra on the grid)
  const si = Math.floor((f.x - GRID.x) / CELL);
  const sj = Math.floor((f.y - GRID.y) / CELL);
  const start = sj * GRID.w + si;
  if (si >= 0 && sj >= 0 && si < GRID.w && sj < GRID.h) {
    const [cx, cy] = centre(si, sj);
    const length = Math.hypot(cx - f.x, cy - f.y);
    way.set(start, [length, 1]);
    const heap: HeapEntry[] = [[length, start]];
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
        const l2 = len + (diagonal ? CELL * Math.SQRT2 : CELL);
        if (l2 >= R) return;
        const old = way.get(k2);
        if (!old || l2 < old[0]) {
          way.set(k2, [l2, light * pass]);
          push(heap, [l2, k2]);
        }
      });
    }
  }
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const k = j * GRID.w + i;
      if (g.room[k]! < 0) continue;
      const [cx, cy] = centre(i, j);
      const d = Math.hypot(cx - f.x, cy - f.y);
      const w = way.get(k);
      if (d >= R && !w) continue;
      let seen = 0;
      if (d < R) SAMPLES.forEach(([dx, dy]) => (seen += through(g, f.x + dx, f.y + dy, cx, cy) / SAMPLES.length));
      if (seen || w) cells.push([k, d, seen, w ? w[0] : R, w ? w[1] : 0]);
    }
  g.lamps.set(key, cells);
  return cells;
}

/** The glow's fall-off from the middle (0) to the edge (1), as the old radial gradient had it. */
const fall = (x: number) => (x >= 1 ? 0 : x < 0.38 ? 0.85 - 1.2368 * x : (0.38 * (1 - x)) / 0.62);

/**
 * Which cells light spreads between (right and down neighbours on floor, no wall between), and how many
 * each cell averages over (itself included): once per grid.
 */
function spreadLinks(g: LightGrid) {
  if (g.links) return g.links;
  const right = new Uint8Array(N);
  const down = new Uint8Array(N);
  const cnt = new Float32Array(N).fill(1);
  for (let k = 0; k < N; k++) {
    if (g.room[k]! < 0) continue;
    if ((k + 1) % GRID.w && g.pass[k * 4] && g.room[k + 1]! >= 0) {
      right[k] = 1;
      cnt[k]!++;
      cnt[k + 1]!++;
    }
    if (k + GRID.w < N && g.pass[k * 4 + 1] && g.room[k + GRID.w]! >= 0) {
      down[k] = 1;
      cnt[k]!++;
      cnt[k + GRID.w]!++;
    }
  }
  g.links = { right, down, cnt };
  return g.links;
}

/** Spreads light to neighbour cells `times` times (not through walls): blurs it within the rooms. Leaves src as it is. */
function spread(g: LightGrid, src: Float32Array, times: number) {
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
        nb[k]! += b[k + GRID.w]!;
        nb[k + GRID.w]! += b[k]!;
      }
    }
    for (let k = 0; k < N; k++) nb[k]! /= cnt[k]!;
    b = nb;
  }
  return b;
}

/** How much the weather lets through, from its state: 1 clear, down to 0.08 in rain or snow. */
export function clearSky(weather?: string | null) {
  const w = String(weather || '');
  return /sunny|clear/.test(w) ? 1 : /partly/.test(w) ? 0.55 : /rain|snow|pour|hail|lightning/.test(w) ? 0.08 : /fog|cloudy/.test(w) ? 0.12 : 0.35;
}

/**
 * What lights the flat from outside: the sun while it is up, the moon once the sun is 6° below the
 * horizon, or null (twilight, moon down, or too faint). Returns { key (changes only when the light
 * visibly does), rgb, sun: { sx, sy (towards it, north up), el, k (strength) } } for sunlight().
 * azimuth, elevation: sun.sun's attributes; weather: the weather entity's state; lat, lon: HA's location.
 */
export function skyLight({ azimuth, elevation, weather, lat, lon, now }: {
  azimuth?: unknown; elevation?: unknown; weather?: string | null | undefined;
  lat?: number | null | undefined; lon?: number | null | undefined; now: number;
}) {
  let az = Number(azimuth);
  let el = Number(elevation);
  const clear = clearSky(weather);
  let k = 0;
  let rgb = [255, 199, 125];
  if (el > 0) {
    k = Math.min(1, el / 6) * 0.5 * clear;
    if (el >= 12) rgb = [255, 241, 207];
  } else if (!(el > -6) && lat != null) {
    const m = moonPosition(now, lat, Number(lon));
    if (m.alt > 0) {
      az = m.az;
      el = m.alt;
      k = Math.min(1, m.alt / 8) * m.frac * 0.26 * clear;
      rgb = [180, 205, 255];
    }
  }
  if (!(k > 0.004)) return null;
  az += profile.plan.north ?? 0;
  return {
    key: `${Math.round(az)}|${Math.round(el * 2)}|${k.toFixed(3)}|${rgb}`,
    rgb,
    sun: { sx: Math.sin((az * Math.PI) / 180), sy: -Math.cos((az * Math.PI) / 180), el, k },
  };
}

/**
 * Sunlight or moonlight on each cell (0–1): traced from the cell towards the sun to the opening it
 * comes through; the window head and sill limit how far in it reaches (as in a real room). A short
 * blur softens the edges, and a little of it spreads further as reflected light.
 * sun: { sx, sy (towards the sun, north up), el (degrees above the horizon), k (strength) }
 */
export function sunlight(g: LightGrid, sun: Sun) {
  const tn = Math.tan((Math.max(sun.el, 1) * Math.PI) / 180);
  const L2w = Math.min(560, (2.1 / tn) * U);
  const L1w = Math.min(L2w * 0.15, (0.5 / tn) * U);
  const L2b = Math.min(700, (2.1 / tn) * U);
  const strength = g.openings.map((o) => {
    const f = sun.sx * o.nx + sun.sy * o.ny;
    return f <= 0.05 ? 0 : Math.min(1, sun.k * (0.4 + 0.6 * f) * (o.bal ? 0.6 : 1));
  });
  const reach = L2b + 20;
  const direct = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    const room = g.room[k]!;
    if (room < 0 || g.dark[room]) continue;
    const outside = g.outdoor[room] === 1;
    const i = k % GRID.w;
    const [px, py] = centre(i, (k - i) / GRID.w);
    const qx = px + sun.sx * reach;
    const qy = py + sun.sy * reach;
    // the nearest opening facing the sun; from the balcony only its open sides (a window is the house)
    let tOpen = 2;
    let o = -1;
    for (let n = 0; n < g.openings.length; n++) {
      if (!strength[n] || (outside && !g.openings[n]!.bal)) continue;
      const t = cross(px, py, qx, qy, g.openings[n]!.s);
      if (t >= 0 && t < tOpen) {
        tOpen = t;
        o = n;
      }
    }
    if (o < 0) continue;
    const t = tOpen * reach;
    const bal = g.openings[o]!.bal;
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
 * The light map's pixels (RGBA, GRID.w × GRID.h, `out` starts transparent), to be screen-blended over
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

export function paintLight(_g: LightGrid, lamps: Lamp[], sun: SkyPixels | null, out: Uint8ClampedArray) {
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
