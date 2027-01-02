// The home the cards are handed: rooms, devices, buttons, floors and films, worked out from its settings. Cards and
// features ask here, never for a room or device by name.

import type { HassRegistry } from '../core/ha.ts';
import type { Word } from '../core/languages.ts';
import { say } from '../core/say.ts';
import { cap } from '../core/text.ts';
import { unitsOf } from '../core/units.ts';
import type { UnitSource, Units } from '../core/units.ts';
import { geometry } from './plan.ts';
import type { Point } from './plan.ts';
import { DEFAULTS } from './defaults.ts';
import { BACKGROUND_STYLES, PLAN_DEFAULTS, settings as rules, TABS } from './settings.ts';
import type { ActionSettings, BackgroundStyle, DeviceSettings, DeviceTab, FloorSettings, RoomSettings, Screen, Settings, Tab } from './settings.ts';
import { checkExtensions } from './extensions.ts';
import type { Code } from './diagnostics.ts';
import type { Problem } from './rules.ts';

export interface Room {
  id: string;
  name: string;
  icon?: string | undefined;
  area?: string | undefined;
  light?: string | undefined;
  moreLights: string[];
  /** Lights that the room's power button leaves alone. */
  lightsApart: string[];
  temperature?: string | undefined;
  humidity?: string | undefined;
  climate?: string | undefined;
  valve?: string | undefined;
  presence: string[];
  /** Its scenes are scene.<prefix>_*; none without one. */
  scenes?: string | undefined;
  favourites: { entity: string; name: string; icon?: string | undefined }[];
  /** Its wake-up alarm: the helpers that keep its time and what it does. */
  alarm?: RoomSettings['alarm'];
  outdoor: boolean;
  /** An outdoor room with a roof above it. */
  roofed: boolean;
  /** How high its railing keeps the sun out, in metres. */
  railingHeight: number;
  shower: boolean;
}

/** A bulb that shines in a cone: where it hangs, and what it points at. */
export interface Beam { at: Point; to: Point }

export interface Lamp {
  name: string;
  icon?: string | undefined;
  lights: string[];
  x: number;
  y: number;
  glow: number;
  string?: string | undefined;
  /** A light strip runs through these corners. */
  strip?: readonly Point[] | undefined;
  /** It has bulbs in these places. */
  spots?: readonly Point[] | undefined;
  /** It has spotlights. */
  beams?: readonly Beam[] | undefined;
  /** What its bulbs take turns in, when Home Assistant doesn't know. */
  colours?: readonly string[] | undefined;
  twinkle: boolean;
  hideOffline: boolean;
  /** Only its light shows, and not its bulbs, strip or string. */
  hideBulbs: boolean;
}

/** A room as it is on a floor. */
export interface MapRoom extends Room {
  outline: readonly Point[];
  label: Point;
  labelPortrait?: Point | undefined;
  lamps: Lamp[];
  radiator?: readonly [number, number, number, number] | undefined;
  windowless: boolean;
  /** The colour of its tiles. */
  tiles?: string | undefined;
  /** Neither boards nor tiles. */
  plain: boolean;
  joined: boolean;
  coloursFrom?: string | undefined;
}

export interface Floor extends ReturnType<typeof geometry> {
  id: string;
  name: string;
  /** What is on its button: a symbol, or its name. */
  short: string;
  north: number;
  unitsPerMetre: number;
  cell: number;
  rooms: MapRoom[];
  /** The colour of the floors indoors, and which way their boards run, if they have any. */
  flooring?: FloorSettings['flooring'];
  furniture: NonNullable<FloorSettings['furniture']>;
  /** The home's own drawing, by layer. */
  layers: Record<string, string | undefined>;
}

type Kinds = DeviceSettings;
export type Kind = keyof Kinds;
/** `others`: of a machine, the others of its kind in this home, by what the settings name for each. */
type Placed<T> = Omit<T, 'room' | 'name' | 'at_portrait'> & {
  name: string; room?: Room | undefined; atPortrait?: Point | undefined;
  others?: readonly { entity: string; entities?: Readonly<Record<string, string>> | undefined }[];
};
export type Device<K extends Kind = Kind> = { [P in K]: Placed<Kinds[P]> }[K];

