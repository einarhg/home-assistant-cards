// The rays of the sun or the moon on the floor. They are traced back from each spot to the window they come through, so they also carry on
// through doorways. A new position is traced again (several ms).
//
// Outdoor rooms get sunlight over their open sides rather than through windows; windowless rooms get no sun or moon. A door to an outdoor
// room is of glass: light falls in from the threshold on, and as far as through a window. The railing of a balcony and the edge of its
// roof stand in the sun for its floor and for the rooms behind it.

import { centre, cross, hitBefore, hitBesides } from './light-grid.ts';
import type { LightGrid, Segment } from './light-grid.ts';
import { spread } from './lightmap.ts';

/** `sharp`: draws the windows on the floor, with their posts. */
interface Sun { sx: number; sy: number; el: number; k: number; sharp?: boolean }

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
