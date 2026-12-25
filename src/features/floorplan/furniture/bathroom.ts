// What a bathroom has. Its washbasin is in kitchen.ts, beside the sink.

import { box, disc, draw, path, paths, rect, rounded } from './pen.ts';
import type { Draw, Shape } from './pen.ts';

export const toilet: Draw = (w, h, cm) => {
  const [rx, ry] = [w * 0.46, h * 0.37], y = h / 2 - ry, cistern = h * 0.28;
  return {
    body: paths([box(-w / 2, -h / 2, w, cistern, 3 * cm), path`M${-rx} ${y}a${rx} ${ry} 0 1 1 ${2 * rx} 0a${rx} ${ry} 0 1 1 ${-2 * rx} 0Z`]),
    parts: [
      draw('soft', disc(0, y, rx, ry)), draw('hollow', disc(0, y + 2 * cm, rx * 0.64, ry * 0.66)),
      draw('pad', rect(-w / 2, -h / 2, w, cistern, 3 * cm)), draw('thin', disc(0, cistern / 2 - h / 2, 2.4 * cm)),
    ].join(''),
  };
};

/** How far a line of tiles runs that starts `from` along one side, `size` long, towards the glass on the `other` side. */
type Reach = (from: number, size: number, other: number) => number;
/** Tiles, a drain and a shower head on the wall at the back, behind glass. */
function showerParts(w: number, h: number, cm: number, head: number, glass: Shape, reach: Reach = (_from, _size, other) => other) {
  const [left, top] = [-w / 2, -h / 2], [x, y] = [head, top + 20 * cm];
  const each = (size: number, line: (at: number) => Shape) => Array.from({ length: Math.ceil(size / (15 * cm)) - 1 }, (_, i) => line((i + 1) * 15 * cm));
  return [
    draw('fine', paths([
      ...each(w, (at) => path`M${left + at} ${top}V${top + reach(at, w, h)}`), ...each(h, (at) => path`M${left} ${top + at}H${left + reach(at, h, w)}`),
    ])),
    draw('rod', path`M${x} ${top}V${y}`), draw('pad', disc(x, y, 11 * cm)), draw('thin', disc(x, y, 6 * cm)),
    draw('hollow', rect(-5 * cm, 0, 10 * cm, 10 * cm, cm)), draw('glass', glass),
  ].join('');
}
export const shower: Draw = (w, h, cm) => ({
  body: rect(-w / 2, -h / 2, w, h, 2 * cm),
  parts: showerParts(w, h, cm, 0, path`M${-w / 2} ${h / 2}H${w / 2}`),
});
/** With a round front. */
export const cornerShower: Draw = (w, h, cm) => {
  const [right, bottom] = [w / 2, h / 2], r = Math.min(right, bottom);
  return {
    body: path`M${-right} ${-bottom}H${right}V${bottom - r}A${r} ${r} 0 0 1 ${right - r} ${bottom}H${-right}Z`,
    parts: showerParts(w, h, cm, 20 * cm - right, path`M${-right} ${bottom}H${right - r}A${r} ${r} 0 0 0 ${right} ${bottom - r}V${-bottom}`,
      (from, size, other) => other - r + Math.sqrt(r * r - Math.max(0, from - size + r) ** 2)),
  };
};

/** Round at the end where the head goes. */
export const bath: Draw = (w, h, cm) => {
  const [left, top, right, bottom] = [-w / 2, -h / 2, w / 2, h / 2], rim = rect(left, top, w, h, 5 * cm), wall = 6 * cm, taps = left + 5 * cm;
  return {
    body: rim,
    parts: [
      draw('top', rim),
      draw('hollow', rounded([
        [left + 10 * cm, top + wall, 8 * cm], [right - wall, top + wall], [right - wall, bottom - wall], [left + 10 * cm, bottom - wall, 8 * cm],
      ], h * 0.4)),
      draw('thin', disc(left + 26 * cm, 0, 3 * cm)), draw('rod', path`M${taps} 0h${12 * cm}`), draw('knob', ...[-8, 8].map((y) => disc(taps, y * cm, 2 * cm))),
    ].join(''),
  };
};
