// Clouds, seen from above. They are as many as the weather entity says, lit from the side where the sun or the moon is, and drift with
// the wind. In a strong wind they race, drawn out along it.

import { between, clamp, smooth } from '../../../core/num.ts';
import type { BackgroundStyle } from '../../../home/settings.ts';
import type { Rgb } from '../../../ui/blend.ts';
import type { Look } from './look.ts';
import { gliding } from './motion.ts';
import { FIELD, field, valueAt } from './noise.ts';
import type { Outside } from './outside.ts';
import { canvas, free, paint, shade } from './picture.ts';
import type { Way } from './place.ts';

interface Kind {
  style?: BackgroundStyle;
  cover: number;
  light: Rgb;
  dark: Rgb;
  alpha: number;
  /** How wide the edge of a cloud is, and how much its hills stand out. */
  soft: number;
  relief: number;
}
interface Band extends Kind {
  /** Pixels on the page for a cell across the wind, and how many times as many along it. */
  scale: number;
  stretch: number;
  /** Pixels in a second. */
  pace: number;
}

/** A square of clouds that repeats at its edges. `towards`: where the light is, in this picture. */
function tile({ cover, light, dark, alpha, soft, relief, style }: Kind, [right, down]: Way) {
  const { heights, ranks } = field(style);
  const edge = 1 - cover;
  const [aside, below] = [Math.round(right * 5), Math.round(down * 5)];
  return paint(canvas(FIELD, FIELD), (x, y) => {
    const rank = valueAt(ranks, x, y);
    if (style === 'abstract') {
      // Three overlapping contours, brightest on the side facing the light. Mist has wider, softer edges.
      const width = soft > 0.8 ? 0.18 : 0.024;
      const contour = (at: number) => smooth(at - width, at + width, rank);
      const outer = contour(edge);
      if (!outer) return undefined;
      const middle = contour(edge + cover * 0.31), inner = contour(edge + cover * 0.72);
      const towards = valueAt(heights, x, y) - valueAt(heights, x + aside, y + below);
      const lit = clamp(0.46 + 0.22 * middle + 0.18 * inner + 2.4 * towards, 0, 1);
      return [shade(dark, light, lit), alpha * (0.44 * outer + 0.29 * middle + 0.24 * inner)];
    }
    const there = cover >= 1 ? 1 : smooth(edge - soft * 0.4, edge + soft, rank);
    if (!there) return undefined;
    const lit = clamp(0.5 + relief * (valueAt(heights, x, y) - valueAt(heights, x + aside, y + below)), 0, 1);
    return [shade(dark, light, lit), alpha * there * (0.62 + 0.38 * smooth(edge, 1, rank))];
  });
}

/** A layer that drifts over a page of this size. */
export function drifting({ scale, stretch, pace, ...kind }: Band, along: Way, towards: Way, [width, height]: readonly [number, number]) {
  const size = Math.hypot(width, height) + 40;
  const wide = scale * stretch, length = FIELD * wide;
  const picture = canvas((size + length) / wide, size / scale);
  const square = tile(kind, [towards[0] * along[0] + towards[1] * along[1], towards[1] * along[0] - towards[0] * along[1]]);
  const context = picture.getContext('2d');
  for (let y = 0; y < picture.height; y += FIELD) for (let x = 0; x < picture.width; x += FIELD) context?.drawImage(square, x, y);
  free([square]);
  const at = (x: number) => `translate(${Math.round(width / 2)}px,${Math.round(height / 2)}px) rotate(${Math.atan2(along[1], along[0]).toFixed(4)}rad)`
    + ` translate(${x.toFixed(1)}px,${(-size / 2).toFixed(1)}px) scale(${wide.toFixed(3)},${scale.toFixed(3)})`;
  picture.className = 'gliding';
  picture.style.cssText = gliding({ from: at(-size / 2 - length), to: at(-size / 2), length, pace });
  return picture;
}

/** Pixels in a second: a breeze takes minutes to blow a cloud over the page, a storm much less than one. */
export const cloudPace = (wind: number) => 1.5 + 0.5 * wind + 0.06 * wind ** 2;

export function cloudBands(
  { cover, snow, fog, thunder, wind: { speed } }: Outside, { cloud: { light, dark, alpha }, day }: Look, style: BackgroundStyle,
): Band[] {
  const pace = cloudPace(speed), stretch = 1 + 1.4 * smooth(6, 24, speed);
  if (cover < 0.04) return [];
  if (style === 'subtle') {
    return [{ style, cover, light, dark, alpha: alpha * (fog ? 0.64 : 0.46), soft: 1, relief: 0.5,
      scale: fog ? 13 : 7, stretch: 1.48, pace: pace * (fog ? 0.15 : 0.34) }];
  }
  if (style === 'abstract') {
    const band = { style, cover, light, dark, alpha, soft: fog ? 1 : 0, relief: 0, scale: 4, stretch: stretch * 1.45, pace };
    return fog ? [{ ...band, stretch: stretch * 2, scale: 6, pace: pace * 0.45 }, band] : [band];
  }
  if (fog) {
    return [
      { cover: 1, light, dark, alpha: between(0.3, 0.5, day), soft: 1, relief: 1.6, scale: 15, stretch, pace: 0.45 * pace },
      { cover: 0.62, light, dark, alpha: between(0.2, 0.42, day), soft: 0.95, relief: 1.2, scale: 9, stretch, pace },
    ];
  }
  // A sky that is all grey is calm and wide, but not in a thunderstorm.
  const grey = smooth(0.6, 0.95, cover) * (thunder ? 0.25 : 1);
  const relief = between(6.5, snow ? 2.6 : 3.6, grey);
  return [{ cover, light, dark, alpha: alpha * between(1, 0.86, grey), soft: between(0.16, 0.5, grey), relief, scale: between(6.4, 9.5, grey), stretch, pace }];
}

/** Rain or snow on its way: a dark bank on the side that the wind comes from, further over the page every hour. Still. */
export function bankAhead(
  { hours, snow }: NonNullable<Outside['ahead']>, along: Way, { day }: Look, [width, height]: readonly [number, number], style: BackgroundStyle,
) {
  const near = clamp(1 - hours / 6, 0, 1), cell = 7;
  const { heights, ranks } = field(style);
  const half = (Math.abs(along[0]) * width + Math.abs(along[1]) * height) / 2;
  const light = shade([92, 108, 140], snow ? [214, 222, 236] : [148, 162, 188], day), dark = shade([10, 13, 28], snow ? [96, 110, 138] : [24, 34, 54], day);
  const edge = 1.12 - near * 1.75;
  const [aside, below] = [Math.round(along[0] * 5), Math.round(along[1] * 5)];
  const picture = paint(canvas(width / cell, height / cell), (x, y) => {
    /** 1 at the side that it comes from, -1 at the other. */
    const side = -((x * cell - width / 2) * along[0] + (y * cell - height / 2) * along[1]) / half;
    const front = side + (valueAt(ranks, x, y) - 0.5) * 0.62;
    const there = style === 'abstract' ? 0.52 * smooth(edge, edge + 0.06, front) + 0.48 * smooth(edge + 0.27, edge + 0.33, front)
      : smooth(edge - 0.1, edge + 0.62, front);
    if (!there) return undefined;
    const lit = clamp(0.42 + 5 * (valueAt(heights, x, y) - valueAt(heights, x + aside, y + below)), 0, 1) * (1 - 0.55 * there);
    return [shade(dark, light, lit), (style === 'subtle' ? 0.32 : 0.86) * there];
  });
  picture.style.cssText = `transform-origin:0 0;transform:scale(${cell})`;
  return picture;
}
