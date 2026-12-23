import { profile } from '../../home/profile.ts';
import { SUN, DOOR, SMOKE } from '../../home/entities.ts';
import { LOCK, MAP_PAGE, OUTSIDE_TEMP, PERSON, ROOMS, SPEAKER, THERMOSTATS, WEATHER } from '../../home/house.ts';
import { VACUUM } from '../../devices/vacuum/vacuum.ts';
import { washerDefaults } from '../../features/laundry/config.ts';
import { LAUNDRY_WAITING } from '../../devices/appliance/washer.ts';

const { home, devices, rooms } = profile;
export const DEFAULTS = {
  features: home.features,
  labels: home.labels,
  time_zone: home.time_zone,
  sun: SUN,
  person: PERSON,
  guest: devices.guest,
  weather: WEATHER,
  outside_temp: OUTSIDE_TEMP,
  outside_hum: home.outside ? rooms[home.outside]?.humidity : undefined,
  lock: LOCK,
  door: DOOR,
  smoke: SMOKE,
  curtains: devices.curtains,
  climates: THERMOSTATS,
  rooms: ROOMS,
  actions: home.actions,
  vacuum: VACUUM.vacuum,
  vacuum_status: VACUUM.status,
  vacuum_battery: VACUUM.battery,
  vacuum_area: VACUUM.area,
  vacuum_time: VACUUM.time,
  vacuum_path: MAP_PAGE,
  player: SPEAKER,
  laundry: LAUNDRY_WAITING,
  washer: washerDefaults,
  history: home.history,
};

export type OverviewConfig = typeof DEFAULTS & { health_path?: string };
