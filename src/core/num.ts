// Number helpers.

import { numberText } from './say.ts';

/** `v` kept between `lo` and `hi`. */
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** A number with one decimal ("21.5"), or "–" when there is none. */
export const oneDecimal = (v: number | null | undefined) => (v == null ? '–' : numberText((Math.round(10 * v) / 10).toFixed(1)));
