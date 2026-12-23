// The floor plan's drawing: the home's own artwork or furniture symbols, walls, windows and railings, and falling snow
// and rain. Light and drawing share the same walls.

import type { Floor } from '../../home/home.ts';
import { furnitureSvg } from './furniture.ts';

export const RADIATOR_GLOW =
  '<defs><radialGradient id="rgl"><stop offset="0" stop-color="#e48f57" stop-opacity=".6"/><stop offset=".6" stop-color="#e48f57" stop-opacity=".4"/><stop offset="1" stop-color="#e48f57" stop-opacity="0"/></radialGradient></defs>';

export const wallsSvg = ({ paths: { outer, inner, windows, railing } }: Pick<Floor, 'paths'>) =>
  `<g pointer-events="none"><g class="wsh"><path d="${outer}" stroke-width="21" transform="translate(0 2)" opacity=".5"/><path d="${inner}" stroke-width="17" transform="translate(0 2)" opacity=".5"/><path d="${outer}" stroke-width="15" transform="translate(0 3)"/><path d="${inner}" stroke-width="11" transform="translate(0 3)"/></g><path class="win1" d="${windows}"/><path class="wo" d="${outer}"/><path class="wi" d="${inner}"/><path class="win2" d="${windows}"/><path class="rail" d="${railing}"/></g>`;

export const furniture = (floor: Floor) => (floor.layers.furniture ?? '') + furnitureSvg(floor.furniture, floor.unitsPerMetre);

/** Snow and rain in a box, at spots that stay the same between redraws. */
export function precipitation([left, top, width, height]: readonly [number, number, number, number]) {
  let seed = 7;
  const rnd = () => {
    seed = (16807 * seed) % 2147483647;
    return seed / 2147483647;
  };
  let out = '';
  for (let i = 0; i < 70; i++) {
    const x = (left + width * rnd()).toFixed(0);
    const y = (top + height * rnd()).toFixed(0);
    const delay = -8 * rnd();
    const dur = 5 + 4 * rnd();
    out += `<circle class="sn" cx="${x}" cy="${y}" r="${(1.6 + 1.6 * rnd()).toFixed(1)}" style="animation-delay:${delay.toFixed(2)}s;animation-duration:${dur.toFixed(2)}s"/>`;
    out += `<path class="rn" d="M${x} ${y}l-2 11" style="animation-delay:${(delay / 3).toFixed(2)}s;animation-duration:${(dur / 6).toFixed(2)}s"/>`;
  }
  return out;
}
