// Example home states for browser tests, with fictional devices and residents.
// Only the attributes the cards read are kept. Fixtures copy this and change what a scenario needs.

import type { Settings } from '../config/load.mts';
import type { HassState } from '../src/core/ha.ts';

export type TestState = HassState & { attributes: Record<string, unknown> };
export type TestStates = Record<string, TestState>;
export type StateChanges = Record<string, TestState | null | undefined>;
export const s = (state: string, attributes: Record<string, unknown> = {}) => ({ state, attributes });
/** The averages of the hours before `now`, as Home Assistant keeps them: on their way from one of these values to the next. */
export const averagesBefore = (now: number, days: number, values: number[]) => Array.from({ length: 24 * days }, (_, i) => {
  const at = i / (24 * days - 1) * (values.length - 1), low = Math.floor(at);
  const start = Math.floor(now / 36e5) * 36e5 - (24 * days - i) * 36e5;
  return { start, end: start + 36e5, mean: Math.round(100 * (values[low]! + (at - low) * (values[Math.ceil(at)]! - values[low]!))) / 100 };
});
type ThermostatChange = [hoursAgo: number, target: number, action: string, mode?: string];
/** What a thermostat did before `now`, as Home Assistant's history has it. */
export const thermostatDay = (now: number, changes: ThermostatChange[]) =>
  changes.map(([hours, temperature, hvac_action, mode = 'heat']) => ({ s: mode, a: { temperature, hvac_action }, lu: now / 1e3 - hours * 3600 }));

export const W = 'demo_washing_machine_';
export const V = 'demo_robot_';

export const PROGRAMS = [
  'automatic30_auto30_auto30', 'cotton_cotton_cotton', 'darkwash_darkwash_darkwash', 'delicatessilk_delicatessilk_delicatessilk',
  'delicatessilk_delicatessilk_delicatessilkmp', 'drumclean_drumclean70_drumclean70', 'easycare_easycare_easycare',
  'labeleu19_labeleu19_eco4060', 'mix_mix_mix', 'rinse_rinse_rinse', 'sensitive_sensitive_sensitive',
  'shirtsblouses_shirtsblouses_shirtsblouses', 'shirtsblouses_sportfitness_sportfitness', 'spin_spin_spindrain',
  'steaming_steaming_steaming', 'super153045_super1530_super1530', 'waterproofidos_waterproofidos_waterproofidos', 'wool_wool_wool',
].map((p) => `laundrycare_washer_program_${p}`);
export const TEMPS = ['cold', 'gc20', 'gc30', 'gc40', 'gc50', 'gc60', 'gc70', 'gc80', 'gc90'];
export const SPINS = ['rpm1000', 'ulhigh', 'rpm1200', 'rpm1400', 'rpm1500', 'rpm1600', 'rpm400', 'rpm600', 'rpm700', 'ulmedium', 'rpm800', 'rpm900'];

const thermostat = (name: string, current: number, target: number, action: string) =>
  s('heat', { hvac_modes: ['heat', 'sleep', 'off'], min_temp: 7, max_temp: 35, target_temp_step: 0.5, current_temperature: current, temperature: target, hvac_action: action, friendly_name: name });

const room = (name: string, on: boolean, members: string[], rgb?: number[], brightness?: number) =>
  s(on ? 'on' : 'off', { supported_color_modes: ['brightness'], brightness: on ? brightness : null, rgb_color: on ? rgb : null, is_hue_group: true, entity_id: members, friendly_name: name });

const LIVING = [
  'extended_color_light_5', 'extended_color_light_4_2', 'extended_color_light_1_2', 'extended_color_light_6_2', 'hue_filament_bulb_2',
  'extended_color_light_3_2', 'extended_color_light_2_2', 'extended_color_light_7', 'extended_color_light_5_2', 'hue_filament_bulb_3',
  'lava_lamp', 'extended_color_light_6', 'extended_color_light_8', 'hue_color_lamp_3', 'tv_backlight', 'hue_filament_bulb_1',
].map((x) => `light.demo_${x}`);
const KITCHEN = ['hue_color_lamp_2', 'kitchen_kitchen_ceiling_3', 'kitchen_kitchen_ceiling_1', 'hue_color_lamp_1', 'kitchen_kitchen_ceiling_2', 'kitchen_kitchen_ceiling_4'].map((x) => `light.demo_${x}`);
const BEDROOM = ['light.demo_hue_color_spot_1', 'light.demo_dimmable_light_1', 'light.demo_hue_color_spot_2'];
const OFFICE = ['light.demo_hue_play_1', 'light.demo_hue_color_lamp_3_2', 'light.demo_hue_color_lamp_4', 'light.demo_hue_lightstrip_plus_1'];
const BATHROOM = ['light.demo_color_temperature_light_2_2', 'light.demo_hue_smart_plug_1', 'light.demo_color_temperature_light_1_2'];
const ENTRY = ['light.demo_extended_color_light_1_3', 'light.demo_extended_color_light_3_3', 'light.demo_extended_color_light_2_3'];

