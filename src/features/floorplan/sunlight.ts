// The rays of the sun or the moon on the floor. They are traced back from each spot to the window they come through, so they also carry on
// through doorways. A new position is traced again (several ms).
//
// Outdoor rooms get sunlight over their open sides rather than through windows; windowless rooms get no sun or moon. A door to an outdoor
// room is of glass: light falls in from the threshold on, and as far as through a window. The railing of a balcony and the edge of its
// roof stand in the sun for its floor and for the rooms behind it.
//
// A low sun passes over the floor and shines on the walls at the back. They throw it back, so the floor in front of them gets lighter.

import { EXPOSED, inPieces, litBy } from './faces.ts';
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
/** How wide the shadow of a post between two panes is, in metres. */
const POST = 0.13;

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
   * Whether a curtain is in the way, or a wall (also beyond the opening, e.g. the balcony's side wall in front of a window onto it), or from the
   * balcony a window.
   */
  const stopped = ([px, py]: Point, at: number, outside: boolean) => {
    const [qx, qy] = towards([px, py]);
    return hitBefore(cloths, px, py, qx, qy, at) || hitBesides(g.walls, px, py, qx, qy, at) || (outside && hitBefore(g.windows, px, py, qx, qy, at));
  };
  return { strength, reach, towards, opening, stopped, edges: g.openings.filter(({ rail, roofed }) => rail || roofed) };
}

/**
 * What the walls that the sun shines on throw back onto the floor. On its way in the sun sinks: a wall has it between the shadow of the window's
 * sill or of a railing, and that of the top of the window or of a roof.
 */
function fromWalls(g: LightGrid, sun: Sun, { strength, reach, towards, opening, stopped, edges }: ReturnType<typeof raysOf>) {
  const light = new Float32Array(g.w * g.h), flat = Math.cos((sun.el * Math.PI) / 180), sinks = Math.tan((Math.max(sun.el, 1) * Math.PI) / 180);
  for (const wall of g.walls) for (const { a, b } of inPieces(wall, g.unitsPerMetre)) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let [nx, ny] = [(b[1] - a[1]) / length, (a[0] - b[0]) / length];
    // Of its two sides the one that the sun is on
    if (nx * sun.sx + ny * sun.sy < 0) [nx, ny] = [-nx, -ny];
    const at: Point = [(a[0] + b[0]) / 2 + nx, (a[1] + b[1]) / 2 + ny];
    const i = Math.floor((at[0] + nx * g.cell - g.x) / g.cell), j = Math.floor((at[1] + ny * g.cell - g.y) / g.cell), room = g.room[j * g.w + i] ?? -1;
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
    const strong = WALL * strength[o]! * flat * (nx * sun.sx + ny * sun.sy);
    if (from >= to || strong < 0.01) continue;
    const metre = g.unitsPerMetre;
    for (const [cell, much] of litBy(g, { a, b, nx: -nx, ny: -ny, top: to }, strong, (far) => [(from * metre) / far, (to * metre) / far])) light[cell]! += much;
  }
  return light;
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
  for (let k = 0; k < N; k++) {
    const room = g.room[k]!;
    if (room < 0 || g.dark[room]) continue;
    const outside = g.outdoor[room] === 1;
    const i = k % g.w;
    const spot = centre(g, i, (k - i) / g.w), [px, py] = spot, [qx, qy] = rays.towards(spot), [o, tOpen] = rays.opening(spot, outside);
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
    if (rays.stopped(spot, tOpen, outside)) continue;
    const s = Math.max(0, t - L1) / (L2 - L1 || 1);
    if (sharp) direct[k] = strength[o]! * (onPost(g, px + sun.sx * t, py + sun.sy * t) ? 0.35 : 1);
    else direct[k] = strength[o]! * (s < 0.55 ? 1 - (0.4 * s) / 0.55 : 0.6 * (1 - (s - 0.55) / 0.45));
  }
  const soft = spread(g, direct, sharp ? 1 : 4);
  const reflected = spread(g, soft, 14);
  const thrown = spread(g, fromWalls(g, sun, rays), 4), out = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    if (g.room[k]! >= 0 && !g.dark[g.room[k]!]) out[k] = 1 - (1 - soft[k]!) * (1 - 0.35 * reflected[k]!) * Math.exp(-EXPOSED * thrown[k]!);
  }
  return out;
}
