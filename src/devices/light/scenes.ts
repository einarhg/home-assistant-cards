// A room's scenes: which ones it has, their order and their icons.

import { attrOf, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { cap } from '../../core/text.ts';
import type { Call } from '../facts.ts';
import { HUE_SCENES } from './hue.ts';

export interface RoomScene {
  id: string;
  name: string;
  icon: string;
}

/** Well-known scene names in lower case, in the order they have until they are used. Others come after, A–Z. */
const KNOWN = Object.keys(HUE_SCENES);

export const sceneCall = (id: string): Call => ['scene', 'turn_on', { entity_id: id }];
/** The scene that a command picks, if it is one that does. */
export const sceneOf = ([domain, service, { entity_id: id }]: Call) => (domain === 'scene' && service === 'turn_on' && typeof id === 'string' ? id : undefined);

export const nameOf = (hass: HassStates, id: string) => String(attrOf(hass, id, 'friendly_name') || id);

/** Room names are literal. Bulbs require a space after the name, scenes may omit it. */
export function withoutRoom(full: string, room: string, space: boolean) {
  if (full.slice(0, room.length).toLowerCase() !== room.toLowerCase()) return full;
  const rest = full.slice(room.length);
  return space && !/^\s/.test(rest) ? full : rest.trimStart();
}

/** The home's favourites of a room, whatever they are called, and the scenes named scene.<scenes>_*, without its "_off" scene. */
export function sceneIds(hass: HassStates | undefined, { scenes, favourites = [] }: Partial<Pick<SceneRoom, 'scenes' | 'favourites'>> = {}) {
  const all = Object.keys(hass?.states ?? {});
  const chosen = favourites.map(({ entity }) => entity).filter((id) => all.includes(id));
  return [...new Set([...chosen, ...(scenes ? all.filter((id) => id.startsWith(`scene.${scenes}_`) && !id.endsWith('_off')) : [])])];
}

/** What the scenes of a room are called, and which of them the home put first. */
export interface SceneRoom {
  id: string;
  name: string;
  scenes?: string | undefined;
  favourites: readonly { entity: string; name: string; icon?: string | undefined }[];
}

/** The home's favourites, then the scenes used last. Home Assistant keeps when it turned a scene on as its state. */
export function roomScenes(hass: HassStates | undefined, { name: roomName, scenes, favourites }: Omit<SceneRoom, 'id'>): RoomScene[] {
  if (!hass) return [];
  const rank = (name: string) => {
    const i = KNOWN.indexOf(name.toLowerCase());
    return i < 0 ? KNOWN.length : i;
  };
  const used = (id: string) => Date.parse(stateOf(hass, id)) || 0;
  const place = (id: string) => (favourites.findIndex(({ entity }) => entity === id) + 1) || favourites.length + 1;
  return sceneIds(hass, { scenes, favourites }).map((id) => {
    const favourite = favourites.find(({ entity }) => entity === id);
    const name = favourite?.name ?? (withoutRoom(nameOf(hass, id), roomName, false).trim() || id);
    return { id, name: cap(name), icon: favourite?.icon ?? HUE_SCENES[name.toLowerCase()] ?? 'mdi:palette' };
  }).sort((a, b) => place(a.id) - place(b.id) || used(b.id) - used(a.id) || rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
}

/** The scenes of the open room. They keep their places until it is opened again: a button mustn't move when it is used. */
export class SceneList {
  private room: string | undefined;
  private order: string[] = [];

  of(hass: HassStates | undefined, room: SceneRoom) {
    const scenes = roomScenes(hass, room);
    if (this.room !== room.id || !this.order.length) this.order = scenes.map(({ id }) => id);
    this.room = room.id;
    const place = (id: string) => (this.order.indexOf(id) + 1) || this.order.length + 1;
    return scenes.sort((a, b) => place(a.id) - place(b.id));
  }

  /** The room is closed. */
  forget() {
    this.room = undefined;
  }
}
