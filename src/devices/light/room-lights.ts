// Which lights a room has: the one rule that every card follows. A room's lights are its group and the lights beside it in the
// settings, and its lamps on the floor plan. All of them go with the room's power button, except what the home takes out of that
// (`lights_apart`). A lamp on the plan is the same lamp everywhere. Lights that aren't on it go by their names, and numbered
// ones of one kind ("Globe 1", "Globe 2") are one lamp.

import { isMissing, attrOf, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { say, sayCount } from '../../core/say.ts';
import { cap } from '../../core/text.ts';
import { lightGroups, lightRooms } from '../../home/home.ts';
import type { Home, HomeLamp, Lamp, Room } from '../../home/home.ts';
import type { CardHost } from '../../ui/host.ts';
import { lampState, lightTargets } from './lamps.ts';
import { lightMembers, switchLights } from './lights.ts';
import { nameOf, withoutRoom } from './scenes.ts';

type Rooms = Pick<Home, 'floors' | 'rooms' | 'separateLights'>;
type AnyRoom = Room & { lamps?: readonly Lamp[] };

/** A room and its lamps. */
export type LightRow = Pick<Room, 'id' | 'name' | 'icon' | 'scenes' | 'favourites'> & {
  /** What its power button and its bar set, and what counts as its light. */
  lamps: HomeLamp[];
  /** The ones the home takes out of that. They only have buttons of their own. */
  apart: HomeLamp[];
  /** Its group and the lights beside it. A command to a group changes its bulbs together. */
  groups: string[];
};

/** Every lamp of a room, the ones that go with its power button first. */
export const lampsIn = ({ lamps, apart }: Pick<LightRow, 'lamps' | 'apart'>) => [...lamps, ...apart];

/** Lights as lamps, by their names without the room's. Numbered ones are one lamp, unless `separate` has their kind. */
export function namedLamps(hass: HassStates, room: string, ids: readonly string[], separate: readonly string[] = []): HomeLamp[] {
  const alone = separate.map((kind) => kind.toLowerCase());
  const byName = new Map<string, string[]>();
  for (const id of ids) {
    const full = nameOf(hass, id);
    const short = withoutRoom(full, room, true); // "Living room quad 1" is "quad 1"
    const name = cap(/^\d+$/.test(short) ? full : short);
    const kind = name.replace(/\s*\d+$/, '');
    const lamp = kind !== name && !alone.includes(kind.toLowerCase()) ? kind : name;
    byName.set(lamp, [...(byName.get(lamp) ?? []), id]);
  }
  return [...byName].map(([name, lights]) => ({ name, lights, hideOffline: false }));
}

/** The lights of some groups that Home Assistant knows, by name, numbers in order. */
function members(hass: HassStates, groups: readonly string[]) {
  const ids = groups.flatMap((id) => {
    const inGroup = attrOf(hass, id, 'entity_id');
    return Array.isArray(inGroup) ? inGroup.filter((one: unknown): one is string => typeof one === 'string') : [id];
  });
  return [...new Set(ids)].filter((id) => stateObj(hass, id))
    .sort((a, b) => nameOf(hass, a).localeCompare(nameOf(hass, b), undefined, { numeric: true }));
}

function rowOf(hass: HassStates, home: Rooms, room: AnyRoom): LightRow {
  const { id, name, icon, scenes, favourites, light, moreLights, lightsApart } = room;
  const bulbs = (lamps: readonly Pick<HomeLamp, 'lights'>[]) => lightMembers(hass, lamps.flatMap(({ lights }) => lights));
  const groups = [...(light ? [light] : []), ...moreLights];
  const grouped = new Set(lightMembers(hass, groups));
  const own = room.lamps ?? [];
  const others = home.floors.flatMap(({ rooms }) => rooms).filter((other) => other.id !== id);
  // Rooms that share one light share it out as the plan does: each lamp goes with the room it is drawn in.
  const theirs = others.filter((other) => light && other.light === light).flatMap(({ lamps }) => lamps);
  // A lamp elsewhere on the plan that is in this room's group goes with both.
  const elsewhere = others.flatMap(({ lamps }) => lamps).filter((lamp) => !theirs.includes(lamp) && bulbs([lamp]).every((bulb) => grouped.has(bulb)));
  const drawn = new Set(bulbs([...own, ...elsewhere, ...theirs]));
  const taken = new Set(lightMembers(hass, lightsApart));
  const undrawn = members(hass, groups).flatMap((one) => {
    const inside = lightMembers(hass, [one]);
    const left = inside.filter((bulb) => !drawn.has(bulb));
    const mixed = left.some((id) => taken.has(id)) && left.some((id) => !taken.has(id));
    return left.length === inside.length && !mixed ? [one] : left;
  });
  const isApart = ({ lights }: Pick<HomeLamp, 'lights'>) => lightMembers(hass, lights).some((bulb) => taken.has(bulb));
  const planned = [...own, ...elsewhere];
  const named = (apart: boolean) => namedLamps(hass, name, undrawn.filter((one) => isApart({ lights: [one] }) === apart), home.separateLights);
  const lamps = [...planned.filter((lamp) => !isApart(lamp)), ...named(false)];
  const apart = [...planned.filter(isApart), ...named(true)];
  // Nothing of its own is known: its light stands for the room, and says that it is offline or drawn in another one.
  if (!lamps.length && !apart.length && groups.length) lamps.push({ name, icon, lights: groups, hideOffline: false });
  return { id, name, icon, scenes, favourites, lamps, apart, groups };
}

const planRooms = ({ floors }: Pick<Home, 'floors'>) => floors.flatMap(({ rooms }) => rooms);

/** The floor plan's rooms with lamps, then the rooms whose lights aren't on the plan. */
export function lightRows(hass: HassStates | undefined, home: Rooms): LightRow[] {
  const plan = planRooms(home).filter(({ lamps }) => lamps.length);
  const others = lightRooms(home).filter((room) => !plan.some(({ id }) => id === room.id));
  return [...plan, ...others].map((room) => rowOf(hass ?? {}, home, room));
}

/** One room's. Without a light it has no lamps. */
export const lightRow = (hass: HassStates | undefined, home: Rooms, room: Room): LightRow =>
  rowOf(hass ?? {}, home, planRooms(home).find(({ id }) => id === room.id) ?? room);

/** Every lamp of the home once, whether it goes with a room's power button or not. */
export function lampsOf(hass: HassStates | undefined, home: Rooms): HomeLamp[] {
  const seen = new Set<string>();
  return lightRows(hass, home).flatMap(lampsIn).filter(({ lights }) => {
    const bulbs = lightMembers(hass, lights);
    const known = bulbs.every((bulb) => seen.has(bulb));
    bulbs.forEach((bulb) => seen.add(bulb));
    return !known;
  });
}

export function unavailableLights(hass: HassStates | undefined, lamps: readonly HomeLamp[]) {
  return lamps.filter(lamp => !(lamp.hideOffline && lampState(hass, lamp).na)
    && lightMembers(hass, lamp.lights).some(id => isMissing(stateOf(hass, id)))).length;
}

/** Turns off every light of the home that is on, the rooms' groups as one. */
export function allLightsOff(card: Pick<CardHost, 'home' | 'hass' | 'toast' | 'report' | 'call'>, message: string) {
  const { hass, home } = card;
  const lamps = lampsOf(hass, home);
  const lit = lightMembers(hass, lamps.flatMap(({ lights }) => lights)).filter((id) => stateOf(hass, id) === 'on');
  const missing = unavailableLights(hass, lamps);
  if (!lit.length) return card.toast(missing ? sayCount(missing, '{n} light unavailable|{n} lights unavailable') : say('Already dark'));
  const groups = lightGroups(home);
  const ids = lightTargets(hass, lamps.filter((lamp) => lampState(hass, lamp).on), groups, lamps);
  void card.report(card.call(...switchLights('off', ids)), message);
}
