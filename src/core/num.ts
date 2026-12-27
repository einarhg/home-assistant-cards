// Number helpers.

import { numberText } from './say.ts';

/** `v` kept between `lo` and `hi`. */
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** A number with one decimal ("21.5"), or "–" when there is none. */
export const oneDecimal = (v: number | null | undefined) => (v == null ? '–' : numberText((Math.round(10 * v) / 10).toFixed(1)));

/** What an attribute says as a number, or `other` when it says none. */
export const numberOr = (value: unknown, other: number) => {
  const v = value == null ? NaN : parseFloat(String(value));
  return Number.isFinite(v) ? v : other;
};

/** What somebody typed as a number, with a point or a comma. Nothing when it is none. */
export function decimalNumber(text: string) {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() && Number.isFinite(n) ? n : undefined;
}

/** 0 up to `from`, 1 from `to` on, and in between without a corner. */
export function smooth(from: number, to: number, v: number) {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

/** `t` of the way from `a` (0) to `b` (1). */
export const between = (a: number, b: number, t: number) => a + (b - a) * t;