const bulbs = (ids: readonly string[], state: string, look: Record<string, unknown> = {}) =>
  Object.fromEntries(ids.map((id) => [id, s(state, { supported_color_modes: ['brightness'], ...look })]));
/** A light group and its bulbs, all in one state, as Home Assistant has them. */
export function lightGroup(base: TestStates, id: string, state: string, look: Record<string, unknown> = {}) {
  const { attributes } = base[id]!;
  const { brightness, rgb_color, ...rest } = attributes;
  return { [id]: s(state, state === 'unavailable' ? {} : { ...rest, ...look }), ...bulbs(attributes.entity_id as string[], state, look) };
}

export const house = () => ({
  'sun.sun': s('below_horizon', { elevation: -48.57, azimuth: 344.39, friendly_name: 'Sun' }),
  'person.demo_resident': s('home', { friendly_name: 'Alex Example' }),
  'input_boolean.demo_guest_mode': s('off', { friendly_name: 'Guest mode' }),
  'weather.demo_forecast_home': s('partlycloudy', { temperature: -1.6, humidity: 81, wind_speed: 6.19, wind_speed_unit: 'm/s', friendly_name: 'Home' }),
  'sensor.demo_balcony_air_temperature': s('6.33', { unit_of_measurement: '°C', device_class: 'temperature' }),
  'sensor.demo_balcony_air_humidity': s('42.42', { unit_of_measurement: '%', device_class: 'humidity' }),
  'lock.demo_front': s('unlocked', { friendly_name: 'Front door lock' }),
  'binary_sensor.demo_door_sensor_contact': s('off', { device_class: 'door' }),
  'binary_sensor.demo_smoke_detector_smoke': s('off', { device_class: 'smoke' }),
  'cover.demo_curtain': s('open', { current_position: 100, device_class: 'curtain' }),
  'cover.demo_curtain_2': s('open', { current_position: 100, device_class: 'curtain' }),
  'input_datetime.demo_wake_up': s('07:00:00', { has_date: false, has_time: true, hour: 7, minute: 0, second: 0, friendly_name: 'Wake-up time' }),
  'input_boolean.demo_wake_up': s('off', { friendly_name: 'Wake-up alarm' }),
  'input_datetime.demo_wake_up_weekend': s('09:30:00', { has_date: false, has_time: true, hour: 9, minute: 30, second: 0, friendly_name: 'Wake-up time at the weekend' }),
  'input_boolean.demo_wake_up_weekend': s('off', { friendly_name: 'Wake-up alarm at the weekend' }),
  'input_boolean.demo_wake_up_curtains': s('on', { friendly_name: 'Wake up with the curtains' }),
  'input_boolean.demo_wake_up_lights': s('on', { friendly_name: 'Wake up with the lights' }),
  'input_number.demo_wake_up_brightness': s('80.0', { min: 5, max: 100, step: 5, mode: 'slider', friendly_name: 'Wake-up brightness' }),
  'input_number.demo_wake_up_minutes': s('15.0', { min: 1, max: 60, step: 1, mode: 'slider', friendly_name: 'Wake-up duration' }),

  'climate.demo_living_room_thermostat': thermostat('Living room thermostat', 22.4, 22, 'heating'),
  'climate.demo_bedroom_thermostat': thermostat('Bedroom thermostat', 19.7, 19, 'off'),
  'climate.demo_office_thermostat': thermostat('Office thermostat', 21.6, 19, 'off'),
  'climate.demo_bathroom_thermostat': thermostat('Bathroom thermostat', 24.9, 22, 'off'),

  'light.demo_living_room': room('Living room', true, LIVING, [255, 182, 74], 127),
  'light.demo_kitchen': room('Kitchen', true, KITCHEN, [255, 161, 40], 128),
  'light.demo_bedroom': room('Bedroom', false, BEDROOM),
  'light.demo_office': room('Office', false, OFFICE),
  'light.demo_bathroom': room('Bathroom', false, BATHROOM),
  'light.demo_entry': room('Entry', false, ENTRY),
  ...bulbs(LIVING, 'on', { brightness: 127, rgb_color: [255, 182, 74] }), ...bulbs(KITCHEN, 'on', { brightness: 128, rgb_color: [255, 161, 40] }),
  ...bulbs([...BEDROOM, ...OFFICE, ...BATHROOM, ...ENTRY], 'off'),
  'light.demo_hue_lightstrip_plus_1': s('unavailable'),
  'sensor.demo_living_room_air_temperature': s('22.38', { unit_of_measurement: '°C', device_class: 'temperature' }),
  'sensor.demo_living_room_air_humidity': s('38.95', { unit_of_measurement: '%', device_class: 'humidity' }),
  'sensor.demo_kitchen_air_temperature': s('23.39', { unit_of_measurement: '°C', device_class: 'temperature' }),
  'sensor.demo_kitchen_air_humidity': s('33.28', { unit_of_measurement: '%', device_class: 'humidity' }),
  'sensor.demo_office_air_temperature': s('21.84', { unit_of_measurement: '°C', device_class: 'temperature' }),
  'sensor.demo_office_air_humidity': s('34.10', { unit_of_measurement: '%', device_class: 'humidity' }),
  'sensor.demo_bedroom_air_temperature': s('19.71', { unit_of_measurement: '°C', device_class: 'temperature' }),
  'sensor.demo_bedroom_air_humidity': s('41.86', { unit_of_measurement: '%', device_class: 'humidity' }),
  'sensor.demo_bathroom_air_temperature': s('23.84', { unit_of_measurement: '°C', device_class: 'temperature' }),
  'sensor.demo_bathroom_air_humidity': s('57.12', { unit_of_measurement: '%', device_class: 'humidity' }),

  'script.demo_goodnight': s('off', { friendly_name: 'Goodnight' }),
  'script.demo_lights_out': s('off', { friendly_name: 'All off' }),
  'script.demo_open_downstairs_door': s('off', { friendly_name: 'Open downstairs door' }),

  [`vacuum.${V}robot_cleaner`]: s('docked', { friendly_name: 'Xiaomi Robot Vacuum 5 Pro Robot Cleaner' }),
  [`sensor.${V}status`]: s('charged'),
  [`sensor.${V}battery_level`]: s('100.0', { unit_of_measurement: '%', device_class: 'battery' }),
  [`sensor.${V}cleaning_area`]: s('0'),
  [`sensor.${V}cleaning_time`]: s('0', { unit_of_measurement: 'seconds' }),

  'media_player.demo_lounge_audio': s('idle', {
    volume_level: 1,
    is_volume_muted: false,
    media_title: 'Play That Funky Music',
    media_artist: 'Wild Cherry',
    media_album_name: 'Wild Cherry',
    shuffle: true,
    entity_picture: '/api/media_player_proxy/media_player.demo_lounge_audio?token=test',
    friendly_name: 'Lounge speaker',
  }),

  'input_boolean.demo_laundry_waiting': s('off', { friendly_name: 'Laundry waiting' }),
  [`sensor.${W}operation_state`]: s('inactive', { friendly_name: 'Siemens Washer Operation State' }),
  [`sensor.${W}power_state`]: s('off'),
  [`switch.${W}power`]: s('off'),
  [`sensor.${W}active_program`]: s('unknown', { options: PROGRAMS }),
  [`select.${W}selected_program`]: s('unknown', { options: PROGRAMS }),
  [`sensor.${W}program_progress`]: s('unavailable', { unit_of_measurement: '%' }),
  [`sensor.${W}remaining_program_time`]: s('unavailable', { unit_of_measurement: 'h', device_class: 'duration' }),
  [`binary_sensor.${W}program_finished`]: s('off'),
  [`select.${W}washing_temperature`]: s('gc40', { options: TEMPS }),
  [`select.${W}spin_speed`]: s('rpm1600', { options: SPINS }),
  [`sensor.${W}spin_speed`]: s('rpm1600'),
  [`button.${W}start`]: s('unavailable'),
  [`button.${W}pause`]: s('unavailable'),
  [`button.${W}abort`]: s('unavailable'),
  [`sensor.${W}completed_count`]: s('3'),
  [`binary_sensor.${W}fatal_error`]: s('off', { device_class: 'problem', friendly_name: 'Siemens Washer Fatal Error' }),
  [`binary_sensor.${W}pump_error`]: s('off', { device_class: 'problem', friendly_name: 'Siemens Washer Pump Error' }),
  [`binary_sensor.${W}water_level_high`]: s('off', { device_class: 'problem', friendly_name: 'Siemens Washer Water Level High' }),
  [`binary_sensor.${W}door_open_alarm`]: s('off', { device_class: 'problem', friendly_name: 'Siemens Washer Door Open Alarm' }),

  // For Home health (switches, automations, updates, batteries); names as in HA.
  'switch.demo_coffee_machine': s('on'),
  'switch.demo_office_fan': s('off'),
  'automation.demo_battery_low': s('on'),
  'automation.demo_desk_at_dusk': s('on'),
  'automation.demo_vacuum_mop_phase_tracker': s('on'),
  'automation.demo_old_test': s('off'),
  'update.demo_music_assistant_server_update': s('on', { supported_features: 1 }),
  'update.demo_phlex': s('on', { supported_features: 0 }),
  'update.demo_home_assistant_core_update': s('off', { supported_features: 1 }),
  'sensor.demo_bathroom_radiator_battery': s('20', { device_class: 'battery', unit_of_measurement: '%', friendly_name: 'Bathroom radiator Battery' }),
  'binary_sensor.demo_bathroom_radiator_battery_low': s('on', { device_class: 'battery', friendly_name: 'Bathroom radiator Battery low' }),
  'sensor.demo_bedroom_radiator_battery': s('22', { device_class: 'battery', unit_of_measurement: '%', friendly_name: 'Bedroom radiator Battery' }),
  'binary_sensor.demo_outside_air_battery_low': s('on', { device_class: 'battery', friendly_name: 'Outside temp hum sensor Battery low' }),
});

