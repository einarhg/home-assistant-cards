// The light of the whole sky in the rooms. Not the rays of the sun (lightmap.ts), but what comes in at every window, whichever way it faces:
// brightest at the window, weaker further in, around walls and through doorways.

import type { LightGrid, Segment } from './light-grid.ts';
import { spread } from './lightmap.ts';
import { shortestWays } from './ways.ts';

/** So many metres from a window half of its light is left. */
const HALF = 2.4;
/** What walls and ceilings throw back reaches much further: this share of the light, half of it so many metres in. */
const THROWN = { share: 0.45, half: 9 };

/** The ends of a straight piece. */
const ends = (s: Segment) => ('p' in s ? [s.p, s.q] as const : s.v ? [[s.c, s.a], [s.c, s.b]] as const : [[s.a, s.c], [s.b, s.c]] as const);

/**
 * How much of it reaches each cell, 0 to 1, as the plan is: neither the hour nor the weather changes that. An outdoor room has none, as it
 * shows the sky itself, and like the sun it doesn't get into a windowless one.
 */
export function daylight(g: LightGrid) {
  const from = new Map<number, number>();
  for (const { s, nx, ny, outdoor } of g.openings) {
    if (outdoor) continue;
    const [[x1, y1], [x2, y2]] = ends(s), steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / g.cell));
    for (let n = 0; n <= steps; n++) {
      // Just inside the window
      const i = Math.floor((x1 + ((x2 - x1) * n) / steps - nx * g.cell - g.x) / g.cell);
      const j = Math.floor((y1 + ((y2 - y1) * n) / steps - ny * g.cell - g.y) / g.cell);
      const cell = j * g.w + i;
      if (i >= 0 && j >= 0 && i < g.w && j < g.h && g.room[cell]! >= 0) from.set(cell, 0);
    }
  }
  const outdoors = (cell: number) => g.outdoor[g.room[cell]!] === 1;
  // Outside it is as light as at the window, so that no dark edge comes in when the light is softened
  const light = Float32Array.from(g.room, (_, cell) => (outdoors(cell) ? 1 : 0));
  for (const [cell, [length, through]] of shortestWays(g, from, Infinity)) {
    if (outdoors(cell)) continue;
    const metres = length / g.unitsPerMetre, left = (half: number) => 1 / (1 + (metres / half) ** 2);
    light[cell] = through * ((1 - THROWN.share) * left(HALF) + THROWN.share * left(THROWN.half));
  }
  return spread(g, light, 6).map((v, cell) => (g.room[cell]! < 0 || outdoors(cell) || g.dark[g.room[cell]!] ? 0 : v));
}
