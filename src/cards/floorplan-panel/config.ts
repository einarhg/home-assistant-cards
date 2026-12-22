// Assemble map defaults from the selected home. Lovelace can still override them.
import { profile } from '../../shared/profile.ts';
import type { MovieConfig } from '../fancy-cards/movie.ts';
import type { HeatingConfig } from '../fancy-cards/heating.ts';
import { SUN, DOOR, SMOKE, GOODNIGHT, DOWNSTAIRS } from '../../shared/entities.ts';
import { PLAN_ROOMS } from '../../shared/plan-rooms.ts';
import type { PlanFixture, PlanRoom } from '../../shared/plan-rooms.ts';
import { LOCK, OUTSIDE_TEMP, SPEAKER, WEATHER } from '../../shared/house.ts';
import { VACUUM } from '../../shared/vacuum.ts';
import { LAUNDRY_WAITING, WASHER } from '../../shared/washer.ts';

const { home, devices, plan } = profile;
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
  goodnight: GOODNIGHT,
  downstairs: DOWNSTAIRS,
  vacuum: VACUUM.vacuum,
  vacuum_status: VACUUM.status,
  vacuum_battery: VACUUM.battery,
  washer: WASHER.op,
  washer_left: WASHER.remaining,
  laundry: LAUNDRY_WAITING,
  panel_paths: home.panelPaths ?? {},
  preferred_scenes: home.scenes ?? [],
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
  rooms: PLAN_ROOMS,
};

export type MapConfig = Omit<typeof DEFAULTS, 'rooms'> & {
  heating?: HeatingConfig;
  health_path?: string;
  movie?: MovieConfig;
  movie_room?: string;
  movie_pos?: [number, number];
  hot_tub_power?: string;
  rooms: PlanRoom[];
};
export type MapRoom = PlanRoom;
export type MapFixture = PlanFixture;
