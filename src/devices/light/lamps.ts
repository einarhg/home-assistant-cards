// The lamps on the floor plan: each has one light or several, and is on when any of them is.

import { isMissing, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import type { Lamp } from '../../home/home.ts';
import { rgbOf } from '../../ui/colors.ts';
import { WARM_RGB, brightnessPct, findLightGroup, lightMembers, lightRgb } from './lights.ts';

type Bulbs = Pick<Lamp, 'lights' | 'colours'>;

/** The colour of one of a lamp's bulbs: its settings know it, or it is what the lamp says (`said`). */
export const bulbRgb = ({ colours }: Pick<Lamp, 'colours'>, n: number, said: number[]) => (colours ? rgbOf(colours[n % colours.length]!) : said);

/**
 * A lamp's state: na (all its lights unavailable), on, pct (how bright its lights are together, 1–100),
 * rgb (its first colour in the settings, else that of the first light that is on), and n of `of` lights on.
 */
type LampState =
  | { on: true; pct: number; rgb: number[]; n: number; of: number; na?: undefined }
  | { on: false; pct: 0; rgb: number[]; na?: true };

export function lampState(hass: HassStates | undefined, { lights, colours }: Bulbs): LampState {
  const known = lights.filter((id) => stateObj(hass, id) && !isMissing(stateOf(hass, id)));
  const on = known.filter((id) => stateOf(hass, id) === 'on');
  if (!known.length) return { na: true, on: false, pct: 0, rgb: WARM_RGB };
  if (!on.length) return { on: false, pct: 0, rgb: WARM_RGB };
  const rgb = bulbRgb({ colours }, 0, lightRgb(hass, on[0]));
  return { on: true, pct: brightnessPct(hass, on), rgb, n: on.length, of: known.length };
}

/**
 * What each bulb of a lamp does, by its number. Spotlights that are a light each go by their own, in the order of `lights`. All other
 * bulbs do what the lamp does.
 */
export function bulbStates(hass: HassStates | undefined, lamp: Bulbs & Pick<Lamp, 'beams'>) {
  const { lights, beams } = lamp, whole = lampState(hass, lamp);
  return (n: number): LampState => {
    const state = beams?.length === lights.length ? lampState(hass, { lights: [lights[n]!] }) : whole;
    return { ...state, rgb: bulbRgb(lamp, n, state.rgb) };
  };
}

/** What to switch for a lamp: its light, or the light group with exactly its lights, else all its lights. */
export function lampTarget(hass: HassStates | undefined, { lights }: Bulbs) {
  if (lights.length === 1) return lights;
  const group = findLightGroup(hass, lights);
  return group ? [group] : lights;
}

/**
 * What to switch for some lamps, as few commands as there can be: bulbs of one group change together. A group stands for its lights
 * when all of them are meant. `also`: lamps that it may have besides, because the command changes nothing for them.
 */
export function lightTargets(hass: HassStates | undefined, lamps: readonly Bulbs[], groups: readonly string[] = [], also: readonly Bulbs[] = []) {
  const bulbs = (some: readonly Bulbs[]) => lightMembers(hass, some.flatMap(({ lights }) => lights));
  const exact = lamps.length > 1 && findLightGroup(hass, lamps.flatMap(({ lights }) => lights));
  if (exact) return [exact];
  const meant = new Set(bulbs(lamps));
  const fine = new Set([...meant, ...bulbs(also)]);
  const whole = groups.filter((id) => {
    const inside = lightMembers(hass, [id]);
    return !isMissing(stateOf(hass, id)) && inside.some((bulb) => meant.has(bulb)) && inside.every((bulb) => fine.has(bulb));
  });
  const done = new Set(lightMembers(hass, whole));
  return [...new Set([...whole, ...lamps.filter((lamp) => !bulbs([lamp]).every((bulb) => done.has(bulb))).flatMap((lamp) => lampTarget(hass, lamp))])];
}

/**
 * What a room's switch and dimmer act on. `ids`, for the dimmer and to turn it on: the lamps that are on, else every lamp that
 * answers. `off` turns all of them off.
 */
export function roomLights(hass: HassStates | undefined, { lamps = [], groups }: { lamps?: readonly Bulbs[]; groups?: readonly string[] } = {}) {
  const silent = lamps.filter((lamp) => lampState(hass, lamp).na);
  const known = lamps.filter((lamp) => !silent.includes(lamp));
  const on = known.filter((lamp) => lampState(hass, lamp).on);
  return { anyOn: on.length > 0, ids: lightTargets(hass, on.length ? on : known, groups, silent), off: lightTargets(hass, on, groups, lamps) };
}

export const lampsOn = (hass: HassStates | undefined, lamps: readonly Bulbs[]) => lamps.filter((lamp) => lampState(hass, lamp).on).length;
