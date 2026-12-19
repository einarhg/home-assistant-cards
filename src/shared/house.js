// The flat: entity IDs that several cards use as defaults (a card's YAML config can override them),
// and reading a room.

import { BEDROOM_CEILING } from './entities.js';
import { attrOf, numberOf, stateObj, stateOf } from './ha.js';
import { freshNumber } from './outside.js';
import { clamp } from './num.js';

export const PERSON = 'person.einar_helgi_gudmundsson';
export const WEATHER = 'weather.forecast_home';
/** One source for room sensors, thermostats and the outdoor reading. */
export const SENSORS = {
  living_room: { temp: 'sensor.living_room_temp_hum_sensor_temperature', humidity: 'sensor.living_room_temp_hum_sensor_humidity', climate: 'climate.living_room_thermostat' },
  bedroom: { temp: 'sensor.bedroom_temp_hum_sensor_temperature', humidity: 'sensor.bedroom_temp_hum_sensor_humidity', climate: 'climate.bedroom_thermostat' },
  office: { temp: 'sensor.office_temp_hum_sensor_temperature', humidity: 'sensor.office_temp_hum_sensor_humidity', climate: 'climate.office_office_thermostat' },
  bathroom: { temp: 'sensor.bathroom_temp_hum_sensor_temperature', humidity: 'sensor.bathroom_temp_hum_sensor_humidity', climate: 'climate.bathroom_bathroom_thermostat' },
  kitchen: { temp: 'sensor.kitchen_temp_hum_sensor_temperature', humidity: 'sensor.kitchen_temp_hum_sensor_humidity' },
  balcony: { temp: 'sensor.balcony_temp_hum_sensor_temperature', humidity: 'sensor.balcony_temp_hum_sensor_humidity' },
};
export const OUTSIDE_TEMP = SENSORS.balcony.temp;
export const LOCK = 'lock.aqara_smart_lock_u200_2';
export const SPEAKER = 'media_player.emergency_2'; // living room speaker
export const MAP_PAGE = '/vacuum-map/vacuum'; // the robot vacuum dashboard

/**
 * Rooms: the Hue room light (and `extra` lights outside that group), and a temperature from a sensor or
 * else the room's thermostat.
 */
export const ROOMS = [
  {
    id: 'living', name: 'Living room',
    icon: 'mdi:sofa',
    light: 'light.living_room',
    ...SENSORS.living_room,
  },
  {
    id: 'kitchen', name: 'Kitchen',
    icon: 'mdi:silverware-fork-knife',
    light: 'light.kitchen',
    ...SENSORS.kitchen,
  },
  {
    id: 'bedroom', name: 'Bedroom',
    icon: 'mdi:bed',
    light: 'light.bedroom',
    extra: [BEDROOM_CEILING],
    ...SENSORS.bedroom,
  },
  {
    id: 'office', name: 'Office',
    icon: 'mdi:desk',
    light: 'light.office',
    ...SENSORS.office,
  },
  {
    id: 'bathroom', name: 'Bathroom',
    icon: 'mdi:shower',
    light: 'light.bathroom',
    ...SENSORS.bathroom,
  },
  { id: 'entry', name: 'Entry', icon: 'mdi:door', light: 'light.entry' },
];

// Stable IDs are independent of display labels and Hue scene prefixes.
export const ROOM = Object.fromEntries(ROOMS.map((room) => [room.id, room]));
export const THERMOSTATS = ROOMS.filter((room) => room.climate).map(({ name, climate }) => ({ name, entity: climate }));

export function roomReadings(hass, room) {
  const read = (id, attribute) => {
    const sensor = room.outdoor ? freshNumber(hass, id) : numberOf(hass, id);
    if (sensor != null || !room.climate) return sensor;
    const fallback = parseFloat(attrOf(hass, room.climate, attribute));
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
export function readRoom(hass, room) {
  const light = stateObj(hass, room.light);
  const a = (light && light.attributes) || {};
  const members = attrOf(hass, room.light, 'entity_id');
  return {
    on: !!light && light.state === 'on',
    glow: Array.isArray(a.rgb_color) ? `rgb(${a.rgb_color.join(',')})` : '#ffc861',
    level: a.brightness != null ? clamp(a.brightness / 255, 0.25, 1) : 0.85,
    ...roomReadings(hass, room),
    bulbs: Array.isArray(members) ? members.length : null,
    bulbsOn: Array.isArray(members) ? members.filter((id) => stateOf(hass, id) === 'on').length : null,
  };
}
