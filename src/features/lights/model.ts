// The rooms' lights as the panel shows them. The list has a row per room of the floor plan, with the lamps the Home
// Map counts. In the open room, numbered lights of one kind ("Globe 1", "Globe 2", "Globe 3")
// become one tile: their light group when HA has one, else a made-up light "fx:<id>,<id>,…" whose state
// withGroups() adds to hass. No HTML here.

import { attrOf, stateObj, stateOf } from '../../core/ha.ts';
import type { HassState, HassStates } from '../../core/ha.ts';
import { findLightGroup, lightMembers } from '../../devices/light/lights.ts';
import type { Home, Lamp, Room } from '../../home/home.ts';
import { nameOf, withoutRoom } from '../../devices/light/scenes.ts';

/** A room with its light or group of lights, extra lights outside the group, and the prefix of its scenes. */
export type LightRoom = Pick<Room, 'name' | 'icon' | 'moreLights' | 'scenes'> & { id?: string; light: string };

export interface LightItem {
  id: string;
  name: string;
  n: number;
  ids?: string[];
}

/** A row of the list: a room and its lamps. */
export interface LightRow {
  id: string;
  name: string;
  icon?: string | undefined;
  lamps: Pick<Lamp, 'name' | 'icon' | 'lights' | 'hideOffline'>[];
}

/** The floor plan's rooms with lamps, then the rooms whose lights aren't on the plan. */
export function lightRows({ floors, lit }: Pick<Home, 'floors' | 'lit'>): LightRow[] {
  const plan = floors.flatMap((floor) => floor.rooms).filter((room) => room.lamps.length);
  const others = lit.filter((room) => !plan.some(({ id }) => id === room.id));
  return [
    ...plan.map(({ id, name, icon, lamps }) => ({ id, name, icon, lamps })),
    ...others.map(({ id, name, icon, light, moreLights }) => ({
      id, name, icon, lamps: [{ name, icon, lights: [light, ...moreLights], hideOffline: false }],
    })),
  ];
}

/** One id for several lights: their light group when HA has one, else a made-up group. */
const groupId = (hass: HassStates, ids: string[]) => (ids.length === 1 ? ids[0]! : findLightGroup(hass, ids) || `fx:${ids.join(',')}`);

/** What the open room shows: its light group with its tiles, or for a room without a group its lamps on the plan. */
export function openRoom(hass: HassStates, row: LightRow, rooms: LightRoom[], split?: string[]) {
  const room = rooms.find(({ id }) => id === row.id);
  if (room) return { room, items: roomItems(hass, room, split), made: [] };
  const item = (name: string, ids: string[]): LightItem => ({ id: groupId(hass, ids), name, n: ids.length, ids });
  const whole = item(row.name, [...new Set(row.lamps.flatMap(({ lights }) => lights))]);
  return {
    room: { name: row.name, icon: row.icon, light: whole.id, moreLights: [] } satisfies LightRoom,
    items: row.lamps.map((lamp) => item(lamp.name, lamp.lights)),
    made: [whole],
  };
}

/** Every light on the page that is on: the rows' lamps and the rooms' groups. */
export function litLights(hass: HassStates, rows: LightRow[], rooms: LightRoom[]) {
  const ids = [...rows.flatMap((row) => row.lamps.flatMap((lamp) => lamp.lights)), ...allLights(hass, rooms)];
  return lightMembers(hass, ids).filter((id) => isOn(hass, id));
}

/** The ids behind a tile: the lights of a made-up "fx:" group, or the id itself. */
export const lightIds = (id: string) => (id.startsWith('fx:') ? id.slice(3).split(',') : [id]);

/** A room's lights: its group's members and its extra lights, by name (numbers in order). */
export function members(hass: HassStates, room: LightRoom) {
  const inGroup = attrOf(hass, room.light, 'entity_id');
  const ids = Array.isArray(inGroup) ? inGroup.filter((id: unknown): id is string => typeof id === 'string') : [room.light];
  room.moreLights.forEach((id) => {
    if (ids.indexOf(id) < 0) ids.push(id);
  });
  return ids.filter((id) => stateObj(hass, id)).sort((a, b) => nameOf(hass, a).localeCompare(nameOf(hass, b), undefined, { numeric: true }));
}

/**
 * A room's tiles: { id, name, n } for one light, { id, name, n, ids } for several of one kind.
 */
export function roomItems(hass: HassStates, room: LightRoom, split?: string[]): LightItem[] {
  const keep = (split || []).map((s) => String(s).toLowerCase());
  const byName: Record<string, string[]> = {};
  const order: string[] = [];
  members(hass, room).forEach((id) => {
    const full = nameOf(hass, id);
    const short = withoutRoom(full, room.name, true); // "Living room quad 1" → "quad 1"
    const name0 = /^\d+$/.test(short) ? full : short;
    const name = name0.charAt(0).toUpperCase() + name0.slice(1);
    const kind = name.replace(/\s*\d+$/, ''); // "Quad 1" → "Quad"
    const tile = kind !== name && keep.indexOf(kind.toLowerCase()) < 0 ? kind : name;
    if (!byName[tile]) {
      byName[tile] = [];
      order.push(tile);
    }
    byName[tile].push(id);
  });
  return order.map((name) => {
    const ids = byName[name]!;
    if (ids.length === 1) return { id: ids[0]!, name, n: 1 };
    const group = findLightGroup(hass, ids, room.light);
    return { id: group || `fx:${ids.join(',')}`, name, n: ids.length, ids };
  });
}

/** hass with a state for each made-up group: on when any of its lights is, their average brightness, the first one's look. */
export function withGroups<H extends HassStates>(hass: H, itemsByRoom: LightItem[][]) {
  const states: Record<string, HassState | undefined> = { ...hass.states };
  itemsByRoom.forEach((items) =>
    items.forEach((item) => {
      if (item.id.indexOf('fx:') !== 0 || !item.ids) return;
      const list = item.ids.map((id) => hass.states?.[id]).filter((s): s is HassState => s != null);
      const on = list.filter((s) => s.state === 'on');
      const look = (on[0] || list[0])?.attributes ?? {};
      const dimmed = on.filter((s) => s.attributes?.brightness != null);
      const sameEffects = list.every((s) => JSON.stringify(s.attributes?.effect_list || []) === JSON.stringify(look.effect_list || []));
      states[item.id] = {
        entity_id: item.id,
        state: on.length ? 'on' : list.every((s) => s.state === 'unavailable') ? 'unavailable' : 'off',
        attributes: Object.assign({}, look, {
          friendly_name: item.name,
          entity_id: item.ids,
          effect_list: sameEffects ? look.effect_list : undefined,
          brightness: dimmed.length ? Math.round(dimmed.reduce((sum, s) => sum + Number(s.attributes?.brightness), 0) / dimmed.length) : undefined,
          min_color_temp_kelvin: Math.max(...list.map((s) => Number(s.attributes?.min_color_temp_kelvin || 2e3))),
          max_color_temp_kelvin: Math.min(...list.map((s) => Number(s.attributes?.max_color_temp_kelvin || 6500))),
        }),
      };
    }),
  );
  return { ...hass, states };
}

/** Every light in every room, once. */
export function allLights(hass: HassStates, rooms: LightRoom[]) {
  const out: string[] = [];
  rooms.forEach((room) =>
    members(hass, room).forEach((id) => {
      if (out.indexOf(id) < 0) out.push(id);
    }),
  );
  return out;
}

/** Whether a light (or a made-up group) is on. */
export const isOn = (hass: HassStates, id: string) => stateOf(hass, id) === 'on';
