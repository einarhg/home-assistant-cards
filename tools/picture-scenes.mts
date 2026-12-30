// What is on the pictures that tools/pictures.mts draws: the townhouse of config/townhouse in °C, each time in other weather. All of it is
// made up, the songs and their covers too. A picture never shows a real home.

import type { Settings } from '../config/load.mts';
import type { BackgroundStyle } from '../src/home/settings.ts';
import type { Scenario } from '../test/fixture-types.mts';
import type { Extra } from '../test/harness.ts';
import { album, s, thermostatDay, withPhotos } from '../test/states.mts';
import type { TestStates } from '../test/states.mts';
import { townhouse, townhouseStates } from '../test/townhouse.mts';

/** When a picture is taken, and what it is like outside. The rest follows from it: the clock, the lamps, the mower, the garden's last 24 hours. */
interface Moment {
  time: string;
  /** Degrees above the horizon, and clockwise from north, as it is in New York then. */
  sun: readonly [height: number, from: number];
  weather: string;
  degrees: number;
  /** Metres per second, and where it comes from. */
  wind: readonly [speed: number, from: number];
}
const MOMENTS = {
  sunny: { time: '2026-10-17T14:20:00Z', sun: [30, 139], weather: 'sunny', degrees: 15.6, wind: [2, 200] },
  clouds: { time: '2026-05-16T17:00:00Z', sun: [68, 182], weather: 'partlycloudy', degrees: 19.4, wind: [5, 250] },
  sunset: { time: '2026-10-17T22:00:00Z', sun: [2, 257], weather: 'partlycloudy', degrees: 13.9, wind: [3, 225] },
  night: { time: '2026-10-26T01:30:00Z', sun: [-41, 300], weather: 'clear-night', degrees: 6.8, wind: [1, 300] },
  snow: { time: '2027-01-16T00:42:00Z', sun: [-32, 270], weather: 'snowy', degrees: -3.2, wind: [3, 40] },
} satisfies Record<string, Moment>;

const cover = (n: number) => `/api/media_player_proxy/cover-${n}`;
/** Two colours for the cover of each album that doesn't exist. */
const COVERS = [
  ['#0f766e', '#fde68a'], ['#6d28d9', '#fb7185'], ['#1d4ed8', '#7dd3fc'], ['#be123c', '#fdba74'], ['#1e293b', '#a5b4fc'],
  ['#166534', '#d9f99d'], ['#9a3412', '#fcd34d'], ['#831843', '#f0abfc'], ['#0c4a6e', '#fda4af'], ['#3f3f46', '#fbbf24'],
] as const;
/** A sun over hills, rings in water, or beams. */
export function coverSvg(path: string) {
  const n = Number(/cover-(\d+)/.exec(path)?.[1] ?? 0);
  const [dark, light] = COVERS[n % COVERS.length]!;
  const x = 90 + (n * 67) % 130;
  const art = [
    `<rect width="300" height="300" fill="url(#g)"/><circle cx="${x}" cy="105" r="${34 + (n * 13) % 26}" fill="${light}"/>
     <path d="M0 200C70 150 120 240 190 200S270 170 300 195V300H0Z" fill="${dark}" opacity=".75"/><path d="M0 245C60 215 140 275 200 240S280 225 300 235V300H0Z" fill="${dark}"/>`,
    `<rect width="300" height="300" fill="${dark}"/>${[230, 180, 130, 80, 34].map((r, i) => `<circle cx="${x}" cy="170" r="${r}" fill="${light}" opacity="${[0.14, 0.2, 0.28, 0.45, 1][i]}"/>`).join('')}`,
    `<rect width="300" height="300" fill="url(#g)"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M${i * 75 - 90} 300L${i * 75 + 60} 0h34L${i * 75 - 56} 300Z" fill="${i % 2 ? dark : light}" opacity=".6"/>`).join('')}`,
  ][n % 3];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="300" height="300"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="${dark}"/><stop offset="1" stop-color="${light}"/></linearGradient></defs>${art}</svg>`;
}