export type Action = Omit<ActionSettings, 'show' | 'message'> & { key: string; message: string; show: readonly Screen[] };
type FilmSettings = NonNullable<Settings['films']>;
/** `lamps`: none in a home whose menu only shows the film. */
export type Films = Omit<FilmSettings, 'lamps'> & { lamps: NonNullable<FilmSettings['lamps']> };

export interface Home {
  timeZone?: string | undefined;
  units: Units;
  backgroundStyle: BackgroundStyle;
  weather?: string | undefined;
  weatherWarnings?: string | undefined;
  sun: string;
  outside?: Room | undefined;
  guestMode?: string | undefined;
  /** For a screen that nobody uses, unless they are switched off. */
  photos?: { folder: string; minutes: number } | undefined;
  rooms: Room[];
  /** The rooms with a light, for tiles and lists. */
  lit: (Room & { light: string })[];
  main?: Room | undefined;
  devices: Device[];
  actions: Action[];
  collections?: NonNullable<Settings['home']>['collections'];
  climateModes: string[];
  separateLights: string[];
  /** The devices' readings have all power that comes into the home and goes out of it. */
  flowsComplete: boolean;
  /** From how many percent down the battery of a thermostat or a radiator's valve is low, when the home says so. */
  thermostatLowBattery?: number | undefined;
  ignoredFindings: string[];
  pages: NonNullable<NonNullable<Settings['home']>['pages']>;
  tabs?: Tab[] | undefined;
  floors: Floor[];
  films?: Films | undefined;
}

/** What Home Assistant itself knows, for what the settings leave out. */
export interface Surroundings {
  areas?: HassRegistry['areas'] | undefined;
  timeZone?: string | undefined;
  /** How it shows numbers and times: a part of `hass`. */
  shows?: UnitSource | undefined;
}

/** What a device without a name is called. People have their own (devices/person.ts), and Home Assistant knows what a cover is (devices/cover.ts). */
const NAMES: Record<Exclude<Kind, 'person' | 'cover' | 'appliance'>, Word> = {
  vacuum: 'Robot vacuum', player: 'Speaker', tv: 'TV', camera: 'Camera', lock: 'Lock', door: 'Door',
  smoke: 'Smoke detector', 'carbon-monoxide': 'Carbon monoxide detector', gas: 'Gas detector', leak: 'Leak detector', heater: 'Hot tub',
  other: 'Device',
};
const APPLIANCES = { washer: 'Washer', dryer: 'Dryer', dishwasher: 'Dishwasher' } as const satisfies Record<string, Word>;
/** What a device is, in words. Nothing for a person and a cover. */
export function usualName(d: DeviceSettings[Kind]) {
  if (d.kind === 'person' || d.kind === 'cover') return '';
  if (d.kind === 'appliance') return say(APPLIANCES[d.type]);
  return say(d.kind === 'heater' && d.entity.startsWith('water_heater.') ? 'Water heater' : NAMES[d.kind]);
}
/** Every mode that Home Assistant itself has. A thermostat may add its own, such as "sleep". */
const MODES = ['off', 'heat', 'cool', 'heat_cool', 'auto', 'dry', 'fan_only'];
const SCREENS: readonly Screen[] = ['map', 'room-panel'];

/** The groups of the home's own drawing: `<g data-layer="…">`, one per line. A plain drawing is all furniture. */
export function layersOf(artwork?: string) {
  const layers: Floor['layers'] = {};
  if (!artwork) return layers;
  for (const row of artwork.split(/(?=^<g data-layer=)/m)) {
    const match = row.match(/^<g data-layer="(\w+)">([\s\S]*)<\/g>\s*(?:<\/svg>)?\s*$/);
    if (match) layers[match[1]!] = match[2]!;
  }
  if (!Object.keys(layers).length) layers.furniture = artwork.match(/<svg\b[^>]*>([\s\S]*)<\/svg>/)?.[1] ?? artwork;
  return layers;
}

function photosOf({ photos }: NonNullable<Settings['home']> = {}): Home['photos'] {
  return photos && !photos.off ? { folder: photos.folder, minutes: photos.minutes ?? DEFAULTS.photoMinutes } : undefined;
}

