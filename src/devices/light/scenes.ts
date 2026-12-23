// A room's scenes: which ones it has, their order and their icons.

import { attrOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { HUE_SCENES } from './hue.ts';

export interface RoomScene {
  id: string;
  name: string;
  icon: string;
}

/** Well-known scene names in lower case, with their icons, in the order they are listed. Others come after, A–Z. */
const KNOWN = Object.keys(HUE_SCENES);

export const nameOf = (hass: HassStates, id: string) => String(attrOf(hass, id, 'friendly_name') || id);

/** Room names are literal. Bulbs require a space after the name, scenes may omit it. */
export function withoutRoom(full: string, room: string, space: boolean) {
  if (full.slice(0, room.length).toLowerCase() !== room.toLowerCase()) return full;
  const rest = full.slice(room.length);
  return space && !/^\s/.test(rest) ? full : rest.trimStart();
}

/** The scenes named scene.<prefix>_*, without its "_off" scene. */
export function sceneIds(hass: HassStates | undefined, prefix?: string) {
  if (!prefix) return [];
  const start = `scene.${prefix}_`;
  return Object.keys(hass?.states ?? {}).filter((id) => id.startsWith(start) && !id.endsWith('_off'));
}

export function roomScenes(hass: HassStates, room: { name: string; scenes?: string | undefined }): RoomScene[] {
  const rank = (name: string) => {
    const i = KNOWN.indexOf(name.toLowerCase());
    return i < 0 ? KNOWN.length : i;
  };
  return sceneIds(hass, room.scenes).map((id) => {
    const name = withoutRoom(nameOf(hass, id), room.name, false).trim() || id;
    return { id, name, icon: HUE_SCENES[name.toLowerCase()] ?? 'mdi:palette' };
  }).sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
}