const item = (n: number, name: string, artist?: string) => ({ uri: `library://${n}`, name, image: cover(n), ...(artist && { artists: [{ name: artist }] }) });
const PLAYLISTS = [item(1, 'Dinner with friends'), item(2, 'Slow Sunday'), item(3, 'Kitchen dance'), item(4, 'Rain on the roof'), item(5, 'Morning coffee')];
const ALBUMS = [item(0, 'Paper Boats', 'The Placeholders'), item(6, 'North Window', 'Sample & Sons'), item(7, 'Small Hours', 'Lorem Trio'), item(8, 'Tin Roof', 'The Placeholders'), item(9, 'Long Way Home', 'Sample & Sons')];

/** What a sensor said in the 24 hours before `now`, every quarter of an hour, on its way from one of these values to the next. */
const day = (now: number, values: number[]) => Array.from({ length: 97 }, (_, i) => {
  const at = i / 96 * (values.length - 1);
  const [from, to] = [values[Math.floor(at)]!, values[Math.ceil(at)]!];
  return { s: (from + (to - from) * (at % 1)).toFixed(2), lu: (now - 864e5 + i * 9e5) / 1e3 };
});
/** Home Assistant at that moment. The rooms are as on an evening: only Climate shows their day. */
const hassAt = (now: number, { weather, degrees }: Moment): Extra => ({
  ...townhouse,
  config: { ...townhouse.config, unit_system: { temperature: '°C', length: 'km', area: 'm²', wind_speed: 'm/s' } },
  locale: { language: 'en-GB', time_format: '24' },
  entities: Object.fromEntries(['kitchen', 'bedroom'].map((room) => [`media_player.${room}`, { entity_id: `media_player.${room}`, platform: 'music_assistant' }])),
  ws: {
    'music_assistant.get_library playlist': { response: { items: PLAYLISTS } }, 'music_assistant.get_library album': { response: { items: ALBUMS } },
    'history/history_during_period': {
      'sensor.living_room_temperature': day(now, [20.8, 20.5, 20.1, 19.9, 20.3, 21.2, 21.8, 22.0, 21.8, 21.6, 21.6, 21.4]),
      'sensor.kitchen_temperature': day(now, [21.2, 20.9, 20.6, 20.4, 21.3, 22.2, 21.8, 21.7, 21.9, 23.1, 22.7, 22.3]),
      'sensor.bedroom_temperature': day(now, [19.5, 19.0, 18.6, 18.4, 18.8, 19.3, 19.7, 19.9, 19.8, 19.4, 19.2, 19.1]),
      'sensor.bathroom_temperature': day(now, [22.2, 22.0, 21.8, 21.9, 24.3, 23.4, 22.7, 22.6, 22.4, 22.8, 23.7, 23.5]),
      'sensor.study_desk_temperature': day(now, [21.1, 20.7, 20.4, 20.8, 22.1, 22.9, 23.3, 23.6, 23.4, 23.2, 23.1, 23.0]),
      'sensor.garden_temperature': day(now, [-1.7, -2.6, -3.4, -3.8, -1.9, 1, 3.3, 4.5, 4, 2.2, 0.9, 0].map((change) => degrees + change)),
      // It has been like this for hours: snow lies in the garden.
      'weather.home': [20, 15, 10, 5].map((hours) => ({ s: weather, a: { temperature: degrees, temperature_unit: '°C' }, lu: now / 1e3 - hours * 3600 })),
      // Cooler at night, and heating in the morning.
      'climate.downstairs': thermostatDay(now, [[24, 21, 'idle'], [20.7, 19, 'idle'], [14.2, 21, 'heating'], [9.7, 21, 'idle']]),
      'climate.upstairs': thermostatDay(now, [[24, 20, 'idle'], [21.2, 18, 'idle'], [13.7, 20, 'heating'], [8.2, 20, 'idle'], [2.2, 20, 'heating']]),
      'climate.study': thermostatDay(now, [[24, 22, 'idle'], [21.7, 19, 'idle'], [15.7, 22, 'heating'], [12.4, 22, 'idle']]),
      'climate.bathroom': thermostatDay(now, [[24, 24, 'heating'], [21.7, 21, 'idle'], [16.2, 24, 'heating'], [14.2, 24, 'idle'], [5.2, 24, 'heating']]),
    },
  },
});

