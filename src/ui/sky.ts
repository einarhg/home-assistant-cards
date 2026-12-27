// House style: the page background follows the height of the sun, from night to noon without a step.

import { attrOf, stateObj } from '../core/ha.ts';
import type { HassStates } from '../core/ha.ts';
import { numberOr } from '../core/num.ts';
import type { Home } from '../home/home.ts';
import { blend, rgba } from './blend.ts';
import type { Rgb } from './blend.ts';
import { rgbOf } from './colors.ts';
import { html } from './html.ts';
import { ribbons } from './ribbons.ts';

/** A clear sky from top to bottom. */
export type SkyColours = readonly [top: Rgb, middle: Rgb, bottom: Rgb];
const sky = (...colours: [string, string, string]): SkyColours => [rgbOf(colours[0]), rgbOf(colours[1]), rgbOf(colours[2])];

/** The sky at some heights of the sun, in degrees. Never so light that white text can't be read on it. */
const HEIGHTS: readonly (readonly [height: number, colours: SkyColours])[] = [
  [-30, sky('#050a1b', '#0a132e', '#13214a')],
  [-14, sky('#070e25', '#0f1a40', '#1e2b5c')],
  [-8, sky('#0c1435', '#252452', '#47325f')],
  [-4, sky('#121b46', '#3a2d64', '#7c4566')],
  [0, sky('#1a2656', '#4f3f70', '#a65d60')],
  [4, sky('#1e3468', '#53578a', '#ab7563')],
  [9, sky('#1c3d74', '#416795', '#84848f')],
  [16, sky('#1a4079', '#346399', '#5786ae')],
  [35, sky('#173f7a', '#2a639f', '#4886b8')],
];

/** The sun's height from its state. No reading counts as night. */
export const sunHeight = (elevation: unknown) => numberOr(elevation, -30);

export function skyColours(height: number): SkyColours {
  const next = HEIGHTS.findIndex(([at]) => at >= height);
  if (next <= 0) return HEIGHTS[next ? HEIGHTS.length - 1 : 0]![1];
  const [[a, from], [b, to]] = [HEIGHTS[next - 1]!, HEIGHTS[next]!];
  const at = (n: 0 | 1 | 2) => blend(from[n], to[n], (height - a) / (b - a));
  return [at(0), at(1), at(2)];
}

/** Colours from the top of the page to the bottom, for CSS. */
export const downwards = ([top, middle, bottom]: SkyColours) => `linear-gradient(180deg,${rgba(top)},${rgba(middle)} 55%,${rgba(bottom)})`;

/** A disc with two translucent rings, the softer the less light gets through. */
export function halo(at: string, radius: string, colour: Rgb, strength: number) {
  const tint = (alpha: number) => rgba(colour, strength * alpha);
  return `radial-gradient(${radius} circle at ${at},${tint(1)} 0%,${tint(0.84)} 28%,${tint(0.38)} 28.5%,${tint(0.25)} 46%,`
    + `${tint(0.18)} 46.5%,${tint(0.12)} 69%,${tint(0.07)} 69.5%,${tint(0.03)} 99.5%,transparent 100%)`;
}

/** A wide pool of light, fading into a cooler sky. No visible edge, even at sunrise. */
export function subtleSky([top, middle, bottom]: SkyColours, at: string, light: Rgb, strength: number) {
  const cool: Rgb = [18, 36, 58];
  const colours = downwards([blend(top, cool, 0.21), blend(middle, cool, 0.22), blend(bottom, cool, 0.29)]);
  return `radial-gradient(ellipse 84% 94% at ${at},${rgba(light, strength)},${rgba(light, 0.32 * strength)} 44%,transparent 100%),${colours}`;
}

/** The page styles that draw live weather even without a map. */
export const showsPageWeather = (style: Home['backgroundStyle']) => style === 'abstract' || style === 'subtle';

/** The sky behind the room panel, Lights page and greeting. */
export function pageSky(hass: HassStates | undefined, home: Home) {
  const style = home.backgroundStyle;
  if (showsPageWeather(style)) return { style, sun: stateObj(hass, home.sun), weather: stateObj(hass, home.weather) } as const;
  return { style, colours: skyColours(sunHeight(attrOf(hass, home.sun, 'elevation'))) } as const;
}

export function skyHtml({ style, colours }: ReturnType<typeof pageSky>) {
  if (!colours) return html`<div class="bg weather-sky" aria-hidden="true"></div><div class="shade"></div>`;
  const background = downwards(colours);
  const picture = style === 'ribbons' ? ribbons(background, colours[2]) : html`<div class="bg" style="background:${background}"></div>`;
  return html`${picture}<div class="shade"></div>`;
}
