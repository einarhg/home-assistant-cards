// What changes on a floor when somebody moves a corner, a wall or a door. A corner that several rooms share stays shared, and a wall takes
// along what is on it. Everything here gives new settings back, and leaves the old ones as they are.

import { distance, inside, pieces } from '../../../home/plan.ts';
import type { Line, Point } from '../../../home/plan.ts';
import type { FloorSettings } from '../../../home/settings.ts';

export type Opening = NonNullable<FloorSettings['openings']>[number];

/** Places are kept on a grid of so many units, about 6 cm: a finger is no more exact than that. */
const GRID = 5;
/** So near to the line of another corner, a corner goes onto it. */
const ALIGNS = 9;

const tidy = (n: number) => Number(n.toFixed(1));
export const add = ([x, y]: Point, [dx, dy]: Point): Point => [tidy(x + dx), tidy(y + dy)];
export const lengthOf = ([[x1, y1], [x2, y2]]: Line) => Math.hypot(x2 - x1, y2 - y1);
export const middle = ([[x1, y1], [x2, y2]]: Line): Point => [(x1 + x2) / 2, (y1 + y2) / 2];
const isSame = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1;
/** The sides of an outline, back to where it starts. */
export const sidesOf = (outline: readonly Point[]): Line[] => outline.map((p, i) => [p, outline[(i + 1) % outline.length]!]);

/** A place on the grid, or in line with one of the others. */
export function snap([x, y]: Point, others: readonly Point[] = []): Point {
  const near = (value: number, axis: 0 | 1) => {
    const [best] = others.map((one) => one[axis]).filter((at) => Math.abs(at - value) < ALIGNS).sort((a, b) => Math.abs(a - value) - Math.abs(b - value));
    return best ?? Math.round(value / GRID) * GRID;
  };
  return [near(x, 0), near(y, 1)];
}

const wallsOf = ({ walls: { outer, inner = [], railing = [] } }: FloorSettings) => [...outer, ...inner, ...railing];
/** Every corner of the walls and the rooms. */
export const cornersOf = (floor: FloorSettings): Point[] => [...wallsOf(floor).flat(), ...Object.values(floor.rooms).flatMap(({ outline }) => outline)];

/** A floor with all that stands in its walls and corners somewhere else. */
function withPoints(floor: FloorSettings, move: (p: Point) => Point): FloorSettings {
  const all = (lines: readonly (readonly Point[])[]) => lines.map((line) => line.map(move));
  const { walls: { outer, inner, railing }, openings, rooms } = floor;
  return {
    ...floor,
    walls: { outer: all(outer), ...(inner && { inner: all(inner) }), ...(railing && { railing: all(railing) }) },
    ...(openings && { openings: openings.map((one) => ({ ...one, from: move(one.from), to: move(one.to),
      ...(one.posts && { posts: one.posts.map(move) }) })) }),
    rooms: Object.fromEntries(Object.entries(rooms).map(([id, room]) => [id, { ...room, outline: room.outline.map(move) }])),
  };
}
export const moveCorner = (floor: FloorSettings, from: Point, to: Point) => withPoints(floor, (p) => (isSame(p, from) ? to : p));

