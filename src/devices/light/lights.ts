// Lights: what a light can do (its colour modes), how bright it is and its colour, and light groups.

import { attrOf, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';
import type { Change } from '../../core/pending.ts';
import type { Call } from '../facts.ts';

/** The colour of a light that reports none (plain warm white), as CSS and as [r, g, b]. */
export const WARM_WHITE = '#ffc861';
export const WARM_RGB = [255, 200, 97];

/** [r, g, b] for a colour temperature in kelvin (Tanner Helland's approximation). */
export function kelvinRgb(kelvin: number) {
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

/** A light's colour as [r, g, b]: its colour, else its white's colour temperature, else warm white. */
type StateSource = HassStates | null | undefined;

export function lightRgb(hass: StateSource, id?: string) {
  const rgb = attrOf(hass, id, 'rgb_color');
  if (Array.isArray(rgb) && rgb.every((value: unknown): value is number => typeof value === 'number')) return rgb;
  const kelvin = attrOf(hass, id, 'color_temp_kelvin');
  return kelvin ? kelvinRgb(Number(kelvin)) : WARM_RGB;
}

/** The light's supported colour modes, e.g. ['color_temp', 'xy']. */
export function colorModes(hass: StateSource, id?: string): string[] {
  const modes = attrOf(hass, id, 'supported_color_modes');
  return Array.isArray(modes) ? modes.filter((mode: unknown): mode is string => typeof mode === 'string') : [];
}

/** Can be dimmed (anything but on/off only). */
export const isDimmable = (hass: StateSource, id?: string) => {
  const modes = colorModes(hass, id);
  return !!modes.length && modes.some((m) => m !== 'onoff');
};

/** Expand real and synthetic light groups, including nested groups, once per member. */
export function lightTree(hass: StateSource, ids: readonly string[]) {
  const seen = new Set<string>();
  const leaves: string[] = [];
  function visit(id: string) {
    if (seen.has(id)) return;
    seen.add(id);
    const members = attrOf(hass, id, 'entity_id');
    if (!Array.isArray(members)) leaves.push(id);
    else for (const member of members) if (typeof member === 'string') visit(member);
  }
  ids.forEach(visit);
  return { ids: seen, leaves };
}

/** Targets of a group command, without intermediate groups. */
export function lightMembers(hass: StateSource, ids: readonly string[]) {
  return lightTree(hass, ids).leaves;
}

/** Keep a group command when the whole group can dim. Split mixed groups. */
export function brightnessTargets(hass: StateSource, ids: readonly string[]) {
  const targets = ids.flatMap(id => {
    const members = lightMembers(hass, [id]);
    const dimmable = members.filter(member => member.startsWith('light.') && isDimmable(hass, member));
    return dimmable.length && dimmable.length === members.length && id.startsWith('light.') && isDimmable(hass, id)
      ? [id] : dimmable;
  });
  return [...new Set(targets)];
}

/** Turns lights on or off, or the other way round. A plug or wall switch can be a light too: it needs the general action. */
export const switchLights = (power: 'on' | 'off' | 'toggle', ids: string | readonly string[]): Call =>
  [(typeof ids === 'string' ? [ids] : ids).every((id) => id.startsWith('light.')) ? 'light' : 'homeassistant',
    power === 'toggle' ? power : 'turn_' + power, { entity_id: ids }];

/** Turns lights on with a look: how bright, how warm or which colour. */
export type LightLook = ({ brightness: number } | { kelvin: number } | { colour: readonly [number, number] } | { effect: string }) & { fade?: number };
export function lightCall(ids: string | readonly string[], look: LightLook): Call {
  const setting = 'brightness' in look ? { brightness_pct: look.brightness } : 'kelvin' in look ? { color_temp_kelvin: look.kelvin }
    : 'colour' in look ? { hs_color: look.colour } : { effect: look.effect };
  return ['light', 'turn_on', { entity_id: ids, ...setting, ...(look.fade === undefined ? {} : { transition: look.fade }) }];
}

/** How the lights will be after a command: these and all that are in them, as far as the command says so itself. */
export function lightsAfter(hass: StateSource, [domain, service, data]: Call): Change[] {
  const { entity_id: ids, brightness_pct: percent, color_temp_kelvin: kelvin } = data;
  if (!['light', 'switch', 'homeassistant'].includes(domain) || !['turn_on', 'turn_off'].includes(service)) return [];
  const attributes = {
    ...(typeof percent === 'number' && { brightness: Math.round(percent * 2.55) }),
    ...(typeof kelvin === 'number' && { color_temp_kelvin: kelvin }),
  };
  const meant = [ids].flat().filter((id): id is string => typeof id === 'string');
  return [...lightTree(hass, meant).ids].filter((id) => /^(light|switch)\./.test(id))
    .map((id) => ({ id, state: service === 'turn_on' ? 'on' : 'off', attributes }));
}

/** Has a white from warm to cool. */
export const hasColorTemp = (hass: StateSource, id?: string) => colorModes(hass, id).indexOf('color_temp') > -1;

const COLOURS = ['xy', 'hs', 'rgb', 'rgbw', 'rgbww'];
/** Has colours. */
export const hasColor = (hass: StateSource, id?: string) => colorModes(hass, id).some((m) => COLOURS.includes(m));
/** Shows a colour now, and not one of its whites. */
export const showsColor = (hass: StateSource, id?: string) => COLOURS.includes(String(attrOf(hass, id, 'color_mode')));

/** Can blink to show which one it is, and goes back to what it did (LightEntityFeature.FLASH). */
export const canBlink = (hass: StateSource, id?: string) => !!(Number(attrOf(hass, id, 'supported_features')) & 8);
export const blink = (id: string): Call => ['light', 'turn_on', { entity_id: id, flash: 'short' }];

/** The light's effects, if it can turn them off again. */
export function effectsOf(hass: StateSource, id?: string) {
  const reported = attrOf(hass, id, 'effect_list');
  const effects = Array.isArray(reported) ? reported.filter((value: unknown): value is string => typeof value === 'string') : [];
  return effects.includes('off') ? effects : [];
}

/**
 * The brightness (1–255) of some lights together: the average of every bulb that is on, as Home Assistant has it for a group. What
 * can only be on or off, such as a plug, has none and doesn't count. A group whose bulbs say none stands for them. Nothing when
 * none of the lights says one.
 */
export function brightnessOf(hass: StateSource, ids: readonly string[]) {
  const read = (lights: readonly string[]) => lights.flatMap((id) => {
    const b = stateOf(hass, id) === 'on' ? attrOf(hass, id, 'brightness') : null;
    return b == null ? [] : [[id, Number(b)] as const];
  });
  const bulbs = new Map(ids.filter((id) => stateOf(hass, id) === 'on').flatMap((id) => {
    const said = read(lightMembers(hass, [id]));
    return said.length ? said : read([id]);
  }));
  return bulbs.size ? [...bulbs.values()].reduce((sum, b) => sum + b, 0) / bulbs.size : undefined;
}

/** How bright some lights are together: 1–100 while any is on (100 when none says how bright), 0 when all are off. */
export function brightnessPct(hass: StateSource, ids: readonly string[]) {
  if (!ids.some((id) => stateOf(hass, id) === 'on')) return 0;
  return Math.max(1, Math.round(((brightnessOf(hass, ids) ?? 255) / 255) * 100));
}

/** The light's colour as CSS, or warm white. */
export const lightColor = (hass: StateSource, id?: string) => {
  const rgb = attrOf(hass, id, 'rgb_color');
  return Array.isArray(rgb) ? `rgb(${rgb.join(',')})` : WARM_WHITE;
};

/** The light group whose members are exactly `ids` (a light with them as its entity_id), or null. `skip`: a group to ignore. */
export function findLightGroup(hass: StateSource, ids: readonly string[], skip?: string) {
  const key = ids.slice().sort().join(',');
  const states = hass?.states;
  for (const id in states) {
    if (id.indexOf('light.') !== 0 || id === skip) continue;
    const members = states?.[id]?.attributes?.entity_id;
    if (Array.isArray(members) && members.slice().sort().join(',') === key) return id;
  }
  return null;
}
