// Tables and desks.

import { around, disc, draw, grain, path, paths, placed, rect, rounded } from './pen.ts';
import type { Draw } from './pen.ts';

export const table: Draw = (w, h, cm) => {
  const top = rect(-w / 2, -h / 2, w, h, 5 * cm);
  return { body: top, parts: draw('wood', top) + grain(-w / 2, -h / 2, w, h, cm) };
};

/** The seams of a round top: three parts that meet in the middle, turned like this. */
const SEAMS = [0, 120, 240];
/** The grain of such a part runs beside both of its seams, up to the line halfway between them. */
function sunburst(w: number, h: number, cm: number) {
  const step = 13 * cm / (Math.min(w, h) / 2), sixth = Math.PI / 3;
  /** A line beside a seam, `off` from it on one side or the other. On a circle with a radius of 1, then stretched to the table. */
  const beside = (seam: number, off: number, side: number) => {
    const [x, y] = around(seam, 1), [from, to] = [off / Math.tan(sixth), Math.sqrt(1 - off * off) - 0.06];
    const at = (far: number) => [(x * far - y * off * side) * w / 2, (y * far + x * off * side) * h / 2] as const;
    const [ax, ay] = at(from), [bx, by] = at(to);
    return to - from > 0.1 ? [path`M${ax} ${ay}L${bx} ${by}`] : [];
  };
  const offs = Array.from({ length: Math.floor(0.85 / step) }, (_, i) => (i + 1) * step);
  return draw('fine', paths(SEAMS.flatMap((seam) => offs.flatMap((off) => [...beside(seam, off, 1), ...beside(seam, off, -1)]))))
    + draw('thin', paths(SEAMS.map((seam) => { const [x, y] = around(seam, 1); return path`M0 0L${x * w / 2} ${y * h / 2}`; })));
}
/** A small one is in one piece. */
export const roundTable: Draw = (w, h, cm) => {
  const top = disc(0, 0, w / 2, h / 2);
  return { body: top, parts: draw('wood', top) + (Math.min(w, h) < 70 * cm ? draw('fine', disc(0, 0, w / 2 - 4 * cm, h / 2 - 4 * cm)) : sunburst(w, h, cm)) };
};

/** With something to read, and candles on a tray. */
export const coffeeTable: Draw = (w, h, cm) => {
  const top = rect(-w / 2, -h / 2, w, h, 10 * cm), [x, y] = [w * 0.24, -h * 0.08];
  const book = draw('pad', rect(-11 * cm, -15 * cm, 22 * cm, 30 * cm, cm)) + draw('thin', path`M${-7 * cm} ${-9 * cm}h${14 * cm}m0 ${5 * cm}h${-14 * cm}`);
  return {
    body: top,
    parts: [
      draw('wood', top), grain(-w / 2, -h / 2, w, h, cm), placed(-w * 0.2, h * 0.04, 14, book),
      draw('pad', disc(x, y, 13 * cm)), draw('knob', disc(x - 3 * cm, y + 2 * cm, 4 * cm), disc(x + 5 * cm, y - 3 * cm, 2.6 * cm)),
    ].join(''),
  };
};

/** With a mouse beside it. */
const keyboard = (cm: number) => draw('pad', rect(-21 * cm, -6.5 * cm, 42 * cm, 13 * cm, 2 * cm), rect(26 * cm, -5 * cm, 6 * cm, 10 * cm, 3 * cm))
  + draw('fine', path`M${-18 * cm} ${-2.5 * cm}h${36 * cm}m0 ${4 * cm}h${-36 * cm}`);

export const desk: Draw = (w, h, cm) => {
  const top = rect(-w / 2, -h / 2, w, h, 3 * cm), screen = 10 * cm - h / 2;
  return {
    body: top,
    parts: [
      draw('wood', top), grain(-w / 2, -h / 2, w, h, cm),
      draw('thin', rect(-12 * cm, screen - cm, 24 * cm, 13 * cm, 3 * cm)), draw('pad', rect(-31 * cm, screen, 62 * cm, 5 * cm, 2 * cm)),
      placed(-4 * cm, h * 0.2, 0, keyboard(cm)),
    ].join(''),
  };
};

/** Whoever works at it sits in the corner between its two sides. */
export const cornerDesk: Draw = (w, h, cm) => {
  const [left, top, right, bottom] = [-w / 2, -h / 2, w / 2, h / 2], deep = Math.min(80 * cm, w * 0.55, h * 0.55), cut = 10 * cm;
  const [x, y] = [right - deep, top + deep];
  const outline = rounded([[left, top], [right, top], [right, bottom], [x, bottom], [x, y + cut], [x - cut, y], [left, y]], 3 * cm);
  return {
    body: outline,
    parts: [
      draw('wood', outline), grain(left, top, w - deep, deep, cm), grain(x, y, deep, h - deep, cm), placed(x + 4 * cm, y - 4 * cm, 45, keyboard(cm)),
    ].join(''),
  };
};
