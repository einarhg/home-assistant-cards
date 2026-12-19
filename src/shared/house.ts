// The flat: entity IDs that several cards use as defaults (a card's YAML config can override them),
// and reading a room.

import { profile } from './profile.ts';
import { attrOf, numberOf, stateObj, stateOf } from './ha.ts';
import type { HassStates } from './ha.ts';
import { freshNumber } from './outside.ts';
import { clamp } from './num.ts';

const { devices, rooms, home } = profile;
export const { person: PERSON, weather: WEATHER, lock: LOCK, player: SPEAKER } = devices;
export const OUTSIDE_TEMP = home.outside ? rooms[home.outside]?.temp : undefined;
export const MAP_PAGE = home.vacuum_path;
export const ROOMS = home.roomOrder.map((id) => ({ id, ...rooms[id]! }));
export const THERMOSTATS = ROOMS.filter((room) => room.climate).map(({ name, climate }) => ({ name, entity: climate }));

interface RoomSensors {
  outdoor?: boolean;
  temp?: string | undefined;
  humidity?: string | undefined;
  hum?: string;
  climate?: string | undefined;
}

export function roomReadings(hass: HassStates | null | undefined, room: RoomSensors) {
  const read = (id: string | undefined, attribute: string) => {
    const sensor = room.outdoor ? freshNumber(hass, id) : numberOf(hass, id);
    if (sensor != null || !room.climate) return sensor;
    const fallback = parseFloat(String(attrOf(hass, room.climate, attribute)));
    return Number.isFinite(fallback) ? fallback : null;
  };
  return {
    temp: read(room.temp, 'current_temperature'),
    humidity: read(room.humidity ?? room.hum, 'current_humidity'),
  };
}

/**
 * What a room tile shows: light on, glow colour and brightness (0.25–1), temperature, humidity,
 * and for a light group how many of its bulbs are on.
 */
export function readRoom(hass: HassStates | null | undefined, room: RoomSensors & { light?: string }) {
  const light = stateObj(hass, room.light);
  const a = (light && light.attributes) || {};
  const members = attrOf(hass, room.light, 'entity_id');
  return {
    on: !!light && light.state === 'on',
    glow: Array.isArray(a.rgb_color) ? `rgb(${a.rgb_color.join(',')})` : '#ffc861',
    level: a.brightness != null ? clamp(Number(a.brightness) / 255, 0.25, 1) : 0.85,
    ...roomReadings(hass, room),
    bulbs: Array.isArray(members) ? members.length : null,
    bulbsOn: Array.isArray(members) ? members.filter((id) => stateOf(hass, id) === 'on').length : null,
  };
}
