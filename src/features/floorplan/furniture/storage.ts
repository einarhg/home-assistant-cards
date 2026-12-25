// What things are kept in or stand on.

import { draw, fit, grain, path, paths, rect, row } from './pen.ts';
import type { Draw } from './pen.ts';

/** How deep the books are, one after another, in parts of the shelf. After some of them there is a gap. */
const BOOKS = [0.62, 0.74, 0.7, 0.66, 0.55, 0.7, 0.62, 0, 0.74];
export const shelf: Draw = (w, h, cm) => {
  const box = rect(-w / 2, -h / 2, w, h, 1.5 * cm);
  const books = row(fit(w - 4 * cm, 5 * cm), 2 * cm - w / 2, w - 4 * cm).flatMap(([x, each], i) => {
    const deep = BOOKS[i % BOOKS.length]! * h;
    return deep ? [path`M${x} ${2 * cm - h / 2}h${each}v${deep}h${-each}Z`] : [];
  });
  return { body: box, parts: draw('wood', box) + draw('fine', paths(books)) };
};

/** A sideboard, a chest of drawers or the bench under a TV. */
export const cabinet: Draw = (w, h, cm) => {
  const box = rect(-w / 2, -h / 2, w, h, 2 * cm), front = h / 2 - 4 * cm;
  const doors = row(fit(w, 60 * cm), -w / 2, w).slice(1).map(([x]) => path`M${x} ${front}V${h / 2}`);
  return {
    body: box,
    parts: draw('wood', box) + grain(-w / 2, -h / 2, w, h - 4 * cm, cm) + draw('thin', paths([path`M${-w / 2} ${front}H${w / 2}`, ...doors])),
  };
};
