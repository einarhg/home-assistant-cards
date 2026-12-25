// Rugs, plants, and what is found in several rooms or outside.

import { around, box, disc, draw, fit, path, paths, rect, row } from './pen.ts';
import type { Draw } from './pen.ts';

/** With a border, and fringes at its short ends. */
export const rug: Draw = (w, h, cm) => {
  const [x, y, r] = [w / 2, h / 2, 2 * cm];
  const fringe = w < h ? path`M${r - x} ${-y}H${x - r}M${r - x} ${y}H${x - r}` : path`M${-x} ${r - y}V${y - r}M${x} ${r - y}V${y - r}`;
  const borders = [8, 12, 24].map((by) => rect(by * cm - x, by * cm - y, w - 2 * by * cm, h - 2 * by * cm, r));
  return { body: rect(-x, -y, w, h, r), parts: draw('fringe', fringe) + draw('fine', ...borders) };
};
export const roundRug: Draw = (w, h, cm) => ({
  body: disc(0, 0, w / 2, h / 2),
  parts: draw('fine', ...[6, 10, 28].map((by) => disc(0, 0, w / 2 - by * cm, h / 2 - by * cm))),
});

/** The leaves of a plant, from the lowest up: which way each points, and how long it is. */
const LEAVES = [[54, 25], [134, 25], [214, 25], [294, 25], [0, 34], [80, 33], [160, 34], [240, 33], [320, 34]] as const;
export const plant: Draw = (w, h) => {
  const s = Math.min(w, h) / 68;
  const leaves = LEAVES.map(([turn, long]) => {
    const [ax, ay] = around(turn, 2 * s), [bx, by] = around(turn, long * s), [mx, my] = around(turn, long / 2 * s), [sx, sy] = around(turn + 90, 9 * s);
    return path`M${ax} ${ay}Q${mx + sx} ${my + sy} ${bx} ${by}Q${mx - sx} ${my - sy} ${ax} ${ay}Z`;
  });
  const veins = LEAVES.map(([turn, long]) => {
    const [ax, ay] = around(turn, 4 * s), [bx, by] = around(turn, long * 0.85 * s);
    return path`M${ax} ${ay}L${bx} ${by}`;
  });
  return { body: disc(0, 0, 16 * s), parts: draw('soil', disc(0, 0, 12 * s)) + draw('lf', ...leaves) + draw('vn', paths(veins)) };
};

export const tv: Draw = (w, h, cm) => ({
  body: rect(-w / 2, -h / 2, w, h, 2 * cm), parts: draw('hollow', rect(cm - w / 2, h * 0.1, w - 2 * cm, h * 0.3, cm)),
});

export const speaker: Draw = (w, h, cm) => {
  const box = rect(-w / 2, -h / 2, w, h, 3 * cm);
  return { body: box, parts: draw('pad', box) + draw('thin', disc(0, -h * 0.06, w * 0.27)) + draw('hollow', rect(-w * 0.4, h * 0.34, w * 0.8, h * 0.1)) };
};

export const stairs: Draw = (w, h, cm) => {
  const [x, y, rail, tip] = [w / 2, h / 2, w / 2 - 5 * cm, -h * 0.44];
  const steps = row(fit(h, 25 * cm), -y, h).slice(1).map(([at]) => path`M${-x} ${at}H${x}`);
  return {
    body: rect(-x, -y, w, h),
    parts: draw('thin', paths([...steps, path`M${-rail} ${-y}V${y}M${rail} ${-y}V${y}`]))
      + draw('', path`M0 ${-tip}V${tip}M${-w * 0.12} ${tip + w * 0.14}L0 ${tip}L${w * 0.12} ${tip + w * 0.14}`),
  };
};

/** A gas grill with its lid closed, a shelf on each side, and its knobs in front. */
export const grill: Draw = (w, h, cm) => {
  const side = w * 0.22, wide = w - 2 * side, front = h / 2 - 14 * cm, shelves = [-w / 2, w / 2 - side];
  const slats = shelves.flatMap((x) => [0.3, 0.5, 0.7].map((at) => path`M${x + side * at} ${-h * 0.2}V${h * 0.2}`));
  return {
    body: paths([box(-wide / 2, -h / 2, wide, h, 5 * cm), ...shelves.map((x) => box(x, -h * 0.3, side, h * 0.6, 3 * cm))]),
    parts: [
      draw('top', ...shelves.map((x) => rect(x, -h * 0.3, side, h * 0.6, 3 * cm))), draw('thin', paths(slats)),
      draw('soft', rect(-wide / 2, -h / 2, wide, front + h / 2, 5 * cm)), draw('thin', disc(0, -h * 0.12, 4 * cm)),
      draw('rod', path`M${-wide * 0.32} ${front - 6 * cm}H${wide * 0.32}`), draw('pad', rect(-wide / 2, front + cm, wide, 13 * cm, 4 * cm)),
      draw('knob', ...[-0.28, 0, 0.28].map((x) => disc(x * wide, front + 7.5 * cm, 4 * cm))),
    ].join(''),
  };
};
