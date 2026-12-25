// A Christmas tree from above, with parcels under it. Its lights are a lamp with `spots` on its branches.

import type { Draw } from './pen.ts';

/** A star round the middle: `points` tips at `r`, and as many dents at `dent`. */
const star = (points: number, r: number, dent: number, turn = 0) => `M${Array.from({ length: points * 2 }, (_, n) => {
  const angle = (n / points) * Math.PI + (turn * Math.PI) / 180;
  const far = n % 2 ? dent : r;
  return `${(far * Math.sin(angle)).toFixed(1)} ${(-far * Math.cos(angle)).toFixed(1)}`;
}).join('L')}Z`;
const inked = (d: string, fill: string, stroke: string) =>
  `<path fill="${fill}" stroke="${stroke}" stroke-linejoin="round" vector-effect="non-scaling-stroke" d="${d}"/>`;
/** A parcel with a ribbon round it, that lies under the edge of the tree. */
const parcel = (x: number, y: number, turn: number, w: number, h: number, colour: string) => `<g transform="translate(${x} ${y}) rotate(${turn})">
  ${inked(`M${-w / 2} ${-h / 2}h${w}v${h}h${-w}Z`, `${colour}99`, colour)}${inked(`M0 ${-h / 2}v${h}M${-w / 2} 0h${w}`, 'none', '#fff4d6')}</g>`;
/** Branches in three layers, each on top of the wider one, and a star on the top. Drawn 100 wide. */
const TREE = [
  parcel(-37, 36, 20, 22, 18, '#c2413b'), parcel(38, 35, -28, 18, 22, '#4f7fc4'), parcel(41, -33, 12, 17, 17, '#c99a3a'),
  inked(star(14, 47, 35), '#1f5a3ce6', '#5fae7d'), inked(star(12, 33, 23, 9), '#2a7048e6', '#74c290'), inked(star(10, 20, 13), '#378857e6', '#8fd6a6'),
  inked(star(5, 11, 4.6), '#ffd76a', '#fff1bf'),
].join('');

export const christmasTree: Draw = (w, h) => {
  const s = Math.min(w, h) / 100;
  return { body: `path d="${star(14, 47 * s, 35 * s)}"`, parts: `<g transform="scale(${s.toFixed(3)})">${TREE}</g>` };
};
