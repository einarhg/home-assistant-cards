// The floor plan's drawing: the home's own artwork or furniture symbols, walls, windows and railings. Light and drawing share
// the same walls.

import type { Floor } from '../../home/home.ts';
import { SOFT } from './artwork-styles.ts';
import { furnitureSvg } from './furniture/index.ts';

export const RADIATOR_GLOW =
  `<defs><radialGradient id="rgl"><stop offset="0" stop-color="#e48f57" stop-opacity=".6"/>
  <stop offset=".6" stop-color="#e48f57" stop-opacity=".4"/><stop offset="1" stop-color="#e48f57" stop-opacity="0"/>
  </radialGradient></defs>`;

/** Walls with their shadow, windows and railings. */
export const wallsSvg = ({ paths: { outer, inner, windows, railing } }: Pick<Floor, 'paths'>) => {
  const shadow = (d: string, width: number, down: number, look = '') => `<path d="${d}" stroke-width="${width}" transform="translate(0 ${down})"${look}/>`;
  const line = (look: string, d: string) => `<path class="${look}" d="${d}"/>`;
  return [
    '<g class="wsh">',
    shadow(outer, 21, 2, ' opacity=".5"'), shadow(inner, 17, 2, ' opacity=".5"'), shadow(outer, 15, 3), shadow(inner, 11, 3), '</g>',
    line('win1', windows), line('wo', outer), line('wi', inner), line('win2', windows), line('rail', railing),
  ].join('');
};

export function furniture(floor: Floor) {
  const pieces = (floor.layers.furniture ?? '') + furnitureSvg(floor.furniture, floor.unitsPerMetre);
  return pieces && SOFT + pieces;
}
