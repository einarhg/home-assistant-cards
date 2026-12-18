// The flat: entity IDs that several cards use as defaults (a card's YAML config can override them),
// and reading a room.

import { attrOf, numberOf, stateObj, stateOf } from './ha.js';
import { clamp } from './num.js';

export const PERSON = 'person.einar_helgi_gudmundsson';
export const WEATHER = 'weather.forecast_home';
export const OUTSIDE_TEMP = 'sensor.balcony_temp_hum_sensor_temperature';
export const LOCK = 'lock.aqara_smart_lock_u200_2';
export const SPEAKER = 'media_player.emergency_2'; // living room speaker
export const MAP_PAGE = '/vacuum-map/vacuum'; // the robot vacuum dashboard

/** The thermostats, one per room. */
export const THERMOSTATS = [
  { name: 'Living room', entity: 'climate.living_room_thermostat' },
  { name: 'Bedroom', entity: 'climate.bedroom_thermostat' },
  { name: 'Office', entity: 'climate.office_office_thermostat' },
  { name: 'Bathroom', entity: 'climate.bathroom_bathroom_thermostat' },
];

/**
 * Rooms: the Hue room light (and `extra` lights outside that group), and a temperature from a sensor or
 * else the room's thermostat.
 */
export const ROOMS = [
  {
    name: 'Living room',
    icon: 'mdi:sofa',
    light: 'light.living_room',
    temp: 'sensor.living_room_temp_hum_sensor_temperature',
    humidity: 'sensor.living_room_temp_hum_sensor_humidity',
  },
  {
    name: 'Kitchen',
    icon: 'mdi:silverware-fork-knife',
    light: 'light.kitchen',
    temp: 'sensor.kitchen_temp_hum_sensor_temperature',
    humidity: 'sensor.kitchen_temp_hum_sensor_humidity',
  },
  {
    name: 'Bedroom',
    icon: 'mdi:bed',
    light: 'light.bedroom',
    extra: ['light.bedroom_ceiling'],
    temp: 'sensor.bedroom_temp_hum_sensor_temperature',
    humidity: 'sensor.bedroom_temp_hum_sensor_humidity',
  },
  {
    name: 'Office',
    icon: 'mdi:desk',
    light: 'light.office',
    temp: 'sensor.office_temp_hum_sensor_temperature',
    humidity: 'sensor.office_temp_hum_sensor_humidity',
    climate: 'climate.office_office_thermostat',
  },
  {
    name: 'Bathroom',
    icon: 'mdi:shower',
    light: 'light.bathroom',
    temp: 'sensor.bathroom_temp_hum_sensor_temperature',
    humidity: 'sensor.bathroom_temp_hum_sensor_humidity',
    climate: 'climate.bathroom_bathroom_thermostat',
  },
  { name: 'Entry', icon: 'mdi:door', light: 'light.entry' },
];

/**
 * What a room tile shows: light on, glow colour and brightness (0.25–1), temperature, humidity,
 * and for a light group how many of its bulbs are on.
 */
export function readRoom(hass, room) {
  const light = stateObj(hass, room.light);
  const a = (light && light.attributes) || {};
  const members = attrOf(hass, room.light, 'entity_id');
  let temp = room.temp ? numberOf(hass, room.temp) : null;
  if (temp == null && room.climate) {
    const t = attrOf(hass, room.climate, 'current_temperature');
    temp = t != null ? parseFloat(t) : null;
  }
  return {
    on: !!light && light.state === 'on',
    glow: Array.isArray(a.rgb_color) ? `rgb(${a.rgb_color.join(',')})` : '#ffc861',
    level: a.brightness != null ? clamp(a.brightness / 255, 0.25, 1) : 0.85,
    temp,
    humidity: room.humidity ? numberOf(hass, room.humidity) : null,
    bulbs: Array.isArray(members) ? members.length : null,
    bulbsOn: Array.isArray(members) ? members.filter((id) => stateOf(hass, id) === 'on').length : null,
  };
}
