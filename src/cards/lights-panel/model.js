// The rooms' lights as the panel shows them. Numbered lights of one kind ("Globe 1", "Globe 2", "Globe 3")
// become one tile: their light group when HA has one, else a made-up light "fx:<id>,<id>,…" whose state
// withGroups() adds to hass. No HTML here.

import { attrOf, stateObj, stateOf } from '../../shared/ha.js';
import { findLightGroup } from '../../shared/lights.js';
import { SCENE_ORDER } from './config.js';

/** The ids behind a tile: the lights of a made-up "fx:" group, or the id itself. */
export const lightIds = (id) => (String(id).indexOf('fx:') === 0 ? String(id).slice(3).split(',') : [id]);

const nameOf = (hass, id) => String(attrOf(hass, id, 'friendly_name') || id);

/** A room's lights: its group's members and its extra lights, by name (numbers in order). */
export function members(hass, room) {
  const inGroup = attrOf(hass, room.group, 'entity_id');
  const ids = Array.isArray(inGroup) ? inGroup.slice() : [];
  (room.extra || []).forEach((id) => {
    if (ids.indexOf(id) < 0) ids.push(id);
  });
  return ids.filter((id) => stateObj(hass, id)).sort((a, b) => nameOf(hass, a).localeCompare(nameOf(hass, b), undefined, { numeric: true }));
}

/**
 * A room's tiles: { id, name, n } for one light, { id, name, n, ids } for several of one kind.
 * `groups` caches the group found for each set of lights.
 */
export function roomItems(hass, room, split, groups) {
  const keep = (split || []).map((s) => String(s).toLowerCase());
  const byName = {};
  const order = [];
  members(hass, room).forEach((id) => {
    const full = nameOf(hass, id);
    const short = full.replace(new RegExp(`^${room.name}\\s+`, 'i'), ''); // "Living room quad 1" → "quad 1"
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
    const ids = byName[name];
    if (ids.length === 1) return { id: ids[0], name, n: 1 };
    const key = ids.slice().sort().join(',');
    if (groups[key] === undefined) groups[key] = findLightGroup(hass, ids, room.group);
    return { id: groups[key] || `fx:${ids.join(',')}`, name, n: ids.length, ids };
  });
}

/** hass with a state for each made-up group: on when any of its lights is, their average brightness, the first one's look. */
export function withGroups(hass, rooms, split, groups) {
  const states = Object.assign({}, hass.states);
  rooms.forEach((room) =>
    roomItems(hass, room, split, groups).forEach((item) => {
      if (item.id.indexOf('fx:') !== 0) return;
      const list = item.ids.map((id) => hass.states[id]).filter(Boolean);
      const on = list.filter((s) => s.state === 'on');
      const look = (on[0] || list[0] || { attributes: {} }).attributes;
      const dimmed = on.filter((s) => s.attributes.brightness != null);
      const sameEffects = list.every((s) => JSON.stringify(s.attributes.effect_list || []) === JSON.stringify(look.effect_list || []));
      states[item.id] = {
        entity_id: item.id,
        state: on.length ? 'on' : list.every((s) => s.state === 'unavailable') ? 'unavailable' : 'off',
        attributes: Object.assign({}, look, {
          friendly_name: item.name,
          entity_id: item.ids,
          effect_list: sameEffects ? look.effect_list : undefined,
          brightness: dimmed.length ? Math.round(dimmed.reduce((sum, s) => sum + s.attributes.brightness, 0) / dimmed.length) : undefined,
          min_color_temp_kelvin: Math.max(...list.map((s) => s.attributes.min_color_temp_kelvin || 2e3)),
          max_color_temp_kelvin: Math.min(...list.map((s) => s.attributes.max_color_temp_kelvin || 6500)),
        }),
      };
    }),
  );
  return Object.assign({}, hass, { states });
}

/** A room's scenes (not its "_off" scene): { id, nm, k }, in SCENE_ORDER, then A–Z. */
export function roomScenes(hass, room) {
  const prefix = `scene.${room.scenes}_`;
  const out = [];
  for (const id in hass.states) {
    if (id.indexOf(prefix) !== 0 || /_off$/.test(id)) continue;
    const nm = nameOf(hass, id).replace(new RegExp(`^${room.name}\\s*`, 'i'), '').trim() || id;
    out.push({ id, nm, k: nm.toLowerCase() });
  }
  const rank = (k) => {
    const i = SCENE_ORDER.indexOf(k);
    return i < 0 ? 99 : i;
  };
  return out.sort((a, b) => rank(a.k) - rank(b.k) || a.nm.localeCompare(b.nm));
}

/** Every light in every room, once. */
export function allLights(hass, rooms) {
  const out = [];
  rooms.forEach((room) =>
    members(hass, room).forEach((id) => {
      if (out.indexOf(id) < 0) out.push(id);
    }),
  );
  return out;
}

/** Whether a light (or a made-up group) is on. */
export const isOn = (hass, id) => stateOf(hass, id) === 'on';
