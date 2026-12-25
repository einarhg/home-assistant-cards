// What a kitchen and a laundry are made of, and washbasins.

import { around, disc, draw, fit, path, paths, rect, row } from './pen.ts';
import type { Draw } from './pen.ts';

/** A worktop on cupboards, whose doors show along its front. */
export const counter: Draw = (w, h, cm) => {
  const [left, top] = [-w / 2, -h / 2];
  const doors = row(fit(w, 60 * cm), left, w).slice(1).map(([x]) => path`M${x} ${h / 2 - 7 * cm}V${h / 2}`);
  return {
    body: rect(left, top, w, h, 2 * cm),
    parts: draw('top', rect(left, top, w, h - 3 * cm, 2 * cm)) + draw('thin', paths([path`M${left} ${top + 3 * cm}H${-left}`, ...doors])),
  };
};

/** The rings of a stove: place and radius, in parts of its size. */
const RINGS = [[-0.23, -0.25, 0.17], [0.23, -0.25, 0.13], [-0.23, 0.17, 0.13], [0.23, 0.17, 0.17]] as const;
export const stove: Draw = (w, h, cm) => ({
  body: rect(-w / 2, -h / 2, w, h, 3 * cm),
  parts: [
    draw('hollow', rect(2 * cm - w / 2, 2 * cm - h / 2, w - 4 * cm, h - 4 * cm, 3 * cm)),
    draw('thin', ...RINGS.flatMap(([x, y, r]) => [1, 0.55].map((part) => disc(x * w, y * h, part * r * Math.min(w, h))))),
    draw('thin', path`M${-w * 0.18} ${h * 0.41}H${w * 0.18}`),
  ].join(''),
});

/** A tap that reaches over a basin, and the drain in it. */
const water = (from: number, reach: number, drain: number, cm: number) =>
  draw('thin', disc(0, drain, 2.6 * cm)) + draw('rod', path`M0 ${from}v${reach}`) + draw('knob', disc(0, from, 2.6 * cm));

export const sink: Draw = (w, h, cm) => {
  const rim = rect(-w / 2, -h / 2, w, h, 5 * cm), bowl = rect(4 * cm - w / 2, 10 * cm - h / 2, w - 8 * cm, h - 14 * cm, 7 * cm);
  return { body: rim, parts: draw('top', rim) + draw('hollow', bowl) + water(5.5 * cm - h / 2, h * 0.3, 5 * cm, cm) };
};

/** A washbasin on a cabinet. */
export const basin: Draw = (w, h, cm) => {
  const top = rect(-w / 2, -h / 2, w, h, 3 * cm), bowl = disc(0, h * 0.08, Math.min(w * 0.36, 27 * cm), h * 0.31);
  return { body: top, parts: draw('top', top) + draw('hollow', bowl) + water(5 * cm - h / 2, h * 0.24, h * 0.1, cm) };
};

export const fridge: Draw = (w, h, cm) => {
  const [left, top, door] = [-w / 2, -h / 2, h / 2 - 7 * cm];
  return {
    body: rect(left, top, w, h, 3 * cm),
    parts: [
      draw('top', rect(left, top, w, door - top, 2 * cm)), draw('fine', path`M${-w * 0.3} ${top + 5 * cm}H${w * 0.3}m0 ${3 * cm}H${-w * 0.3}`),
      draw('pad', rect(left, door, w, 7 * cm, 2.5 * cm)), draw('rod', path`M${w * 0.18} ${h / 2 + cm}H${w * 0.4}`),
    ].join(''),
  };
};

export const washingMachine: Draw = (w, h, cm) => {
  const [left, top] = [-w / 2, -h / 2], box = rect(left, top, w, h, 4 * cm), r = Math.min(w, h) * 0.3, y = h * 0.08;
  const ribs = [0, 120, 240].map((turn) => {
    const [ax, ay] = around(turn, r * 0.35), [bx, by] = around(turn, r * 0.66);
    return path`M${ax} ${y + ay}L${bx} ${y + by}`;
  });
  return {
    body: box,
    parts: [
      draw('top', box), draw('thin', path`M${left} ${top + 11 * cm}H${-left}`, rect(left + 3 * cm, top + 3 * cm, w * 0.3, 5 * cm, cm)),
      draw('knob', disc(w * 0.32, top + 5.5 * cm, 2.4 * cm)), draw('pad', disc(0, y, r)), draw('hollow', disc(0, y, r * 0.76)), draw('fine', paths(ribs)),
    ].join(''),
  };
};
