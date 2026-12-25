// What people sit on.

import { around, disc, draw, fit, path, paths, rect, rounded, row } from './pen.ts';
import type { Draw } from './pen.ts';

/** How deep the back of a sofa is with its cushions, and how much of that is behind them, in centimetres. */
const BACK = 33, FRAME = 8;

/** The back cushions of a sofa, one for each seat. */
const backCushions = (seats: ReturnType<typeof row>, top: number, back: number, cm: number) =>
  draw('soft', ...seats.map(([x, each]) => rect(x + cm, top + FRAME * cm, each - 2 * cm, back - FRAME * cm, 9 * cm)));

export const sofa: Draw = (w, h, cm) => {
  const [left, top] = [-w / 2, -h / 2], arm = Math.min(20 * cm, w * 0.13), back = Math.min(BACK * cm, h * 0.36);
  const seats = row(fit(w - 2 * arm, 80 * cm), left + arm, w - 2 * arm, cm);
  return {
    body: rect(left, top, w, h, 9 * cm),
    parts: [
      draw('pad', rect(left, top, arm, h, 8 * cm), rect(w / 2 - arm, top, arm, h, 8 * cm)),
      draw('soft', ...seats.map(([x, each]) => rect(x, top + back - 2 * cm, each, h - back, 7 * cm))),
      backCushions(seats, top, back, cm),
    ].join(''),
  };
};

/** The cushion of the chaise longue goes round the end of the armrest. */
export const chaiseSofa: Draw = (w, h, cm) => {
  const [left, top, right, bottom] = [-w / 2, -h / 2, w / 2, h / 2];
  const arm = Math.min(25 * cm, w * 0.12), depth = Math.min(108 * cm, h * 0.62), back = Math.min(BACK * cm, depth * 0.36);
  const inner = right - Math.min(108 * cm, w * 0.42), front = top + depth, seat = top + back - 2 * cm;
  const seats = row(fit(inner - left - arm, 90 * cm), left + arm, inner - left - arm, cm);
  const [x, end] = [inner + cm, right - arm - cm];
  return {
    body: rounded([[left, top], [right, top], [right, bottom], [inner, bottom], [inner, front, cm], [left, front]], 8 * cm),
    parts: [
      draw('pad', rect(left, top, arm, depth, 8 * cm), rect(right - arm, top, arm, depth, 8 * cm)),
      draw('soft', ...seats.map(([at, each]) => rect(at, seat, each, front - seat - cm, 7 * cm))),
      draw('soft', rounded([
        [x, seat], [end, seat], [end, front + cm, 3 * cm], [right - cm, front + cm], [right - cm, bottom - cm], [x, bottom - cm],
      ], 8 * cm)),
      backCushions([...seats, [x, end - inner]], top, back, cm),
    ].join(''),
  };
};

export const armchair: Draw = (w, h, cm) => {
  const [left, top, right] = [-w / 2, -h / 2, w / 2], arm = Math.min(16 * cm, w * 0.2), back = top + h * 0.24, end = h / 2 - 4 * cm;
  return {
    body: rect(left, top, w, h, w * 0.18),
    parts: [
      draw('soft', rect(left + arm + cm, back, w - 2 * arm - 2 * cm, h / 2 - back - cm, 8 * cm)),
      draw('pad', rounded([
        [left, end], [left, top, w * 0.2], [right, top, w * 0.2], [right, end],
        [right - arm, end], [right - arm, back, 6 * cm], [left + arm, back, 6 * cm], [left + arm, end],
      ], arm / 2)),
    ].join(''),
  };
};

export const chair: Draw = (w, h) => {
  /** Wider in front. `part` is how much of the chair it is, from the middle. */
  const seat = (part: number) => rounded([
    [-w * part * 0.84, -h * part * 0.72], [w * part * 0.84, -h * part * 0.72], [w * part, h * part], [-w * part, h * part],
  ], w * part * 0.36);
  return { body: seat(0.5), parts: draw('soft', seat(0.39)) + draw('rod', path`M${-w * 0.42} ${-h * 0.36}Q0 ${-h * 0.58} ${w * 0.42} ${-h * 0.36}`) };
};

export const stool: Draw = (w, h) => ({ body: disc(0, 0, w / 2, h / 2), parts: draw('soft', disc(0, 0, w * 0.4, h * 0.4)) });

/** With armrests, on five feet with castors. */
export const officeChair: Draw = (w, h) => {
  const s = Math.min(w, h) / 60, feet = [36, 108, 180, 252, 324];
  const legs = feet.map((turn) => {
    const [ax, ay] = around(turn, 17 * s), [bx, by] = around(turn, 24 * s);
    return path`M${ax} ${ay}L${bx} ${by}`;
  });
  return {
    body: rect(-18 * s, -18 * s, 36 * s, 36 * s, 11 * s),
    parts: [
      draw('thin', paths(legs), ...feet.map((turn) => disc(...around(turn, 27 * s), 3 * s))),
      draw('soft', rect(-15 * s, -11 * s, 30 * s, 28 * s, 10 * s)),
      draw('pad', ...[-22, 16].map((x) => rect(x * s, -9 * s, 6 * s, 21 * s, 3 * s))),
      draw('pad', path`M${-17 * s} ${-13 * s}Q0 ${-27 * s} ${17 * s} ${-13 * s}Q${18 * s} ${-9 * s} ${14 * s} ${-9 * s}Q0 ${-18 * s} ${-14 * s} ${-9 * s}
        Q${-18 * s} ${-9 * s} ${-17 * s} ${-13 * s}Z`),
    ].join(''),
  };
};
