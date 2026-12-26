// The light of the sun and the moon outside, dimmed by the weather.

import { between, smooth } from '../../core/num.ts';
import { moonPosition } from './moon.ts';

/** How strong the rays of a high sun are on the floor. Those of a low one are half as strong as the light can be. */
const HIGH_SUN = 0.95;
/** From this height the sun draws the windows on the floor. A lower one comes in at a slant, and moonlight is soft. */
const SHARP = 15;

/** How much the weather lets through, from its state: 1 clear, down to 0.08 in rain or snow. */
export function clearSky(weather?: string | null) {
  const w = String(weather || '');
  return /sunny|clear/.test(w) ? 1 : /partly/.test(w) ? 0.55 : /rain|snow|pour|hail|lightning/.test(w) ? 0.08 : /fog|cloudy/.test(w) ? 0.12 : 0.35;
}

/**
 * What lights the flat from outside: the sun while it is up, the moon once the sun is 6° below the
 * horizon, or null (twilight, moon down, or too faint). Returns { key (changes only when the light
 * visibly does), rgb, sun: { sx, sy (towards it, north up), el, k (strength) } } for sunlight().
 * azimuth, elevation: sun.sun's attributes; weather: the weather entity's state; lat, lon: HA's location.
 */
export function skyLight({ azimuth, elevation, weather, lat, lon, now, north = 0 }: {
  azimuth?: unknown; elevation?: unknown; weather?: string | null | undefined;
  lat?: number | null | undefined; lon?: number | null | undefined; now: number;
  /** Degrees clockwise from the top of the plan to north. */
  north?: number;
}) {
  let az = Number(azimuth);
  let el = Number(elevation);
  const clear = clearSky(weather);
  let k = 0;
  let rgb = [255, 199, 125];
  const sharp = Math.round(el * 2) / 2 >= SHARP;
  if (el > 0) {
    k = Math.min(1, el / 6) * between(0.5, HIGH_SUN, smooth(8, 32, Math.round(el * 2) / 2)) * clear;
    if (el >= 12) rgb = [255, 226, 168];
  } else if (!(el > -6) && lat != null) {
    const m = moonPosition(now, lat, Number(lon));
    if (m.alt > 0) {
      az = m.az;
      el = m.alt;
      k = Math.min(1, m.alt / 8) * m.frac * 0.26 * clear;
      rgb = [180, 205, 255];
    }
  }
  if (!(k > 0.004)) return null;
  az += north;
  return {
    key: `${Math.round(az)}|${Math.round(el * 2)}|${k.toFixed(3)}|${rgb}`,
    rgb,
    sun: { sx: Math.sin((az * Math.PI) / 180), sy: -Math.cos((az * Math.PI) / 180), el, k, sharp },
  };
}
