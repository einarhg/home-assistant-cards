// House style: the page background follows the height of the sun, from night to noon without a step.

import { attrOf } from '../core/ha.ts';
import type { HassStates } from '../core/ha.ts';
import { numberOr } from '../core/num.ts';
import type { Home } from '../home/home.ts';
import { blend, rgba } from './blend.ts';
import type { Rgb } from './blend.ts';
import { rgbOf } from './colors.ts';
import { html } from './html.ts';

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

/** The sky behind the room panel and the Lights page. */
export const pageSky = (hass: HassStates | undefined, home: Home) => downwards(skyColours(sunHeight(attrOf(hass, home.sun, 'elevation'))));

export const skyHtml = (background: string) => html`<div class="bg" style="background:${background}"></div><div class="shade"></div>`;
