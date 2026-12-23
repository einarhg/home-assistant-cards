// Default config of the Living Room panel. Any key can be overridden in the card's YAML; the dashboard
// living-room sets `page` (home or music) and, for the Movie night button, `movie`.

import { SUN, SMOKE, GOODNIGHT } from '../../home/entities.ts';
import { OUTSIDE_TEMP, SPEAKER, WEATHER } from '../../home/house.ts';
import { scenePrefix } from '../../devices/light/scenes.ts';
import { VACUUM } from '../../devices/vacuum/vacuum.ts';
import { LAUNDRY_WAITING, WASHER } from '../../devices/appliance/washer.ts';

import { profile } from '../../home/profile.ts';
import type { MovieConfig } from '../../features/films/movie-card.ts';

const { home, devices, plan, rooms } = profile;
const LIVING_ROOM = rooms[home.mainRoom]!;

export type Page = 'home' | 'lights' | 'movie' | 'music';

export const DEFAULTS = {
  page: 'home' as Page,
  paths: home.wallPaths ?? {},
  time_zone: home.time_zone,
  climate: LIVING_ROOM.climate,
  name: LIVING_ROOM.name,
  hvac_modes: home.hvac_modes ?? ['off', 'auto', 'heat', 'cool'],
  light: LIVING_ROOM.light,
  scenes: home.scenes ?? [], // the two on the home page; the Lights page finds the rest by prefix
  scene_prefix: scenePrefix(LIVING_ROOM),
  movie: undefined as MovieConfig | undefined, // the Movie night menu's config, as for movie-night-card
  scooter: devices.wall_switch,
  goodnight: GOODNIGHT,
  /** This room's number on the robot's own map, when it can clean a single room. */
  vacuum_room: VACUUM.roomCommand && plan.vacuum.rooms?.[home.mainRoom],
  vacuum: VACUUM.vacuum,
  vacuum_status: VACUUM.status,
  humidity: LIVING_ROOM.humidity,
  room_temp: LIVING_ROOM.temp,
  weather: WEATHER,
  outside_temp: OUTSIDE_TEMP,
  sun: SUN,
  player: SPEAKER,
  plex: home.plex,
  tv: devices.tv?.[0],
  washer: WASHER.op,
  laundry: LAUNDRY_WAITING,
  washer_remaining: WASHER.remaining,
  smoke: SMOKE,
};
export type LivingConfig = Omit<typeof DEFAULTS, 'paths'> & { paths: Record<string, string | undefined> };

/** Icon and button colour for each thermostat mode. */
export const MODES: Record<string, { icon: string; color: string } | undefined> = {
  off: { icon: 'mdi:power', color: '#8a94ad' },
  auto: { icon: 'mdi:calendar-sync', color: '#4da3ff' },
  heat: { icon: 'mdi:fire', color: '#ff7a3d' },
  cool: { icon: 'mdi:snowflake', color: '#8a94ad' },
  heat_cool: { icon: 'mdi:sun-snowflake-variant', color: '#8a94ad' },
  dry: { icon: 'mdi:water-percent', color: '#8a94ad' },
  fan_only: { icon: 'mdi:fan', color: '#8a94ad' },
};
