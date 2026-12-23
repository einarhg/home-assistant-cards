// Lights: what a light can do (its colour modes), how bright it is and its colour, and light groups.
// Used by the lights panel, the Living Room panel and the Home Map.

import { attrOf, isMissing, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';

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
export function lightMembers(hass: StateSource, ids: readonly string[]) {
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
  return leaves;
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

export const powerDomain = (ids: readonly string[]) =>
  ids.every(id => id.startsWith('light.')) ? 'light' : 'homeassistant';

/** Has a white from warm to cool. */
export const hasColorTemp = (hass: StateSource, id?: string) => colorModes(hass, id).indexOf('color_temp') > -1;

/** Has colours. */
export const hasColor = (hass: StateSource, id?: string) => colorModes(hass, id).some((m) => ['xy', 'hs', 'rgb', 'rgbw', 'rgbww'].indexOf(m) > -1);

/** Brightness 1–100 while on (100 when it doesn't report one), 0 when off. */
export const brightnessPct = (hass: StateSource, id?: string) => {
  const b = attrOf(hass, id, 'brightness');
  if (stateOf(hass, id) !== 'on') return 0;
  return b != null ? Math.max(1, Math.round((Number(b) / 255) * 100)) : 100;
};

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

// --- Fixtures: a lamp on the floor plan, with one light or several. It is on when any of them is. ---

/**
 * A fixture's state: na (all its lights unavailable), on, pct (brightness 1–100 of the brightest light),
 * rgb (colour of the first light that is on), and n of `of` lights on.
 */
type FixtureState =
  | { on: true; pct: number; rgb: number[]; n: number; of: number; na?: undefined }
  | { on: false; pct: 0; rgb: number[]; na?: true };

export function fixtureState(hass: HassStates | undefined, fixture: { ids: readonly string[] }): FixtureState {
  const known = fixture.ids.filter((id) => stateObj(hass, id) && !isMissing(stateOf(hass, id)));
  const on = known.filter((id) => stateOf(hass, id) === 'on');
  if (!known.length) return { na: true, on: false, pct: 0, rgb: WARM_RGB };
  if (!on.length) return { on: false, pct: 0, rgb: WARM_RGB };
  return { on: true, pct: Math.max(...on.map((id) => brightnessPct(hass, id))), rgb: lightRgb(hass, on[0]), n: on.length, of: known.length };
}

/** What a room's switch and dimmer act on: the lamps that are on, else every lamp that answers. */
export function roomLights(hass: HassStates | undefined, room?: { fixtures: { ids: string[] }[] }) {
  const lamps = (room?.fixtures || []).filter((f) => !fixtureState(hass, f).na);
  const on = lamps.filter((f) => fixtureState(hass, f).on);
  return { anyOn: on.length > 0, ids: (on.length ? on : lamps).flatMap((f) => fixtureTarget(hass, f)) };
}

/** What to switch for a fixture: its light, or the light group with exactly its lights, else all its lights. */
export function fixtureTarget(hass: HassStates | undefined, { ids }: { ids: string[] }) {
  if (ids.length === 1) return ids;
  const group = findLightGroup(hass, ids);
  return group ? [group] : ids;
}