const lamp = (brightness: number, rgb = [255, 178, 92]) => s('on', { supported_color_modes: ['color_temp', 'xy'], brightness, rgb_color: rgb });
const room = (brightness: number, ...members: string[]) => s('on', { supported_color_modes: ['color_temp', 'xy'], brightness, rgb_color: [255, 178, 92], entity_id: members });
const thermostat = (current: number, target: number, action: string) =>
  s('heat', { hvac_modes: ['off', 'heat', 'cool'], min_temp: 7, max_temp: 35, target_temp_step: 0.5, current_temperature: current, temperature: target, hvac_action: action });
const warmth = (degrees: number) => s(String(degrees), { unit_of_measurement: '°C', device_class: 'temperature' });
/** By day every lamp is off, and the mower is out while the weather is fine. */
const daytime = (states: TestStates): TestStates => ({
  ...states, 'lawn_mower.garden': s('mowing', { friendly_name: 'Mower' }),
  ...Object.fromEntries(Object.entries(states).filter(([id]) => id.startsWith('light.')).map(([id, { attributes }]) => [id, s('off', { ...attributes, brightness: null })])),
});
const statesAt = (now: number, { sun: [elevation, azimuth], weather, degrees, wind: [speed, from] }: Moment): TestStates => ({
  ...townhouseStates(),
  'sun.sun': s(elevation > 0 ? 'above_horizon' : 'below_horizon', { elevation, azimuth }),
  'weather.home': s(weather, {
    temperature: Math.round(degrees), temperature_unit: '°C', humidity: 63, wind_speed: speed, wind_bearing: from, wind_speed_unit: 'm/s', precipitation_unit: 'mm',
  }),
  'lawn_mower.garden': s('docked', { friendly_name: 'Mower' }),
  'sensor.garden_temperature': warmth(degrees), 'sensor.living_room_temperature': warmth(21.4), 'sensor.kitchen_temperature': warmth(22.3), 'sensor.bedroom_temperature': warmth(19.1),
  'sensor.bathroom_temperature': warmth(23.5), 'sensor.study_desk_temperature': warmth(23), 'sensor.dryer_drum_temperature': warmth(22),
  'climate.downstairs': thermostat(21.4, 21, 'idle'), 'climate.upstairs': thermostat(19.1, 20, 'heating'), 'climate.study': thermostat(23, 22, 'idle'), 'climate.bathroom': thermostat(23.5, 24, 'heating'),
  'binary_sensor.smoke_upstairs': s('off'), 'lock.garage_side': s('locked'), 'binary_sensor.closet_door': s('off'), 'sensor.feeder_scale': s('180', { unit_of_measurement: 'g' }),
  'media_player.study_tv': s('off'),
  'sensor.dishwasher_status': s(weather === 'partlycloudy' ? 'in_use' : 'inactive'),
  'vacuum.upstairs': s('docked', { supported_features: 8764 }), 'sensor.upstairs_battery': s('100'), 'script.goodnight': s('off'),
  'light.living_room_all': room(190, 'light.living_room_ceiling', 'light.living_room_reading'), 'light.living_room_ceiling': lamp(238, [255, 170, 79]), 'light.living_room_reading': lamp(210, [255, 150, 60]),
  'light.kitchen_all': room(220, 'light.kitchen_ceiling_1', 'light.kitchen_ceiling_2'), 'light.kitchen_ceiling_1': lamp(220, [255, 205, 140]), 'light.kitchen_ceiling_2': lamp(220, [255, 205, 140]),
  'light.hall': lamp(165, [255, 123, 72]), 'light.garden_string': lamp(150, [255, 190, 90]), 'light.kids_room': lamp(245, [162, 101, 255]), 'light.bathroom_mirror': lamp(195, [75, 227, 228]), 'light.study': lamp(255, [72, 154, 255]),
  'light.bedroom_all': room(80, 'light.bedroom_ceiling_lamp', 'light.bedroom_bedside'), 'light.bedroom_bedside': lamp(245, [255, 141, 62]),
  'media_player.kitchen': s('playing', {
    media_title: 'Paper Boats', media_artist: 'The Placeholders', media_album_name: 'Paper Boats', entity_picture: cover(0), friendly_name: 'Kitchen',
    media_duration: 214, media_position: 83, media_position_updated_at: new Date(now).toISOString(), volume_level: 0.35, is_volume_muted: false, shuffle: true, repeat: 'off', supported_features: 8320959,
  }),
});

