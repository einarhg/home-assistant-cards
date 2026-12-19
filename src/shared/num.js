// Number helpers.

/** `v` kept between `lo` and `hi`. */
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** A number with one decimal ("21.5"), or "–" when there is none. */
export const oneDecimal = (v) => (v == null ? '–' : (Math.round(10 * v) / 10).toFixed(1));
