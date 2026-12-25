// Finds a label's place inside its own room, whatever the room's shape is, and how large it can be there. All in pixels on the screen.

import type { Point } from '../../home/plan.ts';
import { inside } from '../../home/plan.ts';

export interface Size { w: number; h: number }

/** How far a label stays from the walls. They are drawn on the outline, and half of their width is in the room. */
const OFF_WALL = 2;
/** How finely it looks for a place. */
const STEP = 2;
/** How exactly it finds the largest size, as a part of the label's own. */
const FINE = 0.02;

/** Whether a line passes through a box, given by its middle and size. */
function crosses([x1, y1]: Point, [x2, y2]: Point, x: number, y: number, { w, h }: Size) {
  let from = 0, to = 1;
  for (const [start, step, low, high] of [[x1, x2 - x1, x - w / 2, x + w / 2], [y1, y2 - y1, y - h / 2, y + h / 2]] as const) {
    if (!step) {
      if (start <= low || start >= high) return false;
      continue;
    }
    const [a, b] = [(low - start) / step, (high - start) / step];
    from = Math.max(from, Math.min(a, b));
    to = Math.min(to, Math.max(a, b));
  }
  return to - from > 1e-9;
}

/** Where a label of this size is whole inside a room, as near as can be to where it should be. `isTaken`: something else is there. */
export function placeIn(outline: readonly Point[], size: Size, [x, y]: Point, isTaken = (_: Point) => false): Point | undefined {
  const box = { w: size.w + 2 * OFF_WALL, h: size.h + 2 * OFF_WALL };
  const isCut = (p: Point) => outline.some((corner, i) => crosses(outline[(i || outline.length) - 1]!, corner, ...p, box));
  const isFree = (p: Point) => inside(p, outline) && !isTaken(p) && !isCut(p);
  if (isFree([x, y])) return [x, y];
  const [xs, ys] = [outline.map((p) => p[0]), outline.map((p) => p[1])];
  const ends = (all: number[], length: number) => [Math.min(...all) + length / 2, Math.max(...all) - length / 2] as const;
  const [[left, right], [top, bottom]] = [ends(xs, box.w), ends(ys, box.h)];
  /** From one end to the other, with both ends and the place it should have. */
  const along = (low: number, high: number, own: number) => (low > high + 1e-9 ? []
    : [...Array.from({ length: Math.ceil((high - low) / STEP) }, (_, i) => low + i * STEP), high, Math.max(low, Math.min(high, own))]);
  let best: Point | undefined, least = Infinity;
  for (const px of along(left, right, x)) for (const py of along(top, bottom, y)) {
    const far = Math.hypot(px - x, py - y);
    if (far < least && isFree([px, py])) [best, least] = [[px, py], far];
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
