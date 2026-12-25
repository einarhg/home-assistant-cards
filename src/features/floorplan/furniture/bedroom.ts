// Beds, and what clothes are kept in.

import { disc, draw, fit, grain, path, paths, rect, rounded, row } from './pen.ts';
import type { Draw } from './pen.ts';

/** With a pillow for each person who fits in it, and a duvet whose edge is folded back. */
export const bed: Draw = (w, h, cm) => {
  const [left, top, right, bottom] = [-w / 2, -h / 2, w / 2, h / 2], duvet = top + 54 * cm, edge = duvet + 20 * cm;
  const pillows = row(w < 125 * cm ? 1 : 2, left + 6 * cm, w - 12 * cm, 6 * cm);
  const folds = [[left + 16 * cm, 7], [w * 0.1, -9], [right - 15 * cm, -8]] as const;
  return {
    body: rect(left, top, w, h, 6 * cm),
    parts: [
      draw('pad', rect(left, top, w, 8 * cm, 3 * cm)),
      draw('soft', ...pillows.map(([x, each]) => rect(x, top + 12 * cm, each, 40 * cm, 11 * cm))),
      draw('soft', rect(left + 2 * cm, duvet, w - 4 * cm, bottom - duvet - 2 * cm, 9 * cm)),
      draw('fine', paths(folds.map(([x, bend]) => path`M${x} ${bottom - 9 * cm}q${bend * cm} ${-28 * cm} 0 ${-55 * cm}`))),
      draw('pad', rounded([
        [left + 2 * cm, duvet], [right - 2 * cm, duvet], [right - 2 * cm, edge], [w * 0.15, edge + 2 * cm, w], [left + 2 * cm, edge - cm],
      ], 5 * cm)),
    ].join(''),
  };
};

export const nightstand: Draw = (w, h, cm) => {
  const [left, top, front] = [-w / 2, -h / 2, h / 2 - 5 * cm];
  return {
    body: rect(left, top, w, h, 3 * cm),
    parts: draw('wood', rect(left, top, w, h, 3 * cm)) + grain(left, top, w, front - top, cm)
      + draw('thin', path`M${left + 2 * cm} ${front}H${-left - 2 * cm}`) + draw('knob', disc(0, front + 2.5 * cm, 1.2 * cm)),
  };
};

/** How far the hangers on the rail lean, one after another, in centimetres. */
const LEAN = [0, 1.6, 0.6, -1.2, 0.8, -0.4, 1.8];
/** Clothes on a rail, behind doors. */
export const wardrobe: Draw = (w, h, cm) => {
  const [left, top] = [-w / 2, -h / 2], inside = w - 12 * cm;
  const clothes = row(fit(inside, 7 * cm), -inside / 2, inside).map(([x, each], i) => {
    const middle = x + each / 2, lean = LEAN[i % LEAN.length]! * cm;
    return path`M${middle - lean} ${-h * 0.38}L${middle + lean} ${h * 0.26}`;
  });
  return {
    body: rect(left, top, w, h, 2 * cm),
    parts: [
      draw('top', rect(left, top, w, h, 2 * cm)),
      draw('fine', paths(clothes)),
      draw('thin', path`M${left + 4 * cm} ${-h * 0.06}H${-left - 4 * cm}`),
      draw('pad', ...row(fit(w, 55 * cm), left, w).map(([x, each]) => rect(x, h / 2 - 5 * cm, each, 5 * cm, cm))),
    ].join(''),
  };
};