function room(id: string, set: RoomSettings, areas: Surroundings['areas']): Room {
  const area = set.area ? areas?.[set.area] : undefined;
  return {
    // The ID has to do while the areas aren't known, and when the room's own is gone.
    id, name: set.name ?? area?.name ?? cap(id.replace(/[-_]/g, ' ')), icon: set.icon ?? area?.icon ?? undefined, area: set.area,
    light: set.light, moreLights: set.more_lights ?? [], lightsApart: set.lights_apart ?? [],
    temperature: set.temperature ?? area?.temperature_entity_id ?? undefined,
    humidity: set.humidity ?? area?.humidity_entity_id ?? undefined,
    climate: set.climate, valve: set.valve, presence: set.presence ?? [],
    scenes: set.scenes ?? set.light?.replace(/^\w+\./, ''), favourites: set.favourite_scenes ?? [], alarm: set.alarm,
    outdoor: !!set.outdoor, roofed: !!set.roofed, railingHeight: set.railing_height ?? DEFAULTS.railingHeight, shower: !!set.shower,
  };
}

interface Reading {
  /** None when there are mistakes. */
  home?: Home;
  problems: Problem[];
  /**
   * What the settings leave to an area, and Home Assistant doesn't have any more. Somebody tidied up there: that must not
   * take every dashboard away, so the home works without it. It has to be mended before the settings are saved again.
   */
  missing: Problem[];
  /** Every field is right by itself, so what refers to what was looked at too. */
  further: boolean;
}

