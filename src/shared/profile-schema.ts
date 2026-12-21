type Validator<T> = (value: unknown) => value is T;
type Value<T> = T extends Validator<infer V> ? V : never;
type Field = Validator<unknown> | { optional: Validator<unknown> };
type Shape = Record<string, Field>;
type Output<S extends Shape> = {
  [K in keyof S as S[K] extends Validator<unknown> ? K : never]: Value<S[K]>;
} & {
  [K in keyof S as S[K] extends { optional: Validator<unknown> } ? K : never]?:
    S[K] extends { optional: infer V } ? Value<V> : never;
};

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function shape<S extends Shape>(fields: S): Validator<Output<S>> {
  return (value): value is Output<S> => record(value) &&
    Object.keys(value).every((key) => Object.prototype.hasOwnProperty.call(fields, key)) &&
    Object.entries(fields).every(([key, field]) => {
      if (typeof field === 'function') return field(value[key]);
      return value[key] === undefined || field.optional(value[key]);
    });
}

const optional = <T>(validate: Validator<T>) => ({ optional: validate });
const array = <T>(validate: Validator<T>): Validator<T[]> =>
  (value): value is T[] => Array.isArray(value) && value.every(validate);
const dictionary = <T>(validate: Validator<T>): Validator<Record<string, T>> =>
  (value): value is Record<string, T> => record(value) && Object.values(value).every(validate);

const string = (value: unknown): value is string => typeof value === 'string';
const number = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const boolean = (value: unknown): value is boolean => typeof value === 'boolean';
const version = (value: unknown): value is 1 => value === 1;
const point = (value: unknown): value is [number, number] => array(number)(value) && value.length === 2;
const curtain = (value: unknown): value is [number, number, number] | [number, number, number, number] => array(number)(value) && (value.length === 3 || value.length === 4);
const rect = (value: unknown): value is [number, number, number, number] => array(number)(value) && value.length === 4;
const transform = (value: unknown): value is [number, number, number, number, number, number] =>
  array(number)(value) && value.length === 6;

const names = optional(array(string));
const text = optional(string);
const numeric = optional(number);
const flag = optional(boolean);
const entityLabel = shape({ entity: string, name: string, icon: text });
const action = shape({ name: string, script: string, id: text, color: text, icon: text });
const history = shape({ room: string, name: text, color: text });
const room = shape({
  name: string, icon: text, light: text, temp: text, humidity: text, climate: text,
  scenes: text, extra: names, presence: names, id: text,
});
const fixture = shape({
  name: string, icon: text, ids: array(string), x: number, y: number, r: numeric,
  string: text, hide_na: flag,
});
const roomShape = shape({
  chip: point, chipP: optional(point), poly: array(point), radiator: optional(rect), climateColorFrom: text,
  fixtures: optional(array(fixture)), outdoor: flag, no_daylight: flag, id: text,
});
const vacuumPlan = shape({
  transform: optional(transform), rooms: optional(dictionary(number)), dock: optional(point), dockRadius: numeric,
});
const washer = shape({
  op: text, power: text, powerSwitch: text, activeProgram: text, program: text,
  progress: text, remaining: text, finished: text, temp: text, spin: text, spinNow: text,
  start: text, pause: text, abort: text, count: text, errors: names, entry: text, name: text,
});
const vacuumControl = shape({
  entity: string, name: string, icon: text, labels: optional(dictionary(string)), left: text, reset: text,
});
const vacuum = shape({
  name: text, vacuum: text, status: text, battery: text, area: text, time: text,
  charging: text, area_factor: numeric, map: text, mop: text, locate: text,
  settings: optional(array(vacuumControl)), toggles: optional(array(vacuumControl)),
  kinds: optional(array(vacuumControl)), dock: optional(array(vacuumControl)),
  parts: optional(array(vacuumControl)), mopPhase: text, room: text, position: text, charger: text,
  roomCommand: optional(shape({ service: string, data: optional(record) })),
});

export const homeConfig = shape({
  version, mainRoom: string, time_zone: text, outside: text, roomOrder: names, split: names,
  plex: text, wallPaths: optional(dictionary(string)), panelPaths: optional(dictionary(string)), vacuum_path: text, actions: optional(array(action)),
  scenes: optional(array(entityLabel)), hvac_modes: names, cleanup_area: text,
  history: optional(array(history)), labels: optional(dictionary(string)),
  features: optional(dictionary(boolean)), hotTubWatts: numeric,
});
export const devicesConfig = shape({
  sun: text, weather: text, person: text, guest: text, smoke: text, lock: text, door: text,
  player: text, tv: names, curtains: optional(array(entityLabel)), hot_tub: text, hot_tub_power: text,
  scooter: text, wall_switch: optional((value): value is string | null => value === null || string(value)), laundry: text, washer: optional(washer),
  vacuum: optional(vacuum), music_library: text,
});
export const roomsConfig = dictionary(room);
export const planConfig = shape({
  view: shape({ x: number, y: number, w: number, h: number }),
  walls: shape({ outer: text, inner: text, windows: text, rail: text }), rooms: dictionary(roomShape),
  unitsPerMetre: numeric, cell: numeric, open: names, roles: optional(dictionary(string)), north: numeric,
  doors: optional(array(shape({ id: string, leaf: string, arc: string }))), badges: optional(dictionary(point)),
  curtains: optional(array(curtain)), precipitation: optional(rect), vacuum: optional(vacuumPlan),
  frontDoor: text, rippleOpen: names,
});

export type Room = Value<typeof room>;
export type ProfileLayers = Record<string, string>;

export type RawHome = Value<typeof homeConfig>;
export type RawDevices = Value<typeof devicesConfig>;
export type RawPlan = Value<typeof planConfig>;
export type ProfileRooms = Value<typeof roomsConfig>;
