// The rooms' lights as the panel shows them. Numbered lights of one kind ("Globe 1", "Globe 2", "Globe 3")
// become one tile: their light group when HA has one, else a made-up light "fx:<id>,<id>,…" whose state
// withGroups() adds to hass. No HTML here.

import { attrOf, stateObj, stateOf } from '../../shared/ha.ts';
import type { HassState, HassStates } from '../../shared/ha.ts';
import { findLightGroup } from '../../shared/lights.ts';
import { SCENE_ORDER } from './config.ts';
import type { LightRoom } from './config.ts';

export interface LightItem {
  id: string;
  name: string;
  n: number;
  ids?: string[];
}

export interface RoomScene {
  id: string;
  nm: string;
  k: string;
}

/** The ids behind a tile: the lights of a made-up "fx:" group, or the id itself. */
export const lightIds = (id: string) => (id.startsWith('fx:') ? id.slice(3).split(',') : [id]);

const nameOf = (hass: HassStates, id: string) => String(attrOf(hass, id, 'friendly_name') || id);

/** Room names are literal. Bulbs require a space after the name, scenes may omit it. */
function withoutRoom(full: string, room: string, space: boolean) {
  if (full.slice(0, room.length).toLowerCase() !== room.toLowerCase()) return full;
  const rest = full.slice(room.length);
  return space && !/^\s/.test(rest) ? full : rest.trimStart();
}

/** A room's lights: its group's members and its extra lights, by name (numbers in order). */
export function members(hass: HassStates, room: LightRoom) {
  const inGroup = attrOf(hass, room.group, 'entity_id');
  const ids = Array.isArray(inGroup) ? inGroup.filter((id: unknown): id is string => typeof id === 'string') : [room.group];
  (room.extra || []).forEach((id) => {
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
    const group = findLightGroup(hass, ids, room.group);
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

/** A room's scenes (not its "_off" scene): { id, nm, k }, in SCENE_ORDER, then A–Z. */
export function roomScenes(hass: HassStates, room: LightRoom, scenes = Object.keys(hass.states ?? {}).filter(id => id.startsWith('scene.'))): RoomScene[] {
  const prefix = `scene.${room.scenes}_`;
  const out: RoomScene[] = [];
  for (const id of scenes) {
    if (id.indexOf(prefix) !== 0 || /_off$/.test(id)) continue;
    const nm = withoutRoom(nameOf(hass, id), room.name, false).trim() || id;
    out.push({ id, nm, k: nm.toLowerCase() });
  }
  const rank = (k: string) => {
    const i = SCENE_ORDER.indexOf(k);
    return i < 0 ? 99 : i;
  };
  return out.sort((a, b) => rank(a.k) - rank(b.k) || a.nm.localeCompare(b.nm));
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