/** Entity registry entries (device of each battery entity), for the low-battery list. */
export const registry = {
  'sensor.demo_bathroom_radiator_battery': { device_id: 'dev_bathroom_radiator' },
  'binary_sensor.demo_bathroom_radiator_battery_low': { device_id: 'dev_bathroom_radiator' },
  'sensor.demo_bedroom_radiator_battery': { device_id: 'dev_bedroom_radiator' },
  'binary_sensor.demo_outside_air_battery_low': { device_id: 'dev_outside_sensor' },
};

/** States with some entities changed (`null` removes one). */
export const withChanges = (base: TestStates, changes: StateChanges): TestStates => {
  const out = { ...base };
  for (const [key, state] of Object.entries(changes)) {
    if (state == null) delete out[key];
    else out[key] = state;
  }
  return out;
};

export const PLEX = 'media_player.demo_plex';
export const TV = 'media_player.demo_main_tv';
/** The menu for films, with a drop-down for what goes on and a text for the levels. */
export function withFilms(settings: Settings) {
  const lamp = (id: string, name: string, light: string, film: number, intermission: number) => ({ id, name, lights: ['light.demo_' + light], film, intermission });
  settings.films = {
    room: 'living', tv: 'tv', player: PLEX, module: 'plex',
    script: 'script.demo_movie', saved: 'scene.demo_movie_before', levels: 'input_text.demo_movie_levels', mode: 'input_select.demo_movie_mode',
    lamps: [lamp('tv', 'Backlight', 'tv_backlight', 40, 60), lamp('floor', 'Floor', 'hue_color_lamp_3', 0, 30), lamp('globe', 'Globes', 'extended_color_light_5', 0, 20), lamp('lava', 'Lava', 'lava_lamp', 100, 100), lamp('hallway', 'Hallway', 'hallway', 5, 40)],
  };
}
export const LEVELS = {
  film: { tv: 40, floor: 0, globe: 0, lava: 100, hallway: 5 },
  intermission: { tv: 60, floor: 30, globe: 20, lava: 100, hallway: 40 },
};
/** The film lamps and helpers. `mode`: what the drop-down says, with the lights as they were saved. */
export const films = (mode?: string) => ({
  ...Object.fromEntries(['tv_backlight', 'hue_color_lamp_3', 'extended_color_light_5', 'lava_lamp', 'hallway'].map((id, i) => [`light.demo_${id}`, s(i % 2 ? 'off' : 'on', { supported_color_modes: ['brightness'], brightness: 128 })])),
  'script.demo_movie': s('off'),
  'input_text.demo_movie_levels': s(JSON.stringify(LEVELS)),
  'input_select.demo_movie_mode': s(mode ?? 'Inactive'),
  ...(mode && { 'scene.demo_movie_before': s('unknown') }),
});
/** The same home with a switch in the menu: what is started there gets the lights for a film. */
export const START_LIGHTS = 'input_boolean.demo_movie_start';
/** The same, and a script that starts what is picked. */
export const START_SCRIPT = 'script.demo_start_film';
export const withStartScript = (settings: Settings) => { withStartLights(settings); settings.films!.start_script = START_SCRIPT; };
export const withStartLights = (settings: Settings) => { withFilms(settings); settings.films!.start_lights = START_LIGHTS; };
/** Plex on the TV, five seconds into an episode. */
export const episode = (state = 'playing') => ({
  [TV]: s('playing', { source: 'Plex' }),
  [PLEX]: s(state, { media_title: 'Example episode', media_series_title: 'Test show', media_season: 1, media_episode: 2, media_duration: 120, media_position: 5, supported_features: 152127 }),
});

