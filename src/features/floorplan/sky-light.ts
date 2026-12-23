// The light of the sun and the moon outside, dimmed by the weather.

import { moonPosition } from './moon.ts';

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
  if (el > 0) {
    k = Math.min(1, el / 6) * 0.5 * clear;
    if (el >= 12) rgb = [255, 241, 207];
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
    sun: { sx: Math.sin((az * Math.PI) / 180), sy: -Math.cos((az * Math.PI) / 180), el, k },
  };
}
