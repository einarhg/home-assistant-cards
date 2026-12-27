// The rays of the sun or the moon on the floor. They are traced back from each spot to the window they come through, so they also carry on
// through doorways. A new position is traced again (several ms).
//
// Outdoor rooms get sunlight over their open sides rather than through windows; windowless rooms get no sun or moon. A door to an outdoor
// room is of glass: light falls in from the threshold on, and as far as through a window. The railing of a balcony and the edge of its
// roof stand in the sun for its floor and for the rooms behind it.
//
// A low sun passes over the floor and shines on the walls at the back. They throw it back: most of it on the floor in front of them, and some all
// around, so the whole room gets lighter.

import { areaOf, fillOf } from './bounce.ts';
import { EXPOSED, inPieces, litBy, shared } from './faces.ts';
import { centre, cross, hitBefore, hitBesides } from './light-grid.ts';
import type { LightGrid, Segment } from './light-grid.ts';
import { spread } from './lightmap.ts';
import type { Point } from '../../home/plan.ts';

/** `sharp`: draws the windows on the floor, with their posts. */
interface Sun { sx: number; sy: number; el: number; k: number; sharp?: boolean }

/** How high the roof of a balcony is, and the walls of the home, in metres, and from how low to how high a window goes. */
export const STOREY = 2.5, HEAD = 2.1, SILL = 0.5;
/** How much light a wall in the sun throws back, beside what the sun is on the floor. */
const WALL = 1.5;
/** How much of that the other walls and the ceiling throw on, in a room with as much wall in the sun as it has floor. */
const AROUND = 0.2;
/** Less than this from a wall, or in a room, can't be seen. Under clouds nothing has to be worked out. */
const FAINT = { wall: 0.05, room: 0.002 };
/** How wide the shadow of a post between two panes is, in metres. */
const POST = 0.13;

/** Two cells side by side that differ by more have an edge of the sun between them. */
const EDGE = 0.04;
/** The spots in a cell that are looked at there, as shares of its size from its middle. No two are in one row or column, so four do the work of more. */
const PARTS = [[-1 / 8, -3 / 8], [3 / 8, -1 / 8], [-3 / 8, 1 / 8], [1 / 8, 3 / 8]] as const;

/** Whether a ray comes in where a window has a post. */
const onPost = (g: LightGrid, x: number, y: number) => g.posts.some((post) => Math.hypot(post[0] - x, post[1] - y) < (POST * g.unitsPerMetre) / 2);

/** The way of the rays: which opening they come through to a place, and whether anything stands in between. */
function raysOf(g: LightGrid, sun: Sun, cloths: Segment[]) {
  const strength = g.openings.map((o) => {
    const f = sun.sx * o.nx + sun.sy * o.ny;
    return f <= 0.05 ? 0 : Math.min(1, sun.k * (0.4 + 0.6 * f) * (o.outdoor ? 0.6 : 1));
  });
  // Across the whole plan: a wall stops the sun however far away it is
  const reach = Math.hypot(g.w, g.h) * g.cell;
  const towards = ([px, py]: Point) => [px + sun.sx * reach, py + sun.sy * reach] as const;
  /** The nearest opening facing the sun, and where on the way it is. From the balcony only its open sides: a window is the house. */
  const opening = ([px, py]: Point, outside: boolean) => {
    const [qx, qy] = towards([px, py]);
    let nearest = 2;
    let o = -1;
    for (let n = 0; n < g.openings.length; n++) {
      if (!strength[n] || (outside && !g.openings[n]!.outdoor)) continue;
      const t = cross(px, py, qx, qy, g.openings[n]!.s);
      if (t >= 0 && t < nearest) {
        nearest = t;
        o = n;
      }
    }
    return [o, nearest] as const;
  };
  /**
   * Whether a curtain is in the way, or a wall or a closet (also beyond the opening, e.g. the balcony's side wall in front of a window onto it), or from the
   * balcony a window.
   */
  const stopped = ([px, py]: Point, at: number, outside: boolean) => {
    const [qx, qy] = towards([px, py]);
    return hitBefore(cloths, px, py, qx, qy, at) || hitBesides(g.solid, px, py, qx, qy, at) || (outside && hitBefore(g.windows, px, py, qx, qy, at));
  };
  return { strength, reach, towards, opening, stopped, edges: g.openings.filter(({ rail, roofed }) => rail || roofed) };
}

/**
 * What the walls and closets that the sun shines on throw back, onto the floor and all around. On its way in the sun sinks: a wall has it between the shadow of
 * the window's sill or of a railing, and that of the top of the window or of a roof.
 */
