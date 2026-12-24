// The fixed choices in the adjust sheet.

import type { Word } from '../../core/languages.ts';

/** Colour buttons in the adjust sheet: [hue, saturation]. */
export const SWATCHES: readonly [number, number][] = [
  [30, 92],
  [8, 90],
  [340, 80],
  [300, 65],
  [265, 75],
  [230, 85],
  [195, 85],
  [160, 70],
  [120, 70],
  [55, 90],
];

/** White buttons in the adjust sheet: [kelvin, name]; a light shows those within its range. */
export const WHITES: readonly [number, Word][] = [
  [2200, 'Candle'],
  [2700, 'Warm [light]'],
  [4000, 'Neutral'],
  [6500, 'Daylight'],
];
