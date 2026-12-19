// SVG artwork is supplied by the home. Lighting and drawing share the same wall paths.
import { profile } from '../../shared/profile.ts';

import type { MapRoom } from './config.ts';

const { plan, layers, home } = profile;
export const DEFS = layers.defs || '';
export const TV_LIGHT = layers.tv || '';
export const FURNITURE = layers.furniture || '';
export const HOT_TUB = home.features.hotTub ? layers.tub || '' : '';
export const SHOWER_STEAM = home.features.shower ? layers.shower || '' : '';
export const DOORS = plan.doors;
export const { windows: WINDOWS = '', outer: OUTER = '', inner: INNER = '', rail: RAIL = '' } = plan.walls;

export const RADIATOR_GLOW =
  '<defs><radialGradient id="rgl"><stop offset="0" stop-color="#e48f57" stop-opacity=".6"/><stop offset=".6" stop-color="#e48f57" stop-opacity=".4"/><stop offset="1" stop-color="#e48f57" stop-opacity="0"/></radialGradient></defs>';

/** The wall outlines and light barriers use the same geometry. */

export const WALLS = `<g pointer-events="none"><g class="wsh"><path d="${OUTER}" stroke-width="21" transform="translate(0 2)" opacity=".5"/><path d="${INNER}" stroke-width="17" transform="translate(0 2)" opacity=".5"/><path d="${OUTER}" stroke-width="15" transform="translate(0 3)"/><path d="${INNER}" stroke-width="11" transform="translate(0 3)"/></g><path class="win1" d="${WINDOWS}"/><path class="wo" d="${OUTER}"/><path class="wi" d="${INNER}"/><path class="win2" d="${WINDOWS}"/><path class="rail" d="${RAIL}"/></g>`;

/** Snow and rain use deterministic spots so redraws stay stable. */
export const PRECIPITATION = (() => {
  if (!plan.precipitation) return '';
  const [left, top, width, height] = plan.precipitation;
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
})();

// Motion ripples in these rooms clip to the open-plan shape; in any other room, to its own.
const CLIP_OPEN = plan.rippleOpen ?? plan.open;
const clipOf = (room: Pick<MapRoom, 'id'>) => (CLIP_OPEN.indexOf(room.id) > -1 ? 'cl-open' : `cl-${room.id}`);

/** A ripple circle ("rp<room index>") in the middle of each room with motion or presence sensors. */
export const ripplesSvg = (rooms: MapRoom[]) =>
  `<g class="glow">${rooms
    .map((r, ri) => {
      if (!(r.presence || []).length) return '';
      const xs = r.poly.map((p) => p[0]);
      const ys = r.poly.map((p) => p[1]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      return `<g clip-path="url(#${clipOf(r)})"><circle class="rip" id="rp${ri}" cx="${cx}" cy="${cy}" r="30"/></g>`;
    })
    .join('')}</g>`;