/** The whole straight wall that a piece belongs to: the walls and the sides of rooms that go on in one line. */
function runOf(floor: FloorSettings, [a, b]: Line): Line {
  const long = lengthOf([a, b]) || 1, [ux, uy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const along = ([x, y]: Point) => (x - a[0]) * ux + (y - a[1]) * uy, off = ([x, y]: Point) => Math.abs((x - a[0]) * uy - (y - a[1]) * ux);
  const parts = [...pieces(wallsOf(floor)), ...Object.values(floor.rooms).flatMap(({ outline }) => sidesOf(outline))]
    .filter((line) => line.every((p) => off(p) < 1)).map(([p, q]) => [along(p), along(q)].sort((s, t) => s - t) as [number, number]);
  let [from, to] = [0, long];
  for (let grew = true; grew;) {
    const next = parts.filter(([s, t]) => s < to + 1 && t > from - 1);
    const [low, high] = [Math.min(from, ...next.map(([s]) => s)), Math.max(to, ...next.map(([, t]) => t))];
    grew = low < from - 0.01 || high > to + 0.01;
    [from, to] = [low, high];
  }
  return [[a[0] + ux * from, a[1] + uy * from], [a[0] + ux * to, a[1] + uy * to]];
}
/** What of a movement goes straight away from a wall, on the grid. */
export function across([a, b]: Line, [dx, dy]: Point): Point {
  const long = lengthOf([a, b]) || 1, [nx, ny] = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
  const far = Math.round((dx * nx + dy * ny) / GRID) * GRID;
  return [tidy(nx * far), tidy(ny * far)];
}
/** A wall somewhere else, with the rooms on both sides of it, the walls that end at it, and the doors and windows in it. */
export function moveWall(floor: FloorSettings, wall: Line, by: Point) {
  const run = runOf(floor, wall);
  return withPoints(floor, (p) => (distance(p, run) < 1 ? add(p, by) : p));
}

/** A piece of wall, cut where other walls meet it: a window belongs to one room. */
function partsOf(wall: Line, corners: readonly Point[]): Line[] {
  const [[x, y]] = wall, far = (p: Point) => Math.hypot(p[0] - x, p[1] - y);
  const on = [...wall, ...corners.filter((p) => distance(p, wall) < 1)].sort((a, b) => far(a) - far(b));
  return on.slice(1).map((p, i): Line => [on[i]!, p]).filter((line) => lengthOf(line) >= 1);
}
/** The piece of wall that is nearest to a place, among those as long as `least`. */
function nearest(floor: FloorSettings, at: Point, least: number) {
  const walls = pieces(wallsOf(floor)), corners = cornersOf(floor);
  const long = (all: Line[]) => all.filter((wall) => lengthOf(wall) >= least - 0.5).sort((a, b) => distance(at, a) - distance(at, b))[0];
  return long(walls.flatMap((wall) => partsOf(wall, corners))) ?? long(walls);
}
const placed = (opening: Opening, from: Point, to: Point): Opening => {
  const { posts, ...one } = opening;
  return { ...one, from, to, ...(posts && { posts: postsOf([from, to], posts.length) }) };
};
/** As many posts, so that all panes are as wide as each other. */
export const postsOf = ([[x1, y1], [x2, y2]]: Line, count: number): Point[] =>
  Array.from({ length: count }, (_, i) => (i + 1) / (count + 1)).map((t) => [tidy(x1 + (x2 - x1) * t), tidy(y1 + (y2 - y1) * t)]);

/** A door or a window on the wall that is nearest to a place, as wide as it was, and seen from the same side. */
export function slide(floor: FloorSettings, opening: Opening, to: Point): Opening {
  const wide = lengthOf([opening.from, opening.to]), wall = nearest(floor, to, wide);
  if (!wall) return opening;
  const [a, b] = wall, long = lengthOf(wall), [ux, uy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const along = Math.round(((to[0] - a[0]) * ux + (to[1] - a[1]) * uy - wide / 2) / GRID) * GRID, start = Math.max(0, Math.min(long - wide, along));
  const at = (t: number): Point => [tidy(a[0] + ux * t), tidy(a[1] + uy * t)];
  const same = (opening.to[0] - opening.from[0]) * ux + (opening.to[1] - opening.from[1]) * uy >= 0;
  return same ? placed(opening, at(start), at(start + wide)) : placed(opening, at(start + wide), at(start));
}
/** Another width, round the same middle. */
export function widen(opening: Opening, wide: number): Opening {
  const { from, to } = opening, long = lengthOf([from, to]) || 1, [mx, my] = middle([from, to]);
  const [ux, uy] = [(to[0] - from[0]) / long * wide / 2, (to[1] - from[1]) / long * wide / 2];
  return placed(opening, [tidy(mx - ux), tidy(my - uy)], [tidy(mx + ux), tidy(my + uy)]);
}

export const roomAt = (floor: FloorSettings, at: Point) => Object.entries(floor.rooms).find(([, { outline }]) => inside(at, outline))?.[0];

/** The smallest box round these places. */
const boxOf = (points: readonly Point[]) => {
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
};
/** The width and the depth of a room, from corner to corner. */
export function sizeOf(outline: readonly Point[]) {
  const { left, top, right, bottom } = boxOf(outline);
  return [right - left, bottom - top] as const;
}

/** A place in a room that is free: away from its walls and from what is there, and else in the middle. */
export function freeSpot(outline: readonly Point[], taken: readonly Point[]): Point {
  const { left, top, right, bottom } = boxOf(outline), centre: Point = [(left + right) / 2, (top + bottom) / 2], sides = sidesOf(outline);
  let best = centre, most = -Infinity;
  for (let x = left + 10; x < right; x += 20) for (let y = top + 10; y < bottom; y += 20) {
    if (!inside([x, y], outline)) continue;
    const free = Math.min(75, ...taken.map((p) => Math.hypot(p[0] - x, p[1] - y))), wall = Math.min(35, ...sides.map((side) => distance([x, y], side)));
    const score = free + wall - Math.hypot(centre[0] - x, centre[1] - y) / 20;
    if (score > most) [best, most] = [[x, y], score];
  }
  return snap(best);
}

/** Room for the walls to be drawn, on every side. */
const MARGIN = 40;
/** The part of the plan that shows, so that all walls are in it. */
export function fitView(floor: FloorSettings): FloorSettings {
  const corners = cornersOf(floor);
  if (!corners.length) return floor;
  const { left, top, right, bottom } = boxOf(corners);
  return { ...floor, view: [left - MARGIN, top - MARGIN, right - left + 2 * MARGIN, bottom - top + 2 * MARGIN] };
}
/** The same, but it only grows: while somebody drags a wall out, the plan doesn't jump. */
export function growView(floor: FloorSettings): FloorSettings {
  const { view: [x, y, w, h] } = fitView(floor), [ox, oy, ow, oh] = floor.view;
  if (x >= ox && y >= oy && x + w <= ox + ow && y + h <= oy + oh) return floor;
  const [left, top] = [Math.min(x, ox), Math.min(y, oy)];
  return { ...floor, view: [left, top, Math.max(x + w, ox + ow) - left, Math.max(y + h, oy + oh) - top] };
}

/** A room of 3 by 3 metres, or `size`, beside what is drawn already, or in the corner of an empty floor. */
export function newOutline(floor: FloorSettings, unitsPerMetre: number, [w, h] = [3, 3]): Point[] {
  const { left, top, right } = boxOf(cornersOf(floor).length ? cornersOf(floor) : [[40, 40]]);
  const taken = Object.values(floor.rooms).map(({ outline }) => outline);
  // Inside the outer walls first, where no room is yet.
  const free = !taken.some((outline) => inside([left + 20, top + 20], outline)) && floor.walls.outer.length > 0;
  const [x, y] = snap([free ? left : right, top]), [dx, dy] = [Math.round(w! * unitsPerMetre), Math.round(h! * unitsPerMetre)];
  return [[x, y], [x + dx, y], [x + dx, y + dy], [x, y + dy]];
}

/** The sides of a room that have no wall yet. */
export function bareSides(floor: FloorSettings, outline: readonly Point[]): Line[] {
  const walls = pieces(wallsOf(floor));
  return sidesOf(outline).filter((side) => !walls.some((wall) => side.every((p) => distance(p, wall) < 1)));
}
