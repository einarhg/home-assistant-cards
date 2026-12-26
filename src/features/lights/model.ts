// The rooms' lights as the cards show them: which rooms there are, and the lamps of the open one. A lamp on the floor plan
// is the same lamp everywhere. Lights that aren't on it go by their names, and numbered ones of one kind ("Globe 1",
// "Globe 2") are one lamp. No HTML here.

import { attrOf, stateObj, stateOf } from '../../core/ha.ts';
import type { HassState, HassStates } from '../../core/ha.ts';
import { cap } from '../../core/text.ts';
import { lampState } from '../../devices/light/lamps.ts';
import { brightnessOf, brightnessPct, lightMembers, lightTree } from '../../devices/light/lights.ts';
import { nameOf, sceneIds, withoutRoom } from '../../devices/light/scenes.ts';
import { lampsOf, lampsOnPlan, roomLamp } from '../../home/home.ts';
import type { Home, HomeLamp, Room } from '../../home/home.ts';

/** A room and the lamps that count as its light. A room of the floor plan is one. */
export type LightRow = Pick<Room, 'id' | 'name' | 'icon' | 'scenes' | 'favourites'> & { lamps: HomeLamp[] };
export interface LightList { rows: LightRow[]; row: LightRow }
type LitRoom = Home['lit'][number];

/** The floor plan's rooms with lamps, then the rooms whose lights aren't on the plan. */
export function lightRows({ floors, lit }: Pick<Home, 'floors' | 'lit'>): LightRow[] {
  const plan = floors.flatMap((floor) => floor.rooms).filter((room) => room.lamps.length);
  const others = lit.filter((room) => !plan.some(({ id }) => id === room.id));
  return [...plan, ...others.map((room) => ({ ...room, lamps: [roomLamp(room)] }))];
}

/** The plan and the lights list share one traversal. The list includes undrawn rooms and its all-off
 * control reads every group. A room sheet also shows unplaced lights and scenes. */
export function watchedLights(hass: HassStates | undefined, home: Home, sheet?: Room, list?: LightList) {
  const lamps = list ? list.rows.flatMap(({ lamps }) => lamps) : lampsOf(home);
  const groups = list ? home.lit : home.lit.filter(({ id }) => id === sheet?.id);
  const roots = [...lamps, ...groups.map(roomLamp)].flatMap(({ lights }) => lights);
  return [...lightTree(hass, roots).ids, ...sceneIds(hass, sheet), ...(list ? sceneIds(hass, list.row) : [])];
}

/** A room's lights: its group's members and its extra lights, by name (numbers in order). */
export function members(hass: HassStates, { light, moreLights }: Pick<LitRoom, 'light' | 'moreLights'>) {
  const inGroup = attrOf(hass, light, 'entity_id');
  const ids = Array.isArray(inGroup) ? inGroup.filter((id: unknown): id is string => typeof id === 'string') : [light];
  return [...new Set([...ids, ...moreLights])].filter((id) => stateObj(hass, id))
    .sort((a, b) => nameOf(hass, a).localeCompare(nameOf(hass, b), undefined, { numeric: true }));
}

/** Lights as lamps, by their names without the room's. Numbered ones are one lamp, unless `separate` has their kind. */
export function namedLamps(hass: HassStates, room: string, ids: readonly string[], separate: readonly string[] = []): HomeLamp[] {
  const apart = separate.map((kind) => kind.toLowerCase());
  const byName = new Map<string, string[]>();
  for (const id of ids) {
    const full = nameOf(hass, id);
    const short = withoutRoom(full, room, true); // "Living room quad 1" is "quad 1"
    const name = cap(/^\d+$/.test(short) ? full : short);
    const kind = name.replace(/\s*\d+$/, '');
    const lamp = kind !== name && !apart.includes(kind.toLowerCase()) ? kind : name;
    byName.set(lamp, [...(byName.get(lamp) ?? []), id]);
  }
  return [...byName].map(([name, lights]) => ({ name, lights, hideOffline: false }));
}

/** The lamps of the open room: the ones that count, then lights of its group that are no lamp on the plan. */
export function lampsIn(hass: HassStates, { id, name, lamps }: LightRow, home: Pick<Home, 'floors' | 'lit' | 'separateLights'>): HomeLamp[] {
  const room = home.lit.find((r) => r.id === id);
  if (!room) return lamps;
  const planned = lampsOnPlan(home);
  const drawn = new Set(lightMembers(hass, planned.flatMap(({ lights }) => lights)));
  const others = members(hass, room).filter((light) => !lightMembers(hass, [light]).every((bulb) => drawn.has(bulb)));
  return [...lamps.filter((lamp) => planned.some((other) => other.lights === lamp.lights)), ...namedLamps(hass, name, others, home.separateLights)];
}

/** Without the ones that hide while they are offline, such as Christmas lights. */
export const lampsShown = (hass: HassStates | undefined, lamps: readonly HomeLamp[]) => lamps.filter((lamp) => !lamp.hideOffline || !lampState(hass, lamp).na);

/** What some lamps are at together: how many are on, how bright their bulbs are, and the colour of the first. */
export function together(hass: HassStates | undefined, lamps: readonly Pick<HomeLamp, 'lights' | 'colours'>[]) {
  const lit = lamps.map((lamp) => lampState(hass, lamp)).filter(({ on }) => on);
  return { lit: lit.length, level: brightnessPct(hass, lamps.flatMap(({ lights }) => lights)), rgb: lit[0]?.rgb };
}

/** Every light on the page that is on: the rows' lamps and the rooms' groups. */
export function litLights(hass: HassStates, rows: LightRow[], rooms: LitRoom[]) {
  const ids = [...rows.flatMap((row) => row.lamps.flatMap((lamp) => lamp.lights)), ...rooms.flatMap((room) => members(hass, room))];
  return lightMembers(hass, ids).filter((id) => stateOf(hass, id) === 'on');
}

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
