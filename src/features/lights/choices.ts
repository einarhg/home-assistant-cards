// The fixed choices in the adjust sheet.

import type { Word } from '../../core/languages.ts';

/** Colour buttons in the adjust sheet, in the order of the rainbow: [hue, strength, name]. */
export const SWATCHES: readonly [number, number, Word][] = [
  [5, 90, 'Red'],
  [28, 92, 'Orange'],
  [52, 90, 'Yellow'],
  [120, 70, 'Green'],
  [185, 80, 'Turquoise'],
  [228, 85, 'Blue'],
  [272, 75, 'Purple'],
  [325, 75, 'Pink'],
];

/** White buttons in the adjust sheet: [kelvin, name]; a light shows those within its range. */
export const WHITES: readonly [number, Word][] = [
  [2200, 'Candle'],
  [2700, 'Warm [light]'],
  [4000, 'Neutral'],
  [6500, 'Daylight'],
];