function fromWalls(g: LightGrid, sun: Sun, { strength, reach, towards, opening, stopped, edges }: ReturnType<typeof raysOf>) {
  const light = new Float32Array(g.w * g.h), inSun = Array.from(g.outdoor, () => 0);
  const flat = Math.cos((sun.el * Math.PI) / 180), sinks = Math.tan((Math.max(sun.el, 1) * Math.PI) / 180);
  for (const side of g.solid) for (const { a, b } of inPieces(side, g.unitsPerMetre)) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let [nx, ny] = [(b[1] - a[1]) / length, (a[0] - b[0]) / length];
    // Of its two sides the one that the sun is on
    if (nx * sun.sx + ny * sun.sy < 0) [nx, ny] = [-nx, -ny];
    const at: Point = [(a[0] + b[0]) / 2 + nx, (a[1] + b[1]) / 2 + ny];
    const i = Math.floor((at[0] + nx * g.cell - g.x) / g.cell), j = Math.floor((at[1] + ny * g.cell - g.y) / g.cell);
    const room = g.room[j * g.w + i] ?? -1;
    if (i < 0 || i >= g.w || room < 0 || g.outdoor[room] || g.dark[room]) continue;
    const [o, away] = opening(at, false);
    if (o < 0 || g.openings[o]!.outdoor || stopped(at, away, false)) continue;
    /** How far the sun has sunk since then, in metres. */
    const sunk = (way: number) => (way * reach * sinks) / g.unitsPerMetre;
    let [from, to] = [g.openings[o]!.door ? 0 : Math.max(0, SILL - sunk(away)), HEAD - sunk(away)];
    for (const { s, rail, roofed } of edges) {
      const way = cross(...at, ...towards(at), s);
      if (way < 0) continue;
      from = Math.max(from, rail - sunk(way));
      if (roofed) to = Math.min(to, STOREY - sunk(way));
    }
    const metre = g.unitsPerMetre, strong = WALL * strength[o]! * flat * (nx * sun.sx + ny * sun.sy);
    if (from >= to || strong < FAINT.wall) continue;
    inSun[room]! += (strong * (to - from) * length) / metre;
    for (const [cell, much] of litBy(g, { a, b, nx: -nx, ny: -ny, top: to }, strong, (far) => [(from * metre) / far, (to * metre) / far])) light[cell]! += much;
  }
  const all = spread(g, shared(g, light), 4);
  inSun.forEach((wall, room) => {
    if (AROUND * wall < FAINT.room * areaOf(g, room)) return;
    const share = fillOf(g, room), much = (AROUND * wall) / areaOf(g, room);
    share.forEach((part, cell) => { all[cell]! += much * part; });
  });
  return all;
}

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
  const L1w = Math.min(L2w * 0.15, (SILL / tn) * g.unitsPerMetre);
  // As far from its edge as the sun gets in under a roof, and as long as the shadow of the home on what is open to the sky
  const under = (STOREY / tn) * g.unitsPerMetre;
  // How far in the sun gets is up to L1 and L2
  const rays = raysOf(g, sun, cloths), { strength, reach, edges } = rays;
  const direct = new Float32Array(N), { sharp } = sun;
  /** On what lies open to the sky. */
  const sky = Math.min(1, sun.k * 0.6);
  /** What a spot in cell k gets, to the side of the middle of that cell. */
  const at = (k: number, right = 0, down = 0) => {
    const outside = g.outdoor[g.room[k]!] === 1;
    const i = k % g.w;
    const [x, y] = centre(g, i, (k - i) / g.w), px = x + right, py = y + down;
    const spot: Point = [px, py], [qx, qy] = rays.towards(spot), [o, tOpen] = rays.opening(spot, outside);
    // The sun comes in over the railing of a balcony, and below the edge of its roof: the floor, windows and doors behind them alike
    if (edges.some((edge) => {
      const away = cross(px, py, qx, qy, edge.s) * reach;
      return away >= 0 && (away < (edge.rail / tn) * g.unitsPerMetre || (edge.roofed && away > under));
    })) return 0;
    if (outside && !g.roofed[g.room[k]!]) {
      // Open to the sky: only a wall that is near enough stands in the sun
      const near = under / reach;
      return sky && !hitBefore(g.walls, px, py, qx, qy, near) && !hitBefore(g.windows, px, py, qx, qy, near) ? sky : 0;
    }
    if (o < 0) return 0;
    const t = tOpen * reach;
    const bal = g.openings[o]!.outdoor;
    const L1 = bal ? 0 : L1w;
    const L2 = bal ? under : L2w;
    // Below its sill a window is wall, and a door is glass
    if ((t < L1 && !g.openings[o]!.door) || t > L2 || rays.stopped(spot, tOpen, outside)) return 0;
    const s = Math.max(0, t - L1) / (L2 - L1 || 1);
    if (sharp) return strength[o]! * (onPost(g, px + sun.sx * t, py + sun.sy * t) ? 0.35 : 1);
    return strength[o]! * (s < 0.55 ? 1 - (0.4 * s) / 0.55 : 0.6 * (1 - (s - 0.55) / 0.45));
  };
  const sunny = (k: number) => g.room[k]! >= 0 && !g.dark[g.room[k]!] && g.closet[k]! < 0;
  const middles = new Float32Array(N);
  for (let k = 0; k < N; k++) if (sunny(k)) middles[k] = at(k);
  // A cell at the edge of the sun is partly in it. A few spots in it say how much, so that no steps show along a slanted edge
  for (let k = 0; k < N; k++) {
    const differs = (other: number) => other >= 0 && other < N && sunny(other) && Math.abs(middles[other]! - middles[k]!) > EDGE;
    const edge = sunny(k) && (differs(k - 1) || differs(k + 1) || differs(k - g.w) || differs(k + g.w));
    direct[k] = edge ? PARTS.reduce((sum, [right, down]) => sum + at(k, right * g.cell, down * g.cell), 0) / PARTS.length : middles[k]!;
  }
  const soft = spread(g, direct, sharp ? 1 : 4);
  const reflected = spread(g, soft, 14);
  const thrown = fromWalls(g, sun, rays), out = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    if (g.room[k]! >= 0 && !g.dark[g.room[k]!]) out[k] = 1 - (1 - soft[k]!) * (1 - 0.35 * reflected[k]!) * Math.exp(-EXPOSED * thrown[k]!);
  }
  return out;
}
