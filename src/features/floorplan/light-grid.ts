// The floor as a grid for the light: a cell per few plan units, which room each cell is in, and how much light gets from
// a cell to its neighbours. Worked out once per floor.

import type { Floor, MapRoom } from '../../home/home.ts';
import { inside } from '../../home/plan.ts';
import type { Line, Point } from '../../home/plan.ts';
import { tallPieces } from './furniture/index.ts';

/** A straight piece: vertical (v) or horizontal at c from a to b, or at any other angle from p to q. */
export type Segment = { v: boolean; c: number; a: number; b: number } | { p: Point; q: Point };
type GridRoom = Pick<MapRoom, 'outline' | 'windowless' | 'outdoor'> & Partial<Pick<MapRoom, 'roofed' | 'railingHeight'>>;
/** What the light needs of a floor. */
export type LitFloor = Pick<Floor, 'view' | 'cell' | 'unitsPerMetre' | 'walls' | 'windows' | 'posts' | 'doorways' | 'railing'>
  & Partial<Pick<Floor, 'furniture'>> & { rooms: readonly GridRoom[] };
/**
 * `outdoor`: the open side of a balcony, `roofed` if there is a roof above it, `rail` how high its railing is in metres.
 * `door`: a door to one, of glass down to the floor.
 */
interface Opening { s: Segment; nx: number; ny: number; outdoor: boolean; door: boolean; roofed: boolean; rail: number }
interface Links { right: Uint8Array; down: Uint8Array; cnt: Float32Array }
export type LampCell = [cell: number, distance: number, visible: number, pathLength: number, transmission: number];
export interface LightGrid {
  /** Where the cells are: they cover the view. Cell centres sit on .5 so never exactly on a wall. */
  x: number;
  y: number;
  w: number;
  h: number;
  cell: number;
  unitsPerMetre: number;
  walls: Segment[];
  windows: Segment[];
  /** Closets, and all that stands in the way of light: their sides and the walls. */
  closets: { corners: readonly Point[]; sides: Segment[] }[];
  solid: Segment[];
  posts: readonly Point[];
  lamps: Map<string, LampCell[]>;
  room: Int16Array;
  /** The closet that stands on each cell, or -1. */
  closet: Int16Array;
  pass: Float32Array;
  openings: Opening[];
  outdoor: Uint8Array;
  roofed: Uint8Array;
  dark: Uint8Array;
  links?: Links;
}

/** Lines as segments, each end grown by `grow`. */
export const segments = (lines: readonly Line[], grow: number): Segment[] => lines.map(([p, q]) => {
  if (p[0] === q[0]) return { v: true, c: p[0], a: Math.min(p[1], q[1]) - grow, b: Math.max(p[1], q[1]) + grow };
  if (p[1] === q[1]) return { v: false, c: p[1], a: Math.min(p[0], q[0]) - grow, b: Math.max(p[0], q[0]) + grow };
  const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const [dx, dy] = [((q[0] - p[0]) / length) * grow, ((q[1] - p[1]) / length) * grow];
  return { p: [p[0] - dx, p[1] - dy], q: [q[0] + dx, q[1] + dy] };
});

/** Where (0–1 along it) the line p→q crosses segment s, or -1. */
export function cross(px: number, py: number, qx: number, qy: number, s: Segment) {
  if ('p' in s) {
    const [ax, ay] = s.p;
    const [bx, by] = s.q;
    const across = (qx - px) * (by - ay) - (qy - py) * (bx - ax);
    if (!across) return -1;
    const t = ((ax - px) * (by - ay) - (ay - py) * (bx - ax)) / across;
    const at = ((ax - px) * (qy - py) - (ay - py) * (qx - px)) / across;
    return t > 0 && t < 1 && at >= 0 && at <= 1 ? t : -1;
  }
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
export function hitBefore(list: Segment[], px: number, py: number, qx: number, qy: number, tMax: number) {
  for (const s of list) {
    const t = cross(px, py, qx, qy, s);
    if (t >= 0 && t < tMax) return true;
  }
  return false;
}

/** Whether the line p→q crosses any of the segments other than at `tAt` along it (one in line with it there is not counted). */
export function hitBesides(list: Segment[], px: number, py: number, qx: number, qy: number, tAt: number) {
  for (const s of list) {
    const t = cross(px, py, qx, qy, s);
    if (t >= 0 && (t < tAt || t > tAt + 1e-9)) return true;
  }
  return false;
}

/** Whether something stands between two places on a floor. A gap in the robot's track mustn't draw a shortcut through a wall. */
export function crossesWall(floor: LitFloor, p: Point, q: Point) {
  const { walls, windows } = lightGrid(floor);
  return hitBefore(walls, ...p, ...q, 1) || hitBefore(windows, ...p, ...q, 1);
}

/** Whether a curtain hangs behind this place in a window, whose normal points outside. */
export const veiled = (cloths: Segment[], [x, y]: Point, { nx, ny }: { nx: number; ny: number }, unitsPerMetre: number) =>
  hitBefore(cloths, x, y, x - nx * 0.6 * unitsPerMetre, y - ny * 0.6 * unitsPerMetre, 1);

/** How much light gets from p to q: 0 through a wall, halved by each window. */
export function through(g: Pick<LightGrid, 'walls' | 'windows'>, px: number, py: number, qx: number, qy: number) {
  for (const s of g.walls) if (cross(px, py, qx, qy, s) >= 0) return 0;
  let k = 1;
  for (const s of g.windows) if (cross(px, py, qx, qy, s) >= 0) k *= 0.5;
  return k;
}

export const centre = (g: Pick<LightGrid, 'x' | 'y' | 'cell'>, i: number, j: number): Point => [g.x + (i + 0.5) * g.cell, g.y + (j + 0.5) * g.cell];

// Moves to a neighbour cell: right, down, down-right, down-left.
const MOVES: [number, number][] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [-1, 1],
];

