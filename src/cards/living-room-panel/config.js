// Default config of the Living Room panel. Any key can be overridden in the card's YAML; the dashboard
// living-room sets only `page` (home or music).

import { LOCK, OUTSIDE_TEMP, ROOMS, SPEAKER, WEATHER } from '../../shared/house.js';
import { VACUUM } from '../../shared/vacuum.js';
import { LAUNDRY_WAITING, WASHER } from '../../shared/washer.js';

const LIVING_ROOM = ROOMS.find((r) => r.name === 'Living room');

export const DEFAULTS = {
  page: 'home',
  time_zone: 'Atlantic/Reykjavik',
  idle_seconds: 120, // the big clock shows after this long without a touch
  climate: 'climate.living_room_thermostat',
  hvac_modes: ['off', 'auto', 'heat'], // mode buttons, when the thermostat has them
  light: LIVING_ROOM.light,
  scenes: [
    { entity: 'scene.living_room_chill_2', name: 'Chill', icon: 'mdi:ceiling-light-multiple-outline' },
    { entity: 'scene.living_room_energize', name: 'Energize', icon: 'mdi:lightbulb-alert' },
  ],
  scooter: null, // a switch or script for charging the scooter; no button when null
  goodnight: 'script.goodnight',
  cleanup_area: 'living_room', // the area "Start cleanup" sends the vacuum to
  vacuum: VACUUM.vacuum,
  vacuum_status: VACUUM.status,
  humidity: LIVING_ROOM.humidity,
  room_temp: LIVING_ROOM.temp,
  weather: WEATHER,
  outside_temp: OUTSIDE_TEMP,
  sun: 'sun.sun',
  player: SPEAKER,
  washer: WASHER.op,
  laundry: LAUNDRY_WAITING,
  washer_remaining: WASHER.remaining,
  lock: LOCK,
  smoke: 'binary_sensor.smoke_detector_smoke',
};

/** Icon and button colour for each thermostat mode. */
export const MODES = {
  off: { icon: 'mdi:power', color: '#8a94ad' },
  auto: { icon: 'mdi:calendar-sync', color: '#4da3ff' },
  heat: { icon: 'mdi:fire', color: '#ff7a3d' },
  cool: { icon: 'mdi:snowflake', color: '#8a94ad' },
  heat_cool: { icon: 'mdi:sun-snowflake-variant', color: '#8a94ad' },
  dry: { icon: 'mdi:water-percent', color: '#8a94ad' },
  fan_only: { icon: 'mdi:fan', color: '#8a94ad' },
};
