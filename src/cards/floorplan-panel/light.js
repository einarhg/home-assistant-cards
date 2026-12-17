// What a light fixture on the map shows: on, brightness, colour. A fixture is one light or several
// (a lamp with several bulbs); it counts as on when any of them is.

import { attrOf, isMissing, stateObj, stateOf } from '../../shared/ha.js';
import { clamp } from '../../shared/num.js';

/** Glow colour when a light reports neither a colour nor a colour temperature: warm white. */
export const WARM = [255, 196, 120];

/** [r, g, b] for a colour temperature in kelvin (Tanner Helland's approximation). */
export function kelvinRgb(kelvin) {
  const t = clamp(kelvin || 2700, 1e3, 4e4) / 100;
  let r;
  let g;
  let b;
  if (t <= 66) {
    r = 255;
    g = 99.47 * Math.log(t) - 161.12;
    b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  } else {
    r = 329.7 * Math.pow(t - 60, -0.1332);
    g = 288.12 * Math.pow(t - 60, -0.0755);
    b = 255;
  }
  return [r, g, b].map((v) => Math.round(clamp(v, 0, 255)));
}

/**
 * A fixture's state: na (all its lights unavailable), on, pct (brightness 1–100 of the brightest light),
 * rgb (colour of the first light that is on), and n of `of` lights on.
 */
export function fixtureState(hass, fixture) {
  const known = fixture.ids.filter((id) => stateObj(hass, id) && !isMissing(stateOf(hass, id)));
  const on = known.filter((id) => stateOf(hass, id) === 'on');
  if (!known.length) return { na: true, on: false, pct: 0, rgb: WARM };
  if (!on.length) return { on: false, pct: 0, rgb: WARM };
  let brightness = 0;
  on.forEach((id) => {
    const b = attrOf(hass, id, 'brightness');
    brightness = Math.max(brightness, b == null ? 255 : b);
  });
  const first = on[0];
  let rgb = attrOf(hass, first, 'rgb_color');
  if (!Array.isArray(rgb)) {
    const kelvin = attrOf(hass, first, 'color_temp_kelvin');
    rgb = kelvin ? kelvinRgb(kelvin) : WARM;
  }
  return { on: true, pct: Math.max(1, Math.round((brightness / 255) * 100)), rgb, n: on.length, of: known.length };
}
