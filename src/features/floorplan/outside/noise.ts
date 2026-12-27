// The shape of clouds: a field of hills and valleys that repeats at its edges, the same on every page. Worked out once, the first time
// something needs it.

import { between } from '../../../core/num.ts';
import type { BackgroundStyle } from '../../../home/settings.ts';

/** Cells along each side of the field. */
export const FIELD = 256;

/** Numbers from 0 to 1 that are the same every time. */
export function randoms(seed: number) {
  let last = seed;
  return () => {
    last = (last * 16807) % 2147483647;
    return last / 2147483647;
  };
}

export interface Field {
  /** How high each cell is, around 0. */
  heights: Float32Array;
  /** The share of all cells that are lower, so that what is above 0.6 covers 40%. */
  ranks: Float32Array;
}

/** Hills of several sizes, each half as wide as the ones before and a little more than half as high. `x`, `y`: from 0 to 1. */
function hills(random: () => number, sizes: number[]) {
  const lattices = sizes.map((size) => ({ size, slopes: Float32Array.from({ length: size * size * 2 }, () => random() * 2 - 1) }));
  const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x: number, y: number) => {
    let sum = 0;
    let height = 0.5;
    for (const { size, slopes } of lattices) {
      const [i, j] = [Math.floor(x * size), Math.floor(y * size)];
      const [dx, dy] = [x * size - i, y * size - j];
      const at = (n: number) => ((n % size) + size) % size;
      const corner = (a: 0 | 1, b: 0 | 1) => {
        const k = (at(j + b) * size + at(i + a)) * 2;
        return slopes[k]! * (dx - a) + slopes[k + 1]! * (dy - b);
      };
      const right = ease(dx);
      sum += height * between(between(corner(0, 0), corner(1, 0), right), between(corner(0, 1), corner(1, 1), right), ease(dy));
      height *= 0.52;
    }
    return sum;
  };
}

const fields = new Map<boolean, Field>();

/** For abstract and subtle weather, keep the broad curves and leave out the fine curls. */
export function field(style: BackgroundStyle = 'classic'): Field {
  const broad = style === 'abstract' || style === 'subtle';
  const made = fields.get(broad);
  if (made) return made;
  const random = randoms(20261225);
  const sizes = broad ? [4, 8] : [4, 8, 16, 32, 64];
  const [height, right, down] = [hills(random, sizes), hills(random, sizes), hills(random, sizes)];
  const warp = broad ? 0.045 : 0.16;
  // Pushed aside by two others, the hills get the ragged edges of clouds.
  const heights = Float32Array.from({ length: FIELD * FIELD }, (_, k) => {
    const [x, y] = [(k % FIELD) / FIELD, Math.floor(k / FIELD) / FIELD];
    return height(x + warp * right(x, y), y + warp * down(x, y));
  });
  const order = Uint32Array.from(heights, (_, k) => k).sort((a, b) => heights[a]! - heights[b]!);
  const ranks = new Float32Array(heights.length);
  order.forEach((k, place) => { ranks[k] = place / heights.length; });
  const result = { heights, ranks };
  fields.set(broad, result);
  return result;
}

/** A value of the field at any whole place: it goes on for ever. */
export const valueAt = (values: Float32Array, x: number, y: number) => values[(y & (FIELD - 1)) * FIELD + (x & (FIELD - 1))]!;
