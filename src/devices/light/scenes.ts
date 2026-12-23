// A room's Hue scenes: which ones it has, their order and their icons. Used by the lights panel and the
// Living Room panel.

import { attrOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';

/** Hue scene names in the order the room cards list them (others after these, A–Z), with their icons. */
export const SCENE_ORDER = ['energize', 'concentrate', 'bright', 'read', 'natural light', 'chill', 'relax', 'orange fields', 'rest', 'nightlight'];
export const SCENE_ICONS: Record<string, string | undefined> = {
  energize: 'mdi:lightning-bolt',
  concentrate: 'mdi:target',
  bright: 'mdi:brightness-7',
  read: 'mdi:book-open-variant',
  'natural light': 'mdi:white-balance-sunny',
  chill: 'mdi:coffee',
  relax: 'mdi:weather-sunset',
  'orange fields': 'mdi:flower-tulip',
  rest: 'mdi:power-sleep',
  nightlight: 'mdi:weather-night',
};

export interface RoomScene {
  id: string;
  nm: string;
  k: string;
}

/** A room's scenes are scene.<prefix>_*: the prefix its profile names, else its light group's own id. */
export const scenePrefix = (room: { scenes?: string | undefined; light?: string | undefined }) =>
  room.scenes || (room.light ?? '').replace(/^light\./, '');

export const nameOf = (hass: HassStates, id: string) => String(attrOf(hass, id, 'friendly_name') || id);

/** Room names are literal. Bulbs require a space after the name, scenes may omit it. */
export function withoutRoom(full: string, room: string, space: boolean) {
  if (full.slice(0, room.length).toLowerCase() !== room.toLowerCase()) return full;
  const rest = full.slice(room.length);
  return space && !/^\s/.test(rest) ? full : rest.trimStart();
}

/** A room's scenes (not its "_off" scene): { id, nm, k }, in SCENE_ORDER, then A–Z. */
export function roomScenes(hass: HassStates, room: { name: string; scenes: string }, scenes = Object.keys(hass.states ?? {}).filter(id => id.startsWith('scene.'))): RoomScene[] {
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
