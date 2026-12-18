// Default config. Any key can be overridden in the card's YAML (washer keys one by one);
// the system-overview dashboard uses these as they are.

import { LOCK, MAP_PAGE, OUTSIDE_TEMP, PERSON, ROOMS, SPEAKER, THERMOSTATS, WEATHER } from '../../shared/house.js';
import { VACUUM } from '../../shared/vacuum.js';
import { LAUNDRY_WAITING, WASHER } from '../../shared/washer.js';

export const DEFAULTS = {
  time_zone: 'Atlantic/Reykjavik',
  sun: 'sun.sun',
  person: PERSON,
  guest: 'input_boolean.guest_mode',
  weather: WEATHER,
  outside_temp: OUTSIDE_TEMP,
  outside_hum: 'sensor.balcony_temp_hum_sensor_humidity',
  lock: LOCK,
  door: 'binary_sensor.door_sensor_contact',
  smoke: 'binary_sensor.smoke_detector_smoke',
  curtains: [
    { entity: 'cover.aqara_curtain_driver_e1', name: 'Curtain' },
    { entity: 'cover.aqara_curtain_driver_e1_2', name: 'Curtain 2' },
  ],
  climates: THERMOSTATS,
  rooms: ROOMS,
  // Quick actions: scripts to run (`confirm` is a leftover flag, shown as data-c only).
  actions: [
    { name: 'Goodnight', icon: 'mdi:weather-night', script: 'script.goodnight', color: '#818cf8' },
    { name: 'Goodnight in bed', icon: 'mdi:bed', script: 'script.goodnight_in_bed', color: '#c084fc' },
    { name: 'All off', icon: 'mdi:power', script: 'script.new_script', color: '#f87171', confirm: true },
    { name: 'Open downstairs door', icon: 'mdi:door-open', script: 'script.open_downstairs_door', color: '#fbbf24', confirm: true },
  ],
  vacuum: VACUUM.vacuum,
  vacuum_status: VACUUM.status,
  vacuum_battery: VACUUM.battery,
  vacuum_area: VACUUM.area,
  vacuum_time: VACUUM.time,
  vacuum_path: MAP_PAGE,
  player: SPEAKER,
  laundry: LAUNDRY_WAITING,
  washer: {
    op: WASHER.op,
    power_switch: WASHER.powerSwitch,
    power_state: WASHER.power,
    active: WASHER.activeProgram,
    program: WASHER.program,
    progress: WASHER.progress,
    remaining: WASHER.remaining,
    finished: WASHER.finished,
    temp: WASHER.temp,
    spin: WASHER.spin,
    start: WASHER.start,
    pause: WASHER.pause,
    abort: WASHER.abort,
    count: WASHER.count,
    errors: WASHER.errors,
    // also optional: entry_id, the washer's config entry (reloaded to refresh its option lists)
  },
  // Temperature chart: one line per sensor.
  history: [
    { entity: 'sensor.living_room_temp_hum_sensor_temperature', name: 'Living room', color: '#fb923c' },
    { entity: 'sensor.bedroom_temp_hum_sensor_temperature', name: 'Bedroom', color: '#c084fc' },
    { entity: 'sensor.kitchen_temp_hum_sensor_temperature', name: 'Kitchen', color: '#4ade80' },
    { entity: 'sensor.office_temp_hum_sensor_temperature', name: 'Office', color: '#facc15' },
    { entity: 'sensor.bathroom_temp_hum_sensor_temperature', name: 'Bathroom', color: '#f472b6' },
    { entity: 'sensor.balcony_temp_hum_sensor_temperature', name: 'Outside', color: '#60a5fa' },
  ],
};
