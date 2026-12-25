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

/** A tray with an edge, behind glass. The shower head is over its middle, on a pipe from the wall at its back. */
const showerParts = (h: number, cm: number, tray: Shape, glass: Shape) => [
  draw('thin', tray), draw('rod', path`M0 ${-h / 2}V0`), draw('pad', disc(0, 0, 11 * cm)), draw('thin', disc(0, 0, 6 * cm)), draw('glass', glass),
].join('');
export const shower: Draw = (w, h, cm) => ({
  body: rect(-w / 2, -h / 2, w, h, 2 * cm),
  parts: showerParts(h, cm, rect(5 * cm - w / 2, 5 * cm - h / 2, w - 10 * cm, h - 10 * cm, 4 * cm), path`M${-w / 2} ${h / 2}H${w / 2}`),
});
/** With a round front. */
export const cornerShower: Draw = (w, h, cm) => {
  const [right, front] = [w / 2, h / 2], r = Math.min(right, front);
  /** Its outline, or a line that is `by` inside it. */
  const tray = (by: number) =>
    path`M${by - right} ${by - front}H${right - by}V${front - r}A${r - by} ${r - by} 0 0 1 ${right - r} ${front - by}H${by - right}Z`;
  return { body: tray(0), parts: showerParts(h, cm, tray(5 * cm), path`M${-right} ${front}H${right - r}A${r} ${r} 0 0 0 ${right} ${front - r}V${-front}`) };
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
