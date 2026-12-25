// Finds a label's place inside its own room, whatever the room's shape is, and how large it can be there. All in pixels on the screen.

import { inside } from '../../home/plan.ts';
import type { Point } from '../../home/plan.ts';

export interface Size { w: number; h: number }
/** Something on the plan. x, y is its middle. */
export interface Placed extends Size { x: number; y: number }

/** How far a label stays from the walls. They are drawn on the outline, and half of their width is in the room. */
const OFF_WALL = 2;
/** How exactly it finds the largest size, as a part of the label's own. */
const FINE = 0.02;
/** What touches isn't in the way, also after rounding. */
const TOUCH = 1e-6;

/** Whether a line passes through a box. */
function crosses([x1, y1]: Point, [x2, y2]: Point, { x, y, w, h }: Placed) {
  const [halfW, halfH] = [w / 2 - TOUCH, h / 2 - TOUCH];
  let from = 0, to = 1;
  for (const [start, step, low, high] of [[x1, x2 - x1, x - halfW, x + halfW], [y1, y2 - y1, y - halfH, y + halfH]] as const) {
    if (!step) {
      if (start <= low || start >= high) return false;
      continue;
    }
    const [a, b] = [(low - start) / step, (high - start) / step];
    from = Math.max(from, Math.min(a, b));
    to = Math.min(to, Math.max(a, b));
  }
  return to > from;
}

/** A line as ax + by = c. */
type Line = readonly [a: number, b: number, c: number];
/** Where the middle of a box is when it touches a slanted wall, on either side of it. */
function touching([x1, y1]: Point, [x2, y2]: Point, { w, h }: Size): Line[] {
  const [a, b] = [y2 - y1, x1 - x2];
  if (!a || !b) return [];
  const c = a * x1 + b * y1, off = (Math.abs(a) * w + Math.abs(b) * h) / 2;
  return [[a, b, c - off], [a, b, c + off]];
}

/**
 * Where a label of this size is whole inside a room and clear of `others`, as near as can be to where it should be. The nearest place is that
 * one itself, or it touches something there. So it is enough to try the places that touch, instead of all of them.
 */
export function placeIn(outline: readonly Point[], size: Size, own: Point, others: readonly Placed[] = []): Point | undefined {
  const box = { w: size.w + 2 * OFF_WALL, h: size.h + 2 * OFF_WALL };
  const walls = outline.map((corner, i) => [outline[(i || outline.length) - 1]!, corner] as const);
  const isFree = ([x, y]: Point) => inside([x, y], outline)
    && !others.some((other) => Math.abs(other.x - x) < (other.w + size.w) / 2 - TOUCH && Math.abs(other.y - y) < (other.h + size.h) / 2 - TOUCH)
    && !walls.some(([from, to]) => crosses(from, to, { x, y, ...box }));
  if (isFree(own)) return own;

  const beside = (at: number, far: number) => [at - far, at + far];
  const xs = [...new Set([own[0], ...outline.flatMap(([x]) => beside(x, box.w / 2)), ...others.flatMap(({ x, w }) => beside(x, (w + size.w) / 2))])];
  const ys = [...new Set([own[1], ...outline.flatMap(([, y]) => beside(y, box.h / 2)), ...others.flatMap(({ y, h }) => beside(y, (h + size.h) / 2))])];
  const slanted = walls.flatMap(([from, to]) => touching(from, to, box));
  let best: Point | undefined, least = Infinity;
  const attempt = (x: number, y: number) => {
    const far = Math.hypot(x - own[0], y - own[1]);
    if (far < least && isFree([x, y])) [best, least] = [[x, y], far];
  };
  for (const x of xs) for (const y of ys) attempt(x, y);
  for (const [i, [a, b, c]] of slanted.entries()) {
    for (const x of xs) attempt(x, (c - a * x) / b);
    for (const y of ys) attempt((c - b * y) / a, y);
    const off = (c - a * own[0] - b * own[1]) / (a * a + b * b);
    attempt(own[0] + off * a, own[1] + off * b);
    for (const [a2, b2, c2] of slanted.slice(0, i)) {
      const turn = a * b2 - a2 * b;
      if (turn) attempt((c * b2 - c2 * b) / turn, (a * c2 - a2 * c) / turn);
    }
  }
  return best;
}

/** The largest part of its size, from `smallest` to 1, at which a label has a place in a room, with that place. */
export function largestIn(outline: readonly Point[], { w, h }: Size, own: Point, smallest: number) {
  const at = (part: number) => {
    const place = placeIn(outline, { w: w * part, h: h * part }, own);
    return place && { part, place };
  };
  const whole = at(1);
  if (whole) return whole;
  let best = at(smallest);
  for (let low = smallest, high = 1; best && high - low > FINE;) {
    const middle = (low + high) / 2, found = at(middle);
    if (found) [best, low] = [found, middle];
    else high = middle;
  }
  return best;
}
