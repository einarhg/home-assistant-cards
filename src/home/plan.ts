// A floor of the plan, worked out once from its settings: walls with the doors and windows cut out of them, as lines
// for the light and as SVG paths for the drawing.

import type { Point } from './rules.ts';
import type { FloorSettings } from './settings.ts';

export type { Point };
/** A straight piece of wall, window or railing. */
export type Line = readonly [from: Point, to: Point];
export interface Box { x: number; y: number; w: number; h: number }
export interface Door { id: string; leaf: string; arc: string; hinge: Point; turn: 90 | -90 }

const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
const same = (p: Point, q: Point) => near(p[0], q[0]) && near(p[1], q[1]);

/** Lines through corners, as an SVG path with the shortest commands. */
export const path = (corners: readonly (readonly Point[])[]) => corners.filter((line) => line.length > 1).map((line) =>
  line.map((p, i) => {
    const before = line[i - 1];
    return !before ? `M${p[0]} ${p[1]}` : p[1] === before[1] ? `H${p[0]}` : p[0] === before[0] ? `V${p[1]}` : `L${p[0]} ${p[1]}`;
  }).join('')).join(' ');

/** Each straight piece of lines through corners. */
export const pieces = (corners: readonly (readonly Point[])[]): Line[] =>
  corners.flatMap((line) => line.slice(1).map((p, i) => [line[i]!, p] as const));

/** How far a point is from a line. */
export function distance([x, y]: Point, [[x1, y1], [x2, y2]]: Line) {
  const dx = x2 - x1, dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
}

/** A place seen from a middle, turned round it by so many degrees clockwise. */
export function turned([x, y]: Point, degrees: number): Point {
  const [across, down] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return [x * across - y * down, x * down + y * across];
}

/** Where along a→b the point p is (0 at a, 1 at b), or null when it is off the line. */
function along(a: Point, b: Point, p: Point) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const length = Math.hypot(dx, dy);
  if (!length || Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / length > 0.5) return null;
  return ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (length * length);
}

/** The walls without their openings. A wall that already ends at a door stays as it is. */
export function cut(walls: readonly (readonly Point[])[], openings: readonly Line[]): Point[][] {
  const out: Point[][] = [];
  for (const wall of walls) {
    let line: Point[] = [];
    const add = (from: Point, to: Point) => {
      const last = line[line.length - 1];
      if (last && same(last, from)) return void line.push(to);
      if (line.length > 1) out.push(line);
      line = [from, to];
    };
    for (const [a, b] of pieces([wall])) {
      const gaps = openings.map(([p, q]) => [along(a, b, p), along(a, b, q)] as const)
        .flatMap(([s, t]) => (s == null || t == null ? [] : [[Math.max(0, Math.min(s, t)), Math.min(1, Math.max(s, t))] as const]))
        .filter(([s, t]) => t - s > 1e-6).sort((x, y) => x[0] - y[0]);
      const between = (from: number, to: number, t: number) => Number((from + (to - from) * t).toFixed(2));
      const at = (t: number): Point => t === 0 ? a : t === 1 ? b : [between(a[0], b[0], t), between(a[1], b[1], t)];
      let from = 0;
      for (const [s, t] of gaps) {
        if (s > from) add(at(from), at(s));
        from = Math.max(from, t);
      }
      if (from < 1) add(at(from), b);
    }
    if (line.length > 1) out.push(line);
  }
  return out;
}

/** A door's leaf and the arc it opens through. */
export function door(opening: NonNullable<FloorSettings['openings']>[number], index: number): Door {
  const { from, to, hinge = 'from', swing = 'left', leaf = 'closed' } = opening;
  const [h, tip] = hinge === 'from' ? [from, to] : [to, from];
  const width = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const side = swing === 'left' ? 1 : -1; // on screen y points down
  const open: Point = [
    Math.round(h[0] + (side * (to[1] - from[1]))), Math.round(h[1] - (side * (to[0] - from[0]))),
  ];
  const clockwise = (tip[0] - h[0]) * (open[1] - h[1]) - (tip[1] - h[1]) * (open[0] - h[0]) > 0;
  const r = Number(width.toFixed(1));
  return {
    id: opening.id ?? `door-${index}`,
    leaf: path([leaf === 'open' ? [h, open] : [from, to]]),
    arc: `M${tip[0]} ${tip[1]}A${r} ${r} 0 0 ${clockwise ? 1 : 0} ${open[0]} ${open[1]}`,
    hinge: h, turn: clockwise ? 90 : -90,
  };
}

/** What a floor's settings come to, apart from its rooms. */
export function geometry(floor: FloorSettings) {
  const openings = floor.openings ?? [];
  const lines = (type?: string) => openings.filter((o) => !type || o.type === type).map((o): Line => [o.from, o.to]);
  const outer = cut(floor.walls.outer, lines());
  const inner = cut(floor.walls.inner ?? [], lines());
  const windows = lines('window');
  const railing = floor.walls.railing ?? [];
  const [x, y, w, h] = floor.view;
  return {
    view: { x, y, w, h } satisfies Box,
    /** Block light, and the robot's track. */
    walls: [...pieces(outer), ...pieces(inner)],
    windows,
    /** The posts between the panes of the windows. */
    posts: openings.filter((o) => o.type === 'window').flatMap((o) => o.posts ?? []),
    /** Where one can walk through a wall. */
    doorways: openings.filter((o) => o.type !== 'window').map((o): Line => [o.from, o.to]),
    railing: pieces(railing),
    paths: { outer: path(outer), inner: path(inner), windows: path(windows), railing: path(railing) },
    doors: openings.filter((o) => o.type === 'door').map(door),
  };
}

/** The area of an outline, in square units. */
export const areaOf = (outline: readonly Point[]) =>
  Math.abs(outline.reduce((sum, [x, y], i) => {
    const [nx, ny] = outline[(i + 1) % outline.length]!;
    return sum + x * ny - nx * y;
  }, 0)) / 2;

/** Polygon points as SVG wants them. */
export const points = (outline: readonly Point[]) => outline.map((p) => p.join(',')).join(' ');

/** Whether a point is inside an outline (ray casting). */
export function inside(q: Point, outline: readonly Point[]) {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [xi, yi] = outline[i]!;
    const [xj, yj] = outline[j]!;
    if (yi > q[1] !== yj > q[1] && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
