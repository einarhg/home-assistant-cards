// What the panel for one lamp shows (adjust.ts): the bulbs it is made of, and what they have in common. No HTML here.

import { attrOf, stateObj, stateOf } from '../../core/ha.ts';
import type { HassState, HassStates } from '../../core/ha.ts';
import { cap } from '../../core/text.ts';
import { lampState, lampTarget } from '../../devices/light/lamps.ts';
import { brightnessPct, canBlink, hasColor, hasColorTemp, lightMembers, showsColor } from '../../devices/light/lights.ts';
import { nameOf } from '../../devices/light/scenes.ts';
import type { HomeLamp } from '../../home/home.ts';
import { asOneLight } from './model.ts';

/** One light of a lamp that has several. `name`: what tells it from the others. `full`: what Home Assistant calls it. */
export interface Bulb { id: string; name: string; full: string }

/** Names without the words that all of them start with: "Kitchen spot 1" and "Kitchen spot 2" are 1 and 2. Numbers, when nothing tells them apart. */
function shortNames(names: readonly string[]) {
  const words = names.map((name) => name.trim().split(/\s+/));
  const alike = (n: number) => words.every((some) => some.length > n + 1 && some[n]!.toLowerCase() === words[0]![n]!.toLowerCase());
  let same = 0;
  while (alike(same)) same++;
  const short = words.map((some) => cap(some.slice(same).join(' ')));
  return new Set(short).size === short.length ? short : names.map((_, n) => String(n + 1));
}

/** The bulbs that a lamp is made of, by name and numbers in order. None for a lamp that is one light. */
export function bulbsOf(hass: HassStates | undefined, lights: readonly string[]): Bulb[] {
  const ids = lightMembers(hass, lights).filter((id) => stateObj(hass, id));
  if (!hass || ids.length < 2) return [];
  const bulbs = ids.map((id) => ({ id, full: nameOf(hass, id) })).sort((a, b) => a.full.localeCompare(b.full, undefined, { numeric: true }));
  const names = shortNames(bulbs.map(({ full }) => full));
  return bulbs.map((bulb, n) => ({ ...bulb, name: names[n]! }));
}

/** The white or the colour that some lights have. What is missing they don't agree on, or all of them are off. */
export interface Look { colour: boolean; kelvin?: number | undefined; hue?: number | undefined; strength?: number | undefined }

/** How far apart two hues are, around the wheel. */
export const hueGap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

export function lookOf(hass: HassStates | undefined, ids: readonly string[]): Look {
  const members = lightMembers(hass, ids).filter((id) => hasColor(hass, id) || hasColorTemp(hass, id));
  const on = members.filter((id) => stateOf(hass, id) === 'on');
  const colours = on.map((id) => showsColor(hass, id));
  // Without a light that is on, it is about whites where there are any.
  const colour = colours[0] ?? !members.some((id) => hasColorTemp(hass, id));
  if (!on.length || colours.some((one) => one !== colour)) return { colour };
  // Bulbs of two kinds are never at exactly the same.
  const agreed = (values: readonly number[], near: (a: number, b: number) => boolean) =>
    (values.every((value) => Number.isFinite(value) && near(value, values[0]!)) ? values[0] : undefined);
  const within = (gap: number) => (a: number, b: number) => Math.abs(a - b) <= gap;
  if (!colour) return { colour, kelvin: agreed(on.map((id) => Number(attrOf(hass, id, 'color_temp_kelvin') ?? NaN)), within(100)) };
  const hs = on.map((id) => {
    const said = attrOf(hass, id, 'hs_color');
    return Array.isArray(said) ? said.map(Number) : [];
  });
  return {
    colour, hue: agreed(hs.map(([hue]) => hue ?? NaN), (a, b) => hueGap(a, b) <= 6), strength: agreed(hs.map(([, strength]) => strength ?? NaN), within(10)),
  };
}

/** A lamp, or the `whole` of a room, whose lamps each have a panel of their own. */
export type Lights = Pick<HomeLamp, 'name' | 'lights'> & { whole?: boolean };

export interface Adjusted {
  /** The lamp, or the room. */
  name: string;
  /** What is set: the lights as one, how bright they are, the look they share, and how many they are. */
  light: HassState;
  pct: number;
  look: Look;
  count: number;
  /** The bulbs to choose from, and the picked one. Without it, it is about all of them. */
  bulbs: (Bulb & ReturnType<typeof lampState>)[];
  picked?: (Bulb & { blinks: boolean }) | undefined;
}

/** `bulb`: the light that is picked in the lamp. Nothing when no light is known. */
export function adjusted(hass: HassStates | undefined, { name, lights, whole }: Lights, bulb?: string): Adjusted | undefined {
  const bulbs = whole ? [] : bulbsOf(hass, lights).map((one) => ({ ...one, ...lampState(hass, { lights: [one.id] }) }));
  const one = bulbs.find(({ id }) => id === bulb);
  const ids = one ? [one.id] : lampTarget(hass, { lights });
  const light = asOneLight(hass, ids);
  return light && {
    name, light, pct: brightnessPct(hass, ids), look: lookOf(hass, ids), count: lightMembers(hass, ids).filter((id) => stateObj(hass, id)).length, bulbs,
    picked: one && { id: one.id, name: one.name, full: one.full, blinks: canBlink(hass, one.id) },
  };
}