/** The home the settings describe, or what is wrong with them. All mistakes are found at once. */
export function readHome(value: unknown, { areas, timeZone, shows }: Surroundings = {}): Reading {
  const problems: Problem[] = [];
  const missing: Problem[] = [];
  rules.check(value, '', problems);
  if (problems.length) return { problems, missing, further: false };
  const set = value as Settings;
  const problem = (code: Code, path: string, message: string) => problems.push({ path, code, message });
  const quoted = (id: string | undefined) => ({ id: `"${id}"` });

  const rooms = Object.entries(set.rooms).map(([id, r]) => {
    const path = `rooms.${id}.name`;
    if (!r.name && !r.area) problem('missing', path, say('is missing'));
    else if (!r.name && areas && !areas[r.area!])
      missing.push({ path, code: 'unknown_area', message: say('is missing, and Home Assistant has no area {area}', { area: r.area! }) });
    return room(id, r, areas);
  });
  const find = (id: string | undefined, path: string) => {
    if (id === undefined) return undefined;
    const found = rooms.find((r) => r.id === id);
    if (!found) problem('unknown_room', path, say('there is no room {id} in rooms', quoted(id)));
    return found;
  };
  const zone = set.home?.time_zone ?? timeZone;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
  } catch {
    problem('time_zone', 'home.time_zone', say('{id} is not a time zone', quoted(zone)));
  }

  const known = new Set<string>();
  const devices = (set.devices ?? []).map((d, i): Device => {
    const path = `devices[${i}]`;
    if (known.has(d.id)) problem('duplicate_id', path + '.id', say('{id} is used twice', quoted(d.id)));
    known.add(d.id);
    if (d.kind === 'vacuum') for (const id of Object.keys(d.rooms ?? {})) find(id, `${path}.rooms.${id}`);
    const { room: roomId, name, at_portrait: atPortrait, ...rest } = d;
    return { ...rest, atPortrait, room: find(roomId, path + '.room'), name: name ?? usualName(d) } as Device;
  });

  for (const one of devices) {
    if (one.kind !== 'appliance' && one.kind !== 'vacuum') continue;
    one.others = devices.flatMap((other) => (other !== one && other.kind === one.kind ? [{ entity: other.entity, entities: other.entities }] : []));
  }

  const openings = new Set<string>();
  const levels = new Set<string>();
  set.plan?.floors.forEach((f, i) => {
    if (levels.has(f.id)) problem('duplicate_id', `plan.floors[${i}].id`, say('{id} is used twice', quoted(f.id)));
    levels.add(f.id);
    f.openings?.forEach(({ id }, n) => {
      if (id && openings.has(id)) problem('duplicate_id', `plan.floors[${i}].openings[${n}].id`, say('{id} is used twice', quoted(id)));
      if (id) openings.add(id);
    });
  });
  devices.forEach((d, i) => {
    if (d.kind !== 'door' || !d.opening || openings.has(d.opening)) return;
    problem('unknown_opening', `devices[${i}].opening`, say('there is no opening {id} on the plan', quoted(d.opening)));
  });

  const placed = new Set<string>();
  const floors = (set.plan?.floors ?? []).map((f, i): Floor => {
    const path = `plan.floors[${i}]`;
    const { north = PLAN_DEFAULTS.north, units_per_metre: unitsPerMetre = PLAN_DEFAULTS.units_per_metre, cell = PLAN_DEFAULTS.cell } = set.plan!;
    const [, , width, height] = f.view;
    if (width <= 0 || height <= 0) problem('plan_size', path + '.view', say('width and height must be above 0'));
    else if (Math.ceil(width / cell) * Math.ceil(height / cell) > 500000) problem('plan_size', 'plan.cell', say('is too small for a plan of this size'));
    return {
      ...geometry(f), id: f.id, name: f.name ?? f.id, short: f.short ?? f.name ?? f.id, north, unitsPerMetre, cell, flooring: f.flooring,
      furniture: f.furniture ?? [], layers: layersOf(f.artwork),
      rooms: Object.entries(f.rooms).flatMap(([id, shape]) => {
        const at = `${path}.rooms.${id}`;
        if (placed.has(id)) problem('placed_twice', at, say('is on the plan twice'));
        placed.add(id);
        const own = find(id, at);
        if (shape.colours_from) find(shape.colours_from, at + '.colours_from');
        shape.lamps?.forEach((l, n) => {
          const shapes = (['string', 'strip', 'spots', 'beams'] as const).filter((name) => l[name]);
          if (shapes.length > 1)
            problem('lamp_shape', `${at}.lamps[${n}]`, say('has {shapes}. It can only be one of them', { shapes: shapes.join(` ${say('and')} `) }));
          if (l.twinkle && !l.spots) problem('lamp_shape', `${at}.lamps[${n}].twinkle`, say('needs spots: the places of the bulbs that twinkle'));
          l.beams?.forEach(({ at: from, to }, i) => {
            const nowhere = from[0] === to[0] && from[1] === to[1];
            if (nowhere) problem('lamp_shape', `${at}.lamps[${n}].beams[${i}].to`, say('is where the bulb hangs. It has to be what the bulb points at'));
          });
        });
        return own ? [{
          ...own, outline: shape.outline, label: shape.label, labelPortrait: shape.label_portrait, radiator: shape.radiator,
          windowless: !!shape.windowless, tiles: shape.tiles, plain: !!shape.plain, joined: !!shape.joined, coloursFrom: shape.colours_from,
          lamps: (shape.lamps ?? []).map((l): Lamp => ({
            name: l.name, icon: l.icon, lights: l.lights, x: l.at[0], y: l.at[1], glow: l.glow ?? DEFAULTS.lampGlow,
            string: l.string, strip: l.strip, spots: l.spots,
            beams: l.beams, colours: l.colours, twinkle: !!l.twinkle, hideOffline: !!l.hide_offline, hideBulbs: !!l.hide_bulbs,
          })),
        }] : [];
      }),
    };
  });

  find(set.films?.room, 'films.room');
  // The lights for a film take all three.
  const lighting = ['lamps', 'script', 'saved'] as const;
  if ([...lighting, 'start_lights' as const].some((key) => set.films?.[key])) {
    for (const key of lighting) if (!set.films![key]) problem('missing', `films.${key}`, say('is missing'));
  }
  set.films?.lamps?.forEach(({ id }, i, lamps) => {
    if (lamps.findIndex((lamp) => lamp.id === id) !== i) problem('duplicate_id', `films.lamps[${i}].id`, say('{id} is used twice', quoted(id)));
  });
  set.actions?.forEach(({ rooms: on }, i) => on?.forEach((id, n) => find(id, `actions[${i}].rooms[${n}]`)));
  const tv = set.films?.tv;
  if (tv && !devices.some((d) => d.kind === 'tv' && d.id === tv)) problem('unknown_tv', 'films.tv', say('there is no TV {id} in devices', quoted(tv)));

  const collections = checkExtensions(set, known, problems);
  const lit = rooms.filter((r): r is Home['lit'][number] => !!r.light);
  const home: Home = {
    timeZone: zone, units: unitsOf(shows, set.home), weather: set.home?.weather, weatherWarnings: set.home?.weather_warnings, sun: 'sun.sun',
    backgroundStyle: set.home?.background_style ?? BACKGROUND_STYLES[0],
    guestMode: set.home?.guest_mode, photos: photosOf(set.home),
    outside: find(set.home?.outside, 'home.outside'), main: find(set.home?.main_room, 'home.main_room') ?? lit[0] ?? rooms[0],
    rooms, lit, devices, floors, ...(collections && { collections }), films: set.films && { ...set.films, lamps: set.films.lamps ?? [] },
    actions: (set.actions ?? []).map(({ show = SCREENS, message, ...a }, i, all) => ({
      ...a, show, message: message ?? a.name, key: all.findIndex(({ run }) => a.run === run) === i ? a.run : a.run + '#' + i,
    })),
    climateModes: set.home?.climate_modes ?? MODES, separateLights: set.home?.separate_lights ?? [], flowsComplete: !!set.home?.flows_complete,
    thermostatLowBattery: set.home?.thermostat_low_battery, ignoredFindings: set.home?.ignored_findings ?? [],
    pages: set.home?.pages ?? {}, tabs: set.home?.tabs?.filter((tab, i, all) => TABS.includes(tab) && all.indexOf(tab) === i),
  };
  return problems.length ? { problems, missing, further: true } : { home, problems, missing, further: true };
}

