// The floor plan's drawing: the home's own artwork or furniture symbols, walls, windows and railings, and falling snow
// and rain. Light and drawing share the same walls.

import type { Floor, Lamp } from '../../home/home.ts';
import { path } from '../../home/plan.ts';
import { furnitureSvg } from './furniture.ts';

export const RADIATOR_GLOW =
  `<defs><radialGradient id="rgl"><stop offset="0" stop-color="#e48f57" stop-opacity=".6"/>
  <stop offset=".6" stop-color="#e48f57" stop-opacity=".4"/><stop offset="1" stop-color="#e48f57" stop-opacity="0"/>
  </radialGradient></defs>`;

/** Walls with their shadow, windows and railings. */
export const wallsSvg = ({ paths: { outer, inner, windows, railing } }: Pick<Floor, 'paths'>) => {
  const shadow = (d: string, width: number, down: number, look = '') => `<path d="${d}" stroke-width="${width}" transform="translate(0 ${down})"${look}/>`;
  const line = (look: string, d: string) => `<path class="${look}" d="${d}"/>`;
  return [
    '<g pointer-events="none"><g class="wsh">',
    shadow(outer, 21, 2, ' opacity=".5"'), shadow(inner, 17, 2, ' opacity=".5"'), shadow(outer, 15, 3), shadow(inner, 11, 3), '</g>',
    line('win1', windows), line('wo', outer), line('wi', inner), line('win2', windows), line('rail', railing), '</g>',
  ].join('');
};

/** The line that a lamp is on the plan, if it is one: a string of lights or a strip. */
export const lampPath = ({ string, strip }: Pick<Lamp, 'string' | 'strip'>) => string ?? (strip && path([strip]));

export const furniture = (floor: Floor) => (floor.layers.furniture ?? '') + furnitureSvg(floor.furniture, floor.unitsPerMetre);

/** Snow and rain in a box, at spots that stay the same between redraws. */
export function precipitation([left, top, width, height]: readonly [number, number, number, number]) {
  let seed = 7;
  const rnd = () => {
    seed = (16807 * seed) % 2147483647;
    return seed / 2147483647;
  };
  const time = (delay: number, dur: number) => `style="animation-delay:${delay.toFixed(2)}s;animation-duration:${dur.toFixed(2)}s"`;
  let out = '';
  for (let i = 0; i < 70; i++) {
    const x = (left + width * rnd()).toFixed(0);
    const y = (top + height * rnd()).toFixed(0);
    const delay = -8 * rnd();
    const dur = 5 + 4 * rnd();
    out += `<circle class="sn" cx="${x}" cy="${y}" r="${(1.6 + 1.6 * rnd()).toFixed(1)}" ${time(delay, dur)}/>`;
    out += `<path class="rn" d="M${x} ${y}l-2 11" ${time(delay / 3, dur / 6)}/>`;
  }
  return out;
}
