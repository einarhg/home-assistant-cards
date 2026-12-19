// Default config. Any key can be overridden in the card's YAML (washer keys one by one);
// the system-overview dashboard uses these as they are.

import { SUN, DOOR, SMOKE, GOODNIGHT, DOWNSTAIRS, LEFT_CURTAIN, RIGHT_CURTAIN } from '../../shared/entities.js';
import { LOCK, SENSORS, MAP_PAGE, OUTSIDE_TEMP, PERSON, ROOMS, SPEAKER, THERMOSTATS, WEATHER } from '../../shared/house.js';
import { VACUUM } from '../../shared/vacuum.js';
import { washerDefaults } from '../../shared/laundry/config.js';
import { LAUNDRY_WAITING } from '../../shared/washer.js';

export const DEFAULTS = {
  time_zone: 'Atlantic/Reykjavik',
  sun: SUN,
  person: PERSON,
  guest: 'input_boolean.guest_mode',
  weather: WEATHER,
  outside_temp: OUTSIDE_TEMP,
  outside_hum: SENSORS.balcony.humidity,
  lock: LOCK,
  door: DOOR,
  smoke: SMOKE,
  curtains: [
    { entity: LEFT_CURTAIN, name: 'Curtain' },
    { entity: RIGHT_CURTAIN, name: 'Curtain 2' },
  ],
  climates: THERMOSTATS,
  rooms: ROOMS,
  // Single-tap script actions.
  actions: [
    { name: 'Goodnight', icon: 'mdi:weather-night', script: GOODNIGHT, color: '#818cf8' },
    { name: 'Goodnight in bed', icon: 'mdi:bed', script: 'script.goodnight_in_bed', color: '#c084fc' },
    { name: 'All off', icon: 'mdi:power', script: 'script.new_script', color: '#f87171' },
    { name: 'Open downstairs door', icon: 'mdi:door-open', script: DOWNSTAIRS, color: '#fbbf24' },
  ],
  vacuum: VACUUM.vacuum,
  vacuum_status: VACUUM.status,
  vacuum_battery: VACUUM.battery,
  vacuum_area: VACUUM.area,
  vacuum_time: VACUUM.time,
  vacuum_path: MAP_PAGE,
  player: SPEAKER,
  laundry: LAUNDRY_WAITING,
  washer: washerDefaults,
  // Temperature chart: one line per sensor.
  history: [
    { entity: SENSORS.living_room.temp, name: 'Living room', color: '#fb923c' },
    { entity: SENSORS.bedroom.temp, name: 'Bedroom', color: '#c084fc' },
    { entity: SENSORS.kitchen.temp, name: 'Kitchen', color: '#4ade80' },
    { entity: SENSORS.office.temp, name: 'Office', color: '#facc15' },
    { entity: SENSORS.bathroom.temp, name: 'Bathroom', color: '#f472b6' },
    { entity: SENSORS.balcony.temp, name: 'Outside', color: '#60a5fa' },
  ],
};
