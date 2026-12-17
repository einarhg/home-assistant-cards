// Thermostat dials: what a thermostat reports, the colour of a room temperature, and drawing the ring.
// Angles are in degrees, clockwise from 12 o'clock.

import { stateObj } from './ha.js';

/** What a dial shows for a climate entity: temperatures in °C or null, heating, and off (or missing). */
export function readThermostat(hass, id) {
  const st = stateObj(hass, id);
  const a = st ? st.attributes : {};
  const current = a.current_temperature != null ? parseFloat(a.current_temperature) : null;
  return {
    current,
    target: a.temperature != null ? parseFloat(a.temperature) : null,
    heating: a.hvac_action === 'heating',
    off: !st || st.state === 'off' || st.state === 'unavailable',
    color: tempColor(current),
  };
}

/** A point on a circle (centre cx, cy and radius r) at angle `deg`, as [x, y]. */
export const polar = (cx, cy, r, deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
};

/** SVG path data for an arc from angle `from` to angle `to`. */
export const arcPath = (cx, cy, r, from, to) => {
  const [x0, y0] = polar(cx, cy, r, from);
  const [x1, y1] = polar(cx, cy, r, to);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};

// Colour scale: blue up to 14°, green at 19°, yellow at 22°, orange at 25°, red from 29°.
const SCALE = [
  [14, '#4da3ff'],
  [19, '#4de0c0'],
  [22, '#ffd166'],
  [25, '#ff8a4c'],
  [29, '#ff4d4d'],
];
const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/** Colour for a room temperature (°C), blended between the steps of the scale; grey when there is none. */
export function tempColor(t) {
  if (t == null) return '#8892a6';
  if (t <= SCALE[0][0]) return SCALE[0][1];
  for (let i = 1; i < SCALE.length; i++) {
    if (t <= SCALE[i][0]) {
      const [t0, c0] = SCALE[i - 1];
      const [t1, c1] = SCALE[i];
      const f = (t - t0) / (t1 - t0);
      const a = rgb(c0);
      const b = rgb(c1);
      const mix = (k) => Math.round(a[k] + (b[k] - a[k]) * f);
      return `rgb(${mix(0)},${mix(1)},${mix(2)})`;
    }
  }
  return SCALE[SCALE.length - 1][1];
}

/** The same colour as [r, g, b] numbers, for mixing into other colours (the Home Map's heat view). `t` is a number. */
export function tempRgb(t) {
  if (t <= SCALE[0][0]) return rgb(SCALE[0][1]);
  for (let i = 1; i < SCALE.length; i++) {
    if (t <= SCALE[i][0]) {
      const [t0, c0] = SCALE[i - 1];
      const [t1, c1] = SCALE[i];
      const f = (t - t0) / (t1 - t0);
      const a = rgb(c0);
      const b = rgb(c1);
      return a.map((v, k) => Math.round(v + (b[k] - v) * f));
    }
  }
  return rgb(SCALE[SCALE.length - 1][1]);
}
