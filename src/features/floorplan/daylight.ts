// The light of the whole sky in the rooms. Not the rays of the sun (lightmap.ts), but what comes in at every window, whichever way it faces:
// brightest at the window, weaker further in, around walls and through doorways.

import { veiled } from './light-grid.ts';
import type { LightGrid, Segment } from './light-grid.ts';
import { spread } from './lightmap.ts';
import { shortestWays } from './ways.ts';

/** So many metres from a window half of its light is left. */
const HALF = 2.4;
/** What walls and ceilings throw back reaches much further: this share of the light, half of it so many metres in. */
const THROWN = { share: 0.6, half: 12 };

/** This much of it a room still has with all of its curtains closed, from what comes in at the door. */
const VEILED = 0.25;

/** The ends of a straight piece. */
const ends = (s: Segment) => ('p' in s ? [s.p, s.q] as const : s.v ? [[s.c, s.a], [s.c, s.b]] as const : [[s.a, s.c], [s.b, s.c]] as const);

/**
 * How much of it reaches each cell, 0 to 1, as the plan is: neither the hour nor the weather changes that. An outdoor room has none, as it
 * shows the sky itself, and like the sun it doesn't get into a windowless one. `cloths`: curtains and blinds, as far as they are closed.
 */
export function daylight(g: LightGrid, cloths: Segment[] = []) {
  const from = new Map<number, number>();
  /** How much window each room has, and how much of it no curtain covers. */
  const windows = Array.from(g.outdoor, () => ({ all: 0, open: 0 }));
  for (const { s, nx, ny, outdoor } of g.openings) {
    if (outdoor) continue;
    const [[x1, y1], [x2, y2]] = ends(s), steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / g.cell));
    for (let n = 0; n <= steps; n++) {
      const [x, y] = [x1 + ((x2 - x1) * n) / steps, y1 + ((y2 - y1) * n) / steps];
      // Just inside the window
      const i = Math.floor((x - nx * g.cell - g.x) / g.cell), j = Math.floor((y - ny * g.cell - g.y) / g.cell);
      const cell = j * g.w + i, room = i >= 0 && j >= 0 && i < g.w && j < g.h ? windows[g.room[cell]!] : undefined;
      if (!room) continue;
      room.all++;
      if (veiled(cloths, [x, y], { nx, ny }, g.unitsPerMetre)) continue;
      room.open++;
      from.set(cell, 0);
    }
  }
  const outdoors = (cell: number) => g.outdoor[g.room[cell]!] === 1;
  // Outside it is as light as at the window, so that no dark edge comes in when the light is softened
  const light = Float32Array.from(g.room, (_, cell) => (outdoors(cell) ? 1 : 0));
  for (const [cell, [length, through]] of shortestWays(g, from, Infinity)) {
    if (outdoors(cell)) continue;
    const metres = length / g.unitsPerMetre, left = (half: number) => 1 / (1 + (metres / half) ** 2);
    const { all, open } = windows[g.room[cell]!]!, uncovered = all ? VEILED + (1 - VEILED) * (open / all) : 1;
    light[cell] = uncovered * through * ((1 - THROWN.share) * left(HALF) + THROWN.share * left(THROWN.half));
  }
  return spread(g, light, 6).map((v, cell) => (g.room[cell]! < 0 || outdoors(cell) || g.dark[g.room[cell]!] ? 0 : v));
}
