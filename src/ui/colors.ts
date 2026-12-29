// Named colours used for states across the cards.

import { clamp } from '../core/num.ts';

export const GREEN = '#4ade80';
export const AMBER = '#fbbf24';
export const RED = '#f87171';
export const BLUE = '#38bdf8';
export const VIOLET = '#a78bfa';
export const PINK = '#e879c9';
export const DEEP_BLUE = '#4c8dff';
export const ALERT_RED = '#ff5a5a';

/** Colour for a 0–100 level (battery, filter life): green above 50, amber above 20, else red. */
export const levelColor = (pct: number) => (pct > 50 ? GREEN : pct > 20 ? AMBER : RED);

// Colour scale: blue up to 14°, green at 19°, yellow at 22°, orange at 25°, red from 29°.
const SCALE = [
  [14, '#4da3ff'],
  [19, '#4de0c0'],
  [22, '#ffd166'],
  [25, '#ff8a4c'],
  [29, '#ff4d4d'],
] as const;
/** `#fb923c` as [r, g, b]. */
export const rgbOf = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/** Colour for a room temperature (°C), blended between the steps of the scale; grey when there is none. */
export function tempColor(t?: number | null) {
  if (t == null) return '#8892a6';
  if (t <= SCALE[0][0]) return SCALE[0][1];
  for (let i = 1; i < SCALE.length; i++) {
    if (t <= SCALE[i]![0]) {
      const [t0, c0] = SCALE[i - 1]!;
      const [t1, c1] = SCALE[i]!;
      const f = (t - t0) / (t1 - t0);
      const a = rgbOf(c0);
      const b = rgbOf(c1);
      const mix = (k: 0 | 1 | 2) => Math.round(a[k] + (b[k] - a[k]) * f);
      return `rgb(${mix(0)},${mix(1)},${mix(2)})`;
    }
  }
  return SCALE[SCALE.length - 1]![1];
}

/** Colour for a humidity (%), from mint to violet. The scale is fixed, so the rooms keep their colours when it changes outside. */
export const humidityColor = (humidity: number) => `hsl(${155 + 2 * (clamp(humidity, 20, 80) - 20)}, 90%, 72%)`;