/** The townhouse without what belongs to one time of the year, with a dark wooden floor, two more thermostats and the buttons that most homes have. */
function prepareHome(settings: Settings, style: BackgroundStyle) {
  delete settings.texts;
  settings.home!.background_style = style;
  settings.home!.climate_modes = ['off', 'heat', 'cool'];
  settings.rooms.study!.climate = 'climate.study';
  settings.rooms.bath!.climate = 'climate.bathroom';
  const [ground] = settings.plan!.floors;
  for (const floor of settings.plan!.floors) floor.flooring = { colour: '#604634', boards: 'across' }; // the sun shows best on a dark one
  ground!.rooms.garage!.plain = true;
  const living = ground!.rooms.living!;
  living.lamps = living.lamps!.filter(({ name }) => name !== 'Christmas tree');
  ground!.furniture = ground!.furniture!.filter(({ symbol }) => symbol !== 'christmas-tree');
  for (const device of settings.devices!) if (device.kind === 'player') device.module = 'music-assistant';
  settings.actions = [{ name: 'Goodnight', icon: 'mdi:weather-night', colour: '#818cf8', run: 'script.goodnight' }, ...settings.actions!.filter(({ short }) => short !== 'Out')];
}

/** The Home Map at one of these moments. */
function map(name: keyof typeof MOMENTS, style: BackgroundStyle = 'abstract') {
  const moment: Moment = MOMENTS[name];
  const now = Date.parse(moment.time);
  const states = statesAt(now, moment);
  return {
    base: 'townhouse', home: (settings: Settings) => prepareHome(settings, style),
    hass: hassAt(now, moment), states: moment.sun[0] > 10 ? daytime(states) : states, time: moment.time,
  } as const;
}

/** Screens for the guide. The two plates in the cover illustration use the map's floor drawings. */
const evening = map('sunset', 'ribbons');
const night = map('night', 'classic');
const panel = map('sunset', 'subtle');
const plan = { ...night, prep: [{ click: '.head [data-tab="lights"]' }] };
const editor = map('sunny');
export const screens = {
  ground: plan,
  upper: { ...plan, config: { floor: 'upper' } },
  editor: {
    ...editor, tag: 'home-settings-card', hass: { ...editor.hass, user: { is_admin: true } },
    prep: [{ click: '[data-a=plan]' }, { click: '[data-mode=furniture]' }, { click: '.piece[data-key="piece 9"]' }],
  },
  styles: {
    ...editor, tag: 'home-settings-card', hass: { ...editor.hass, user: { is_admin: true } },
    prep: [{ click: '[data-a=background]' }],
  },
  live: { ...evening, viewport: 'phone' },
  lights: { ...night, viewport: 'phone', config: { floor: 'upper' }, prep: [{ click: '.low [data-tab="lights"]' }] },
  climate: { ...map('snow'), viewport: 'phone', prep: [{ click: '.low [data-tab="climate"]' }] },
  chores: { ...map('clouds', 'classic'), viewport: 'phone', prep: [{ click: '.low [data-tab="chores"]' }, { click: '#rc0' }, { click: '#rc1' }] },
  music: { ...evening, prep: [{ click: '#rc-mu .pl-art' }, { wait: 800 }] },
  custom: {
    ...editor, states: { ...editor.states, 'sensor.car_charger_full_at': s('2026-10-17T16:00:00Z', { device_class: 'timestamp' }) },
    home: (settings: Settings) => {
      prepareHome(settings, 'abstract');
      settings.home!.tabs = ['home', 'lights', 'climate', 'chores'];
      settings.home!.collections = [{
        id: 'garage', name: 'Garage', icon: 'mdi:garage', map: true,
        sections: [{ name: 'Parking', devices: ['car-charger'], actions: ['garage'] }, { name: 'Laundry', devices: ['dryer'] }],
      }];
    },
    prep: [{ click: '.head [data-tab="garage"]' }],
  },
  panel: { ...panel, tag: 'room-panel-card', viewport: 'panel' },
  idle: {
    ...panel, tag: 'room-panel-card', viewport: 'panel',
    home: (settings: Settings) => { panel.home(settings); withPhotos(settings); },
    states: { ...panel.states, 'media_player.kitchen': s('idle') },
    hass: { ...panel.hass, ws: { ...panel.hass.ws, ...album(1) } },
  },
} satisfies Record<string, Omit<Scenario, 'name'>>;
