// Colours mixed the way the eye sees them (OKLab): from blue to orange there is no grey in between, and lighter is as much lighter in
// every colour.

import { clamp } from '../core/num.ts';

export type Rgb = readonly [red: number, green: number, blue: number];
type Lab = [light: number, a: number, b: number];

const linear = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const channel = (v: number) => 255 * clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055, 0, 1);

function lab([red, green, blue]: Rgb): Lab {
  const [r, g, b] = [linear(red), linear(green), linear(blue)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function rgb([light, a, b]: Lab): Rgb {
  const l = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (light - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    channel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    channel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    channel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/** The colour `t` of the way from `a` (0) to `b` (1). */
export function blend(a: Rgb, b: Rgb, t: number): Rgb {
  const [p, q] = [lab(a), lab(b)];
  const at = (n: 0 | 1 | 2) => p[n] + (q[n] - p[n]) * t;
  return rgb([at(0), at(1), at(2)]);
}

/** A colour so many times as light and as colourful. */
export function graded(colour: Rgb, light: number, chroma = 1): Rgb {
  const [l, a, b] = lab(colour);
  return rgb([clamp(l * light, 0, 1), a * chroma, b * chroma]);
}

/** As light and as colourful as `colour`, in the hue of `like`. */
export function inHueOf(like: Rgb, colour: Rgb): Rgb {
  const [, a, b] = lab(like), [light, p, q] = lab(colour), much = Math.hypot(p, q) / (Math.hypot(a, b) || 1);
  return rgb([light, a * much, b * much]);
}

/** `colour`, but at least as light as another. */
export function noDarker(colour: Rgb, than: Rgb): Rgb {
  const [light, a, b] = lab(colour);
  return rgb([Math.max(light, lab(than)[0]), a, b]);
}

export const rgba = (colour: Rgb, alpha = 1) => `rgba(${colour.map(Math.round).join()},${Number(alpha.toFixed(3))})`;
