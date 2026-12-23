// What a room's sensors, thermostat and light say.

import { attrOf, freshNumber, numberOf, stateObj, stateOf } from '../core/ha.ts';
import type { HassStates } from '../core/ha.ts';
import { clamp } from '../core/num.ts';
import type { Home, Room } from './home.ts';

type Readings = Pick<Room, 'temperature' | 'humidity' | 'climate'> & { outdoor?: boolean };

/** Temperature and humidity: from the sensors, else from the thermostat, or null. */
export function roomReadings(hass: HassStates | null | undefined, room: Readings) {
  const read = (id: string | undefined, attribute: string) => {
    const sensor = room.outdoor ? freshNumber(hass, id) : numberOf(hass, id);
    if (sensor != null || !room.climate) return sensor;
    const fallback = parseFloat(String(attrOf(hass, room.climate, attribute)));
    return Number.isFinite(fallback) ? fallback : null;
  };
  return { temp: read(room.temperature, 'current_temperature'), humidity: read(room.humidity, 'current_humidity') };
}

/**
 * What a room tile shows: light on, glow colour and brightness (0.25–1), temperature, humidity,
 * and for a room with several lights how many of them are on.
 */
export function readRoom(hass: HassStates | null | undefined, room: Room) {
  const lights = [room.light, ...room.moreLights].map((id) => stateObj(hass, id));
  const lit = lights.find((light) => light?.state === 'on');
  const a = (lit ?? lights[0])?.attributes ?? {};
  const members = attrOf(hass, room.light, 'entity_id');
  const group = Array.isArray(members) ? members.map(String) : room.light ? [room.light] : [];
  const bulbs = Array.isArray(members) || room.moreLights.length ? [...group, ...room.moreLights] : null;
  return {
    on: !!lit,
    glow: Array.isArray(a.rgb_color) ? `rgb(${a.rgb_color.join(',')})` : '#ffc861',
    level: a.brightness != null ? clamp(Number(a.brightness) / 255, 0.25, 1) : 0.85,
    ...roomReadings(hass, room),
    bulbs: bulbs?.length ?? null,
    bulbsOn: bulbs?.filter((id) => stateOf(hass, id) === 'on').length ?? null,
  };
}

/** Outside: the home's own sensors while they report, else the weather service's values. */
export function outsideReading(hass: HassStates | null | undefined, { outside, weather }: Pick<Home, 'outside' | 'weather'>) {
  const temp = freshNumber(hass, outside?.temperature);
  const humidity = freshNumber(hass, outside?.humidity);
  const forecast = parseFloat(String(attrOf(hass, weather, 'temperature')));
  return {
    temp: temp ?? (Number.isFinite(forecast) ? forecast : null),
    humidity: humidity ?? attrOf(hass, weather, 'humidity'),
    fallback: temp == null,
    humidityFallback: !!outside?.humidity && humidity == null,
  };
}
