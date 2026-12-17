// Lights: what a light can do (its colour modes), how bright it is and its colour, and light groups.
// Used by the lights panel, the Living Room panel and the Home Map.

import { attrOf, stateOf } from './ha.js';

/** The colour of a light that reports none (plain warm white). */
export const WARM_WHITE = '#ffc861';

/** The light's supported colour modes, e.g. ['color_temp', 'xy']. */
export const colorModes = (hass, id) => attrOf(hass, id, 'supported_color_modes') || [];

/** Can be dimmed (anything but on/off only). */
export const isDimmable = (hass, id) => {
  const modes = colorModes(hass, id);
  return !!modes.length && modes.some((m) => m !== 'onoff');
};

/** Has a white from warm to cool. */
export const hasColorTemp = (hass, id) => colorModes(hass, id).indexOf('color_temp') > -1;

/** Has colours. */
export const hasColor = (hass, id) => colorModes(hass, id).some((m) => ['xy', 'hs', 'rgb', 'rgbw', 'rgbww'].indexOf(m) > -1);

/** Brightness 1–100 while on (100 when it doesn't report one), 0 when off. */
export const brightnessPct = (hass, id) => {
  const b = attrOf(hass, id, 'brightness');
  if (stateOf(hass, id) !== 'on') return 0;
  return b != null ? Math.max(1, Math.round((b / 255) * 100)) : 100;
};

/** The light's colour as CSS, or warm white. */
export const lightColor = (hass, id) => {
  const rgb = attrOf(hass, id, 'rgb_color');
  return Array.isArray(rgb) ? `rgb(${rgb.join(',')})` : WARM_WHITE;
};

/** The light group whose members are exactly `ids` (a light with them as its entity_id), or null. `skip`: a group to ignore. */
export function findLightGroup(hass, ids, skip) {
  const key = ids.slice().sort().join(',');
  const states = hass.states;
  for (const id in states) {
    if (id.indexOf('light.') !== 0 || id === skip) continue;
    const members = states[id].attributes && states[id].attributes.entity_id;
    if (Array.isArray(members) && members.slice().sort().join(',') === key) return id;
  }
  return null;
}
