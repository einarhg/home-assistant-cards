// What looks wrong on a floor plan, for whoever draws one. Nothing here stops the cards: a plan can be odd on purpose.

import type { Floor, Home } from '../../home/home.ts';
import { distance, inside } from '../../home/plan.ts';
import type { Line, Point } from '../../home/plan.ts';
import type { FloorSettings } from '../../home/settings.ts';
import { SYMBOLS } from './furniture/index.ts';
import { centre, lightGrid, neighbours } from './light-grid.ts';

/** The area of an outline, in square units. */
export const areaOf = (outline: readonly Point[]) =>
  Math.abs(outline.reduce((sum, [x, y], i) => {
    const [nx, ny] = outline[(i + 1) % outline.length]!;
    return sum + x * ny - nx * y;
  }, 0)) / 2;

const place = ([x, y]: Point) => `[${Math.round(x)}, ${Math.round(y)}]`;

/** Overlaps, and floor inside the outer walls that no room covers, in square metres with a place to look at. */
function coverage(floor: Floor) {
  const g = lightGrid(floor);
  const square = (g.cell / g.unitsPerMetre) ** 2;
  const overlaps = new Map<string, { area: number; at: Point }>();
  const outdoors = new Uint8Array(g.w * g.h);
  const queue: number[] = [];
  for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) {
    const k = j * g.w + i;
    const at = centre(g, i, j);
    const here = floor.rooms.filter((room) => inside(at, room.outline));
    if (here.length > 1) {
      const names = here.slice(0, 2).map(({ id }) => id).join(' and ');
      overlaps.set(names, { area: (overlaps.get(names)?.area ?? 0) + square, at });
    }
    if ((i === 0 || j === 0 || i === g.w - 1 || j === g.h - 1) && !here.length) { outdoors[k] = 1; queue.push(k); }
  }
  // Walk in from the edge of the drawing: what can't be reached without crossing a wall or window is inside.
  while (queue.length) neighbours(g, queue.pop()!, (cell, pass) => {
    if (pass < 1 || outdoors[cell] || g.room[cell]! >= 0) return;
    outdoors[cell] = 1;
    queue.push(cell);
  });
  let empty = 0;
  let at: Point | undefined;
  const bare = (k: number) => !outdoors[k] && g.room[k]! < 0;
  outdoors.forEach((_, k) => {
    // Walls have no width on a plan: a strip of a cell along one is no missing room.
    if (![k - g.w - 1, k - g.w, k - g.w + 1, k - 1, k, k + 1, k + g.w - 1, k + g.w, k + g.w + 1].every(bare)) return;
    empty += square;
    at ??= centre(g, k % g.w, Math.floor(k / g.w));
  });
  return { overlaps, empty, at };
}

function floorProblems(floor: Floor, set: FloorSettings) {
  const out: string[] = [];
  const metres = (units: number) => units / floor.unitsPerMetre;
  const { overlaps, empty, at } = coverage(floor);
  for (const [names, o] of overlaps) if (o.area > 0.15) out.push(`${names} overlap by ${o.area.toFixed(1)} m², at ${place(o.at)}`);
  if (empty > 0.4 && at) out.push(`${empty.toFixed(1)} m² inside the walls belongs to no room, at ${place(at)}`);

  const walls: Line[] = [...set.walls.outer, ...(set.walls.inner ?? [])].flatMap((line) => line.slice(1).map((p, i): Line => [line[i]!, p]));
  (set.openings ?? []).forEach((o, i) => {
    const name = `${o.type} ${o.id ?? i + 1}`;
    if (!walls.some((wall) => distance(o.from, wall) < 1 && distance(o.to, wall) < 1)) out.push(`${name} is on no wall, at ${place(o.from)}`);
    const width = metres(Math.hypot(o.to[0] - o.from[0], o.to[1] - o.from[1]));
    for (const post of o.posts ?? []) if (distance(post, [o.from, o.to]) > 2) out.push(`${name} has a post that is not on it, at ${place(post)}`);
    if (o.type === 'door' && (width < 0.55 || width > 1.4)) out.push(`${name} is ${width.toFixed(2)} m wide`);
  });

  for (const room of floor.rooms) {
    const own = (what: string, p: Point) => { if (!inside(p, room.outline)) out.push(`${what} is outside ${room.id}, at ${place(p)}`); };
    own('the label', room.label);
    if (room.labelPortrait) own('the label for an upright screen', room.labelPortrait);
    for (const lamp of room.lamps) {
      own(`the lamp ${lamp.name}`, [lamp.x, lamp.y]);
      lamp.spots?.forEach((p) => own(`a bulb of ${lamp.name}`, p));
      lamp.strip?.forEach((p) => {
        // Under a wall nobody sees it, and right in the middle of one it would light both sides.
        if (walls.some((wall) => distance(p, wall) < 5)) out.push(`the strip ${lamp.name} is under a wall, at ${place(p)}`);
        else own(`the strip ${lamp.name}`, p);
      });
    }
    if (room.radiator) {
      const [x1, y1, x2, y2] = room.radiator;
      own('the radiator', [(x1 + x2) / 2, (y1 + y2) / 2]);
    }
    const size = areaOf(room.outline) / floor.unitsPerMetre ** 2;
    if (size < 0.5 || size > 200) out.push(`${room.id} is ${size.toFixed(1)} m²: is units_per_metre right?`);
  }
  for (const { symbol } of floor.furniture) if (!SYMBOLS[symbol]) out.push(`there is no symbol "${symbol}"`);
  return out;
}

export interface FloorCheck { floor: Floor; rooms: { id: string; name: string; squareMetres: number }[]; problems: string[] }

/** Every floor with the size of its rooms, to compare with the numbers on a map, and what looks wrong. */
export function checkPlan(home: Home, floors: readonly FloorSettings[]): FloorCheck[] {
  return home.floors.map((floor, i) => {
    const problems = floorProblems(floor, floors[i]!);
    for (const device of home.devices) {
      const room = floor.rooms.find(({ id }) => id === device.room?.id);
      const at = 'at' in device ? device.at : undefined;
      if (room && at && !inside(at, room.outline)) problems.push(`${device.id} is outside ${room.id}, at ${place(at)}`);
      if (at && i === 0 && device.kind === 'person') problems.push(`${device.id} has a place, but people aren't drawn on the plan`);
      if (at && !device.room && i === 0) problems.push(`${device.id} has a place but no room, so it is drawn on the first floor`);
    }
    return { floor, problems, rooms: floor.rooms.map(({ id, name, outline }) => ({ id, name, squareMetres: areaOf(outline) / floor.unitsPerMetre ** 2 })) };
  });
}
