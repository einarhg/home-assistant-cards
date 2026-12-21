// Assemble map defaults from the selected home. Lovelace can still override them.
import { profile } from '../../shared/profile.ts';
import type { MovieConfig } from '../fancy-cards/movie.ts';
import type { HeatingConfig } from '../fancy-cards/heating.ts';
import { SUN, DOOR, SMOKE, GOODNIGHT } from '../../shared/entities.ts';
import { LOCK, OUTSIDE_TEMP, SPEAKER, WEATHER } from '../../shared/house.ts';
import { VACUUM } from '../../shared/vacuum.ts';
import { LAUNDRY_WAITING, WASHER } from '../../shared/washer.ts';

export { DOWNSTAIRS } from '../../shared/entities.ts';
const { home, devices, rooms, plan } = profile;
export const HOT_TUB_POWER = devices.hot_tub_power;
export const VACUUM_ROOM = VACUUM.room;
export const OPEN_PLAN = plan.open;

export const DEFAULTS = {
  labels: home.labels,
  time_zone: home.time_zone,
  sun: SUN,
  weather: WEATHER,
  outside_temp: OUTSIDE_TEMP,
  lock: LOCK,
  door: DOOR,
  smoke: SMOKE,
  vacuum: VACUUM.vacuum,
  vacuum_status: VACUUM.status,
  vacuum_battery: VACUUM.battery,
  washer: WASHER.op,
  washer_left: WASHER.remaining,
  laundry: LAUNDRY_WAITING,
  goodnight: GOODNIGHT,
  downstairs: devices.downstairs,
  player: SPEAKER,
  tv: devices.tv,
  speaker_pos: plan.badges.speaker,
  vac_rooms: VACUUM.roomCommand ? plan.vacuum.rooms ?? {} : {},
  hot_tub: devices.hot_tub,
  hot_tub_threshold: home.hotTubWatts ?? 200,
  vacuum_pos: VACUUM.position,
  vac_tf: plan.vacuum.transform,
  vac_dock: plan.vacuum.dock,
  charger_pos: VACUUM.charger,
  curtains: devices.curtains.map(({ entity }) => entity),
  rooms: Object.entries(plan.rooms).map(([id, shape]) => ({
    id, ...rooms[id], fixtures: [], ...shape,
    laundry: !!devices.washer && plan.roles.laundry === id,
    shower: home.features.shower && plan.roles.shower === id,
    entrance: !!devices.lock && plan.roles.entry === id,
    curtains: plan.roles.curtains === id,
    hotTub: !!devices.hot_tub && plan.roles.hotTub === id,
  })),
};

export type MapConfig = Omit<typeof DEFAULTS, 'rooms'> & {
  heating?: HeatingConfig;
  health_path?: string;
  movie?: MovieConfig;
  movie_room?: string;
  movie_pos?: [number, number];
  hot_tub_power?: string;
  rooms: (typeof DEFAULTS.rooms[number] & { hum?: string })[];
};
export type MapRoom = MapConfig['rooms'][number];
export type MapFixture = MapRoom['fixtures'][number];