/** Where the cells of a floor are, without working out the light between them. */
export const gridPlace = ({ view, cell }: Pick<LitFloor, 'view' | 'cell'>) =>
  ({ x: view.x + 0.5, y: view.y + 0.5, w: Math.ceil(view.w / cell), h: Math.ceil(view.h / cell), cell });

const grids = new WeakMap<LitFloor, LightGrid>();

/**
 * The floor as a grid: which room each cell is in, the walls, windows and openings (windows and a balcony's open
 * sides, with the normal pointing outside), and for every move to a neighbour cell how much light gets through
 * (0 wall, .5 window, 1 open).
 */
export function lightGrid(floor: LitFloor): LightGrid {
  const cached = grids.get(floor);
  if (cached) return cached;
  const { unitsPerMetre, rooms } = floor, place = gridPlace(floor), { w, h, cell } = place;
  const closets = tallPieces(floor.furniture ?? [], unitsPerMetre).map((corners) => {
    const sides = corners.map((corner, n): Line => [corner, corners[(n + 1) % corners.length]!]);
    return { corners, sides: segments(sides, 0) };
  });
  const walls = segments(floor.walls, 5);
  const g: LightGrid = {
    ...place, unitsPerMetre,
    walls, windows: segments(floor.windows, 0), closets, solid: [...walls, ...closets.flatMap(({ sides }) => sides)], posts: floor.posts, lamps: new Map(),
    room: new Int16Array(w * h).fill(-1), closet: new Int16Array(w * h).fill(-1), pass: new Float32Array(w * h * 4), openings: [],
    outdoor: Uint8Array.from(rooms, (r) => (r.outdoor ? 1 : 0)),
    roofed: Uint8Array.from(rooms, (r) => (r.outdoor && r.roofed ? 1 : 0)),
    dark: Uint8Array.from(rooms, (r) => (r.windowless ? 1 : 0)),
  };
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const p = centre(g, i, j);
      g.room[j * w + i] = rooms.findIndex((r) => inside(p, r.outline));
      g.closet[j * w + i] = closets.findIndex(({ corners }) => inside(p, corners));
      MOVES.forEach(([di, dj], m) => {
        if (i + di < 0 || i + di >= w || j + dj >= h) return;
        g.pass[(j * w + i) * 4 + m] = through(g, p[0], p[1], p[0] + di * cell, p[1] + dj * cell);
      });
    }
  // The normal of an opening points away from the room the light falls into.
  const at = (x: number, y: number) => rooms.find((r) => !r.windowless && inside([x, y], r.outline));
  const openings = [...floor.windows, ...floor.railing, ...floor.doorways], doors = floor.windows.length + floor.railing.length;
  g.openings = segments(openings, 0).flatMap((s, i) => {
    const [[x1, y1], [x2, y2]] = openings[i]!;
    const length = Math.hypot(x2 - x1, y2 - y1);
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    let nx = Math.abs(y2 - y1) / length;
    let ny = (Math.abs(x2 - x1) / length) * ((x2 - x1) * (y2 - y1) > 0 ? -1 : 1);
    const a = at(mx + nx * 8, my + ny * 8);
    const b = at(mx - nx * 8, my - ny * 8);
    const door = i >= doors;
    // Only a door between inside and outside lets the sky in
    if (door && (!a || !b || a.outdoor === b.outdoor)) return [];
    let room = b;
    if ((a && !a.outdoor) || !b) {
      room = a;
      nx = -nx;
      ny = -ny;
    }
    return [{ s, nx, ny, outdoor: !!room?.outdoor, door, roofed: !!room?.outdoor && !!room.roofed, rail: (room?.outdoor && room.railingHeight) || 0 }];
  });
  grids.set(floor, g);
  return g;
}

/** The neighbours of cell k with how much light gets through to each: calls fn(k2, pass, diagonal). */
export function neighbours(g: LightGrid, k: number, fn: (cell: number, pass: number, diagonal: number) => void) {
  const i = k % g.w;
  const j = (k - i) / g.w;
  MOVES.forEach(([di, dj], m) => {
    const i2 = i + di;
    const j2 = j + dj;
    if (i2 >= 0 && i2 < g.w && j2 < g.h) fn(j2 * g.w + i2, g.pass[k * 4 + m]!, di && dj);
    const i3 = i - di;
    const j3 = j - dj;
    if (i3 >= 0 && i3 < g.w && j3 >= 0) {
      const k3 = j3 * g.w + i3;
      fn(k3, g.pass[k3 * 4 + m]!, di && dj);
    }
  });
}
