// A piece of furniture with another size or turn, by a corner of it or the handle in front of it. Its back is at the top, and it may be turned
// any way: a corner that is dragged leaves the one across where it stands.

import { turned } from '../../../home/plan.ts';
import type { Point } from '../../../home/plan.ts';

/** Where it stands, how wide and deep it is there, and its turn in degrees clockwise. */
export interface Stands { at: Point; size: Point; turn: number }
/** One of its corners: -1 is its left or its back, 1 its right or its front. */
export type Corner = readonly [across: -1 | 1, down: -1 | 1];
export const CORNERS: readonly Corner[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

/** In metres: sizes by a finger go in steps of this, a side that hardly changes stays as it was, and nothing gets smaller than `least`. */
const SIZE = { step: 0.05, stays: 0.07, least: 0.1 };
/** In degrees: this near to an eighth of a turn, it goes there. */
const NEAR = 5, EIGHTH = 45;

const tidy = (n: number) => Number(n.toFixed(1));
/** A place that is so far from its middle, seen from the piece itself, on the plan. */
export function placeOn({ at: [x, y], turn }: Stands, beside: Point): Point {
  const [dx, dy] = turned(beside, turn);
  return [tidy(x + dx), tidy(y + dy)];
}
export const cornerOf = (piece: Stands, [across, down]: Corner, away = 0) =>
  placeOn(piece, [across * (piece.size[0] / 2 + away), down * (piece.size[1] / 2 + away)]);

/** With a corner moved by so much on the plan. `exact`: by just that, not in steps. */
export function resized(piece: Stands, corner: Corner, by: Point, unitsPerMetre: number, exact: boolean): Stands {
  const moved = turned(by, -piece.turn), least = SIZE.least * unitsPerMetre, step = SIZE.step * unitsPerMetre;
  const side = (axis: 0 | 1) => {
    const was = piece.size[axis], more = moved[axis] * corner[axis];
    if (!exact && Math.abs(more) < SIZE.stays * unitsPerMetre) return was;
    // One that is smaller already stays so.
    return Math.max(Math.min(was, least), Math.round(exact ? was + more : Math.round((was + more) / step) * step));
  };
  const size: Point = [side(0), side(1)];
  const at = placeOn(piece, [corner[0] * (size[0] - piece.size[0]) / 2, corner[1] * (size[1] - piece.size[1]) / 2]);
  return { ...piece, at, size };
}

/** A whole number of degrees, from 0 to 359. */
const degrees = (turn: number) => ((Math.round(turn) % 360) + 360) % 360;
/** With its front towards a place. */
export function turnedTo({ at: [x, y], ...piece }: Stands, [toX, toY]: Point): Stands {
  const turn = Math.atan2(toY - y, toX - x) * 180 / Math.PI - 90, eighth = Math.round(turn / EIGHTH) * EIGHTH;
  return { ...piece, at: [x, y], turn: degrees(Math.abs(turn - eighth) <= NEAR ? eighth : turn) };
}
export const turnedBy = (turn = 0, by: number) => degrees(turn + by);