export const lightRooms = (home: Pick<Home, 'rooms'>) => home.rooms.filter(r => r.light || r.moreLights.length);
export const lightGroups = (home: Pick<Home, 'rooms'>) => lightRooms(home).flatMap(r => r.light ? [r.light, ...r.moreLights] : r.moreLights);

/** The devices of a kind, in the order of the settings. */
export const devicesOf = <K extends Kind>(home: Home, kind: K) => home.devices.filter((d) => d.kind === kind) as Device<K>[];
/** Rooms without a shape have no floor and can appear in every floor's list. */
export const floorForRoom = (floors: readonly Floor[], room: string | undefined) =>
  floors.find(floor => floor.rooms.some(({ id }) => id === room));
/** The floor a device is on: its room's, or the first one. */
export const floorOf = (home: Home, device: Pick<Device, 'room'>) =>
  floorForRoom(home.floors, device.room?.id) ?? home.floors[0];
/** The devices of a kind in a room. */
export const devicesIn = <K extends Kind>(home: Home, roomId: string, kind: K) => devicesOf(home, kind).filter((d) => d.room?.id === roomId);
const GUARDS: readonly Kind[] = ['camera', 'lock', 'door', 'smoke', 'carbon-monoxide', 'gas', 'leak'];
export const defaultTab = (kind: string): DeviceTab | undefined => GUARDS.some(guard => guard === kind) ? 'security' : undefined;
/** The tab that a device is on besides its room, if any. A door between rooms guards nothing. */
export const tabOf = (device: Device): DeviceTab | undefined =>
  device.tab ?? ('inside' in device && device.inside ? undefined : defaultTab(device.kind));
export const devicesOn = (home: Home, tab: DeviceTab) => home.devices.filter((device) => tabOf(device) === tab);
/** The player shown where there is place for one. */
export const mainPlayer = (home: Home) => devicesOf(home, 'player').find((p) => p.main) ?? devicesOf(home, 'player')[0];
/** An option of a card on a dashboard that names something this home doesn't have, or undefined. */
export function unknownOption(home: Home, options: Readonly<Record<string, unknown>>, kind?: Kind) {
  const names = { collection: home.collections ?? [], room: home.rooms, floor: home.floors,
    vacuum: devicesOf(home, 'vacuum'), device: kind ? devicesOf(home, kind) : home.devices };
  return Object.entries(names).flatMap(([option, list]) => {
    const id = options[option];
    return id == null || list.some((one) => one.id === id) ? [] : [{ option, id: String(id), known: list.map((one) => one.id) }];
  })[0];
}
/** The home's buttons on a screen. On the panel of a room, the ones that are only for other rooms are left out. */
export const actionsOn = (home: Home, screen: Screen, room?: Room) =>
  home.actions.filter(({ show, rooms }) => show.includes(screen) && (!room || !rooms || rooms.includes(room.id)));
/** What there is to say and switch of a lamp, wherever it is. */
export type HomeLamp = Pick<Lamp, 'name' | 'icon' | 'lights' | 'colours' | 'hideOffline'>;
export const lampsOnPlan = ({ floors }: Pick<Home, 'floors'>) => floors.flatMap((floor) => floor.rooms.flatMap((room) => room.lamps));
