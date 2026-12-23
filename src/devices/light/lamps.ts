// The lamps on the floor plan: each has one light or several, and is on when any of them is.

import { isMissing, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import type { Lamp } from '../../home/home.ts';
import { rgbOf } from '../../ui/colors.ts';
import { WARM_RGB, brightnessPct, findLightGroup, lightRgb } from './lights.ts';

type Bulbs = Pick<Lamp, 'lights' | 'colours'>;

/** The colour of one of a lamp's bulbs: its settings know it, or it is what the lamp says (`said`). */
export const bulbRgb = ({ colours }: Pick<Lamp, 'colours'>, n: number, said: number[]) => (colours ? rgbOf(colours[n % colours.length]!) : said);

/**
 * A lamp's state: na (all its lights unavailable), on, pct (brightness 1–100 of the brightest light),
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
  return { on: true, pct: Math.max(...on.map((id) => brightnessPct(hass, id))), rgb, n: on.length, of: known.length };
}

/** What to switch for a lamp: its light, or the light group with exactly its lights, else all its lights. */
export function lampTarget(hass: HassStates | undefined, { lights }: Bulbs) {
  if (lights.length === 1) return lights;
  const group = findLightGroup(hass, lights);
  return group ? [group] : lights;
}

/** What a room's switch and dimmer act on: the lamps that are on, else every lamp that answers. A group with exactly their
 *  lights stands for them, so they change together. */
export function roomLights(hass: HassStates | undefined, lamps: readonly Bulbs[] = []) {
  const known = lamps.filter((lamp) => !lampState(hass, lamp).na);
  const on = known.filter((lamp) => lampState(hass, lamp).on);
  const some = on.length ? on : known;
  const group = some.length > 1 && findLightGroup(hass, some.flatMap(({ lights }) => lights));
  return { anyOn: on.length > 0, ids: group ? [group] : some.flatMap((lamp) => lampTarget(hass, lamp)) };
}

export const lampsOn = (hass: HassStates | undefined, lamps: readonly Bulbs[]) => lamps.filter((lamp) => lampState(hass, lamp).on).length;