/** The TV's Cast player, through which Plex shows its library. */
export const CAST = 'media_player.demo_main_cast';
const toWatch = (n: number, type: string, title: string, more = '') => ({
  title, media_class: type, media_content_type: type, media_content_id: `plex://demo/${n}${more}`, can_play: true, can_expand: type !== 'movie',
  thumbnail: n === 34 ? null : `http://plex.test:32400/library/metadata/${n}/thumb/1?X-Plex-Token=test`,
});
type Hubs = Record<string, ReturnType<typeof toWatch>[]>;
const answers = (hubs: Hubs) => Object.fromEntries(Object.entries(hubs).map(([hub, children]) =>
  [`media_player/browse_media plex://demo/server/${hub}`, { title: hub, media_content_type: 'hub', children }]));
const HUBS: Hubs = {
  'home.continue': [toWatch(24, 'movie', 'Salt (2024)', '?resume=1')],
  'home.ondeck': [toWatch(11, 'episode', 'Harbour Lights - S01E03 - Low water', '?resume=1')],
  'home.movies.recent': [toWatch(21, 'movie', 'The Lantern Maker (2026)'), toWatch(22, 'movie', 'Nine Quiet Miles (2025)'), toWatch(23, 'movie', 'Paper Orchard (2026)'),
    toWatch(24, 'movie', 'Salt (2024)'), toWatch(25, 'movie', 'Twelve Ferries (2023)')],
  'home.television.recent': [toWatch(31, 'episode', 'Harbour Lights - S01E04 - High water'), toWatch(32, 'season', 'Understudies - Season 2'),
    toWatch(33, 'show', 'Understudies (2023)'), toWatch(34, 'show', 'The Allotment (2026)')],
};
/** Made-up films and series in Plex's library, as Home Assistant's media browser gives them. One has no picture. */
export const SHELF = {
  entities: { [CAST]: { entity_id: CAST, platform: 'cast' } },
  ws: {
    'media_player/browse_media': { title: 'demo', media_content_type: 'server', media_content_id: 'plex://demo/server', children: [] },
    ...answers(HUBS),
  },
};
/** The TV with its own Plex app, which only has a player while it is open. `source`: what the TV shows; off without it. */
export const SCAN = 'button.demo_plex_scan';
export const APP = { ...SHELF, entities: { ...SHELF.entities, [SCAN]: { entity_id: SCAN, platform: 'plex' } } };
export const tvApp = (source?: string, player = 'unavailable') => ({
  [TV]: s(source ? 'on' : 'off', { supported_features: 24505, ...(source && { source, source_list: ['HDMI 1', 'Plex'] }) }),
  [PLEX]: s(player, { supported_features: 152127 }), [CAST]: s('off'),
});

/** An album for a screen that nobody uses, as Home Assistant's media browser gives one of Immich. */
export const ALBUM = 'media-source://immich/demo|albums|wall';
const photo = (n: number, type = 'image') => ({
  title: `IMG_${n}`, media_class: type, media_content_type: `${type}/jpeg`, media_content_id: `media-source://immich/demo|albums|wall|${n}|IMG_${n}.jpg|image/jpeg`,
  can_play: type === 'video', can_expand: false, thumbnail: `/immich/demo/${n}/thumbnail/image/jpeg`,
});
/** The album with these photos, and always a video and a folder, which don't show. */
export const album = (...photos: number[]) => ({
  [`media_source/browse_media ${ALBUM}`]: { title: 'Wall', media_class: 'directory', children: [
    ...photos.map((n) => photo(n)), photo(9, 'video'), { ...photo(10), media_class: 'directory', media_content_type: '', can_expand: true }] },
});
/** The home with that album. It shows at once, and not after minutes. */
export const withPhotos = (settings: Settings) => { settings.home = { ...settings.home, photos: { folder: ALBUM, minutes: 0.002 } }; };
