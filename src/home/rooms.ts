// What a room's sensors and thermostat say, and how it is outside.

import { attrOf, freshNumber, numberOf } from '../core/ha.ts';
import type { HassStates } from '../core/ha.ts';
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
