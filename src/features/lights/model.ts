// The lights as the cards show them: what several lamps are at together, and what has to be watched. Which lights a room has
// is devices/light/room-lights.ts. No HTML here.

import { stateObj, stateOf } from '../../core/ha.ts';
import type { HassState, HassStates } from '../../core/ha.ts';
import { lampState } from '../../devices/light/lamps.ts';
import { brightnessOf, brightnessPct, lightMembers, lightTree } from '../../devices/light/lights.ts';
import { lampsOf } from '../../devices/light/room-lights.ts';
import type { LightRow } from '../../devices/light/room-lights.ts';
import { sceneIds } from '../../devices/light/scenes.ts';
import type { SceneRoom } from '../../devices/light/scenes.ts';
import { lampsOnPlan } from '../../home/home.ts';
import type { Home, HomeLamp } from '../../home/home.ts';

export interface LightList { rows: LightRow[]; row: LightRow }

/** All that the plan and the rooms' lights show of the lights: each of them, the groups they are in, and the scenes of the open rooms. */
export function watchedLights(hass: HassStates | undefined, home: Home, ...open: (SceneRoom | undefined)[]) {
  const roots = [...lampsOnPlan(home).flatMap(({ lights }) => lights), ...home.lit.flatMap(({ light, moreLights }) => [light, ...moreLights])];
  return [...lightTree(hass, roots).ids, ...open.flatMap((room) => sceneIds(hass, room))];
}

/** Without the ones that hide while they are offline, such as Christmas lights. */
export const lampsShown = (hass: HassStates | undefined, lamps: readonly HomeLamp[]) => lamps.filter((lamp) => !lamp.hideOffline || !lampState(hass, lamp).na);

/** What some lamps are at together: how many are on, how bright their bulbs are, and the colour of the first. */
export function together(hass: HassStates | undefined, lamps: readonly Pick<HomeLamp, 'lights' | 'colours'>[]) {
  const lit = lamps.map((lamp) => lampState(hass, lamp)).filter(({ on }) => on);
  return { lit: lit.length, level: brightnessPct(hass, lamps.flatMap(({ lights }) => lights)), rgb: lit[0]?.rgb };
}

/** Every light of the home that is on. */
export const litLights = (hass: HassStates, home: Home) =>
  lightMembers(hass, lampsOf(hass, home).flatMap(({ lights }) => lights)).filter((id) => stateOf(hass, id) === 'on');

/**
 * Several lights as one, for a panel that sets them together: on when any of them is, their average brightness, what all of
 * them can do, and the rest as the first one that is on says it.
 */
export function asOneLight(hass: HassStates | undefined, ids: readonly string[]): HassState | undefined {
  const list = ids.flatMap((id) => stateObj(hass, id) ?? []);
  const brightness = brightnessOf(hass, ids);
  if (list.length < 2) return list[0] && { ...list[0], attributes: { ...list[0].attributes, brightness } };
  const on = list.filter((s) => s.state === 'on');
  const { attributes: look = {} } = on[0] ?? list[0]!;
  const numbers = (name: string, fallback: number) => list.map((s) => Number(s.attributes?.[name] || fallback));
  const sameEffects = list.every((s) => JSON.stringify(s.attributes?.effect_list || []) === JSON.stringify(look.effect_list || []));
  return {
    state: on.length ? 'on' : list.every((s) => s.state === 'unavailable') ? 'unavailable' : 'off',
    attributes: {
      ...look, entity_id: ids, effect_list: sameEffects ? look.effect_list : undefined,
      brightness,
      min_color_temp_kelvin: Math.max(...numbers('min_color_temp_kelvin', 2000)),
      max_color_temp_kelvin: Math.min(...numbers('max_color_temp_kelvin', 6500)),
    },
  };
}
