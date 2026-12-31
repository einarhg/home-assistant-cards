import { humanize } from '../../src/core/text.ts';
import { crowded, crowdedStates } from '../crowded.mts';
import { townhouse, townhouseStates } from '../townhouse.mts';
import type { Fixture } from '../fixture-types.mts';
import type { Settings } from '../../config/load.mts';
import { album, averagesBefore, CAST, episode, films, PLEX, SHELF, thermostatDay, TV, withFilms, withPhotos } from '../states.mts';
import type { TestState, TestStates } from '../states.mts';

type StateUpdater = (state: TestState) => TestState;
type Hour = [condition: string, temperature: number, precipitation: number, windSpeed: number];

function specificStates(state: TestState) {
  const value = state.attributes.specific_states;
  return typeof value === 'object' && value !== null ? value : {};
}
// Fake HA states for the Home Map (floorplan-panel-card): the map with the top bar and the side panel.
// `base` is the example home's starting states (17 Dec 2026, 04:15); each scenario changes what it needs.

const s = (state: string, attributes: Record<string, unknown> = {}, extra: Partial<Omit<TestState, "state" | "attributes">> = {}) => ({ state, attributes, ...extra });
const NOW = Date.parse('2026-12-17T04:15:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
const ago = (min: number, from = NOW) => iso(from - min * 6e4);

const V = 'demo_robot_';
const W = 'demo_washing_machine_';
const POS = 'sensor.demo_robot_vacuum_position';
const CHARGER = 'sensor.demo_robot_charger_position';
const at = (x: number, y: number, time: string) => s(JSON.stringify({ x, y, a: 148.59 }).replace(/,/g, ', ').replace(/:/g, ': '), { x, y, a: 148.59 }, { last_changed: time, last_updated: time });

// Lights: [state, brightness, rgb, kelvin]
const light = (name: string, on: string, brightness?: number, rgb?: number[] | null, kelvin?: number) =>
  s(on, { friendly_name: name, supported_color_modes: ['brightness'],
    ...(on === 'on' && { brightness, rgb_color: rgb || null, color_temp_kelvin: kelvin || null }) });
const group = (name: string, on: string, members: string[], brightness?: number, rgb?: number[] | null) => s(on, { supported_color_modes: ['brightness'], brightness: on === 'on' ? brightness : null, rgb_color: on === 'on' ? rgb : null, entity_id: members, friendly_name: name });
const AMBER = [255, 161, 40];
const QUAD = [255, 189, 86];
const TRI = [255, 179, 68];

const thermostat = (name: string, current: number, target: number, action: string, extra: Record<string, unknown> = {}) =>
  s('heat', {
    hvac_modes: ['heat', 'sleep', 'off'],
    min_temp: 7,
    max_temp: 35,
    target_temp_step: 0.5,
    current_temperature: current,
    temperature: target,
    hvac_action: action,
    specific_states: { last_temperature_datetime: ago(20), unavailable_underlying_entities: [], ...(extra.specific || {}) },
    safety_manager: { safety_state: extra.safety || 'off' },
    ...(extra.humidity != null ? { current_humidity: extra.humidity } : {}),
    friendly_name: name,
  });

const base = {
  'sun.sun': s('below_horizon', {
    elevation: -41.56,
    azimuth: 52.14,
    next_rising: '2026-12-17T11:13:15+00:00',
    next_setting: '2026-12-17T15:33:40+00:00',
    friendly_name: 'Sun',
  }),
  'weather.demo_forecast_home': s('partlycloudy', {
    temperature: -1.7,
    humidity: 83,
    wind_speed: 6.11,
    wind_speed_unit: 'm/s',
    wind_bearing: 355.2,
    friendly_name: 'Home',
  }),
  'sensor.demo_balcony_air_temperature': s('5.84', { unit_of_measurement: '°C', device_class: 'temperature' }),
  'sensor.demo_balcony_air_humidity': s('43.07', { unit_of_measurement: '%', device_class: 'humidity' }),
  'lock.demo_front': s('unlocked', { friendly_name: 'Front door lock' }),
  'binary_sensor.demo_door_sensor_contact': s('off', { device_class: 'door' }, { last_changed: '2026-12-16T21:30:19+00:00' }),
  'binary_sensor.demo_smoke_detector_smoke': s('off', { device_class: 'smoke' }),
  [`vacuum.${V}robot_cleaner`]: s('docked', { 'vacuum.sweep_mop_type': 4, battery_level: 100, friendly_name: 'Xiaomi Robot Vacuum 5 Pro Robot Cleaner' }),
  [`sensor.${V}status`]: s('charged'),
  [`sensor.${V}battery_level`]: s('100.0', { unit_of_measurement: '%', device_class: 'battery' }),
  'input_boolean.demo_vacuum_mop_phase': s('off'),
  [POS]: at(612, 15, '2026-12-17T01:03:21+00:00'),
  [CHARGER]: at(613, 15, '2026-12-17T01:03:21+00:00'),
  'sensor.demo_robot_vacuum_room_name': s('unknown'),
  [`sensor.${W}operation_state`]: s('inactive', { friendly_name: 'Siemens Washer Operation State' }, { last_changed: '2026-12-15T18:39:57+00:00' }),
  [`sensor.${W}remaining_program_time`]: s('unavailable', { unit_of_measurement: 'h', device_class: 'duration' }),
  'input_boolean.demo_laundry_waiting': s('off', { friendly_name: 'Laundry waiting' }),
  'script.demo_goodnight': s('off', { friendly_name: 'Goodnight' }),
  'script.demo_open_downstairs_door': s('off', { friendly_name: 'Open downstairs door' }),
  'switch.demo_hot_tub': s('on', { friendly_name: 'Hot tub' }),
  'sensor.demo_hot_tub_power': s('0', { unit_of_measurement: 'W', device_class: 'power' }),
  'switch.demo_scooter_charger': s('on', { friendly_name: 'Scooter charger' }),
  'cover.demo_curtain': s('open', { current_position: 100, device_class: 'curtain' }),
  'cover.demo_curtain_2': s('open', { current_position: 100, device_class: 'curtain' }),
  'media_player.demo_main_tv': s('on', { source: 'HDMI 4', friendly_name: 'Demo television' }),
  'media_player.demo_main_cast': s('off', { friendly_name: 'Demo television' }),

  // Music Assistant players (and two other players that are not Music Assistant's)
  'media_player.demo_lounge_audio': s('idle', {
    volume_level: 1,
    is_volume_muted: false,
    media_content_id: 'spotify://track/5uuJruktM9fMdN9Va0DUMl',
    media_duration: 300,
    media_position: 203,
    media_position_updated_at: '2026-12-16T20:57:29+00:00',
    media_title: 'Play That Funky Music',
    media_artist: 'Wild Cherry',
    media_album_name: 'Wild Cherry',
    shuffle: true,
    entity_picture: '/api/media_player_proxy/media_player.demo_lounge_audio?token=test',
    friendly_name: 'Lounge speaker',
  }),
  'media_player.demo_speaker_2': s('idle', { volume_level: 0.73, is_volume_muted: false, shuffle: false, friendly_name: 'Demo speaker' }),
  'media_player.demo_second_tv': s('idle', {
    volume_level: 1,
    media_content_id: 'spotify://track/5cwN1htZyoWqZCc33f3RfE',
    media_duration: 232,
    media_position: 2,
    media_title: 'The High Road',
    media_artist: 'Broken Bells/Danger Mouse/James Mercer',
    shuffle: false,
    friendly_name: 'Demo television',
  }),
  'media_player.demo_small_tv': s('unavailable', { friendly_name: 'Demo small television' }),
  'media_player.demo_speaker': s('idle', { friendly_name: 'Demo speaker' }),

  // Rooms
  'sensor.demo_kitchen_air_temperature': s('23.46', { unit_of_measurement: '°C' }),
  'sensor.demo_kitchen_air_humidity': s('32.86', { unit_of_measurement: '%' }),
  'sensor.demo_office_air_temperature': s('21.42', { unit_of_measurement: '°C' }),
  'sensor.demo_office_air_humidity': s('34.6', { unit_of_measurement: '%' }),
  'sensor.demo_living_room_air_temperature': s('22.37', { unit_of_measurement: '°C' }),
  'sensor.demo_living_room_air_humidity': s('38.75', { unit_of_measurement: '%' }),
  'sensor.demo_bedroom_air_temperature': s('19.48', { unit_of_measurement: '°C' }),
  'sensor.demo_bedroom_air_humidity': s('41.67', { unit_of_measurement: '%' }),
  'sensor.demo_bathroom_air_temperature': s('23.91', { unit_of_measurement: '°C' }),
  'sensor.demo_bathroom_air_humidity': s('56.48', { unit_of_measurement: '%' }),
  'climate.demo_living_room_thermostat': thermostat('Living room thermostat', 22.4, 22, 'heating', { humidity: 38.75 }),
  'climate.demo_bathroom_thermostat': thermostat('Bathroom thermostat', 24.9, 22, 'off'),
  'climate.demo_office_thermostat': thermostat('Office thermostat', 21.1, 19, 'off'),
  'climate.demo_bedroom_thermostat': thermostat('Bedroom thermostat', 19.5, 19, 'off', { humidity: 41.67 }),
  'binary_sensor.demo_living_room_presence_occupancy': s('on', { device_class: 'occupancy' }, { last_changed: '2026-12-17T03:27:33+00:00' }),
  'binary_sensor.demo_entry_presence_occupancy': s('off', { device_class: 'occupancy' }, { last_changed: '2026-12-16T09:31:17+00:00' }),
  'binary_sensor.demo_ikea_motion_sensor_occupancy': s('off', { device_class: 'occupancy' }, { last_changed: '2026-12-16T21:31:03+00:00' }),
  'binary_sensor.demo_bathroom_presence_sensor_presence': s('off', { device_class: 'occupancy' }, { last_changed: '2026-12-17T03:27:47+00:00' }),
  'binary_sensor.demo_bathroom_motion_sensor_occupancy': s('off', { device_class: 'occupancy' }, { last_changed: '2026-12-15T18:40:37+00:00' }),

  // Lights
  'light.demo_kitchen_kitchen_ceiling_1': light('Kitchen ceiling 1', 'on', 164, AMBER),
  'light.demo_kitchen_kitchen_ceiling_2': light('Kitchen ceiling 2', 'on', 165, AMBER),
  'light.demo_kitchen_kitchen_ceiling_3': light('Kitchen ceiling 3', 'on', 90, AMBER),
  'light.demo_kitchen_kitchen_ceiling_4': light('Kitchen ceiling 4', 'on', 166, AMBER),
  'light.demo_hue_color_lamp_1': light('Kitchen table 1', 'on', 90, AMBER),
  'light.demo_hue_color_lamp_2': light('Kitchen table 2', 'on', 90, AMBER),
  'light.demo_extended_color_light_6': light('Living room quad 1', 'on', 138, QUAD),
  'light.demo_extended_color_light_8': light('Living room quad 2', 'on', 138, QUAD),
  'light.demo_extended_color_light_5': light('Living room quad 3', 'on', 138, QUAD),
  'light.demo_extended_color_light_7': light('Living room quad 4', 'on', 138, QUAD),
  'light.demo_extended_color_light_5_2': light('Living room tri 1', 'on', 138, TRI),
  'light.demo_extended_color_light_1_2': light('Living room tri 2', 'on', 138, TRI),
  'light.demo_extended_color_light_6_2': light('Living room tri 3', 'on', 138, TRI),
  'light.demo_extended_color_light_2_2': light('Hallway 1', 'on', 120, TRI),
  'light.demo_extended_color_light_3_2': light('Hallway 2', 'on', 120, TRI),
  'light.demo_extended_color_light_4_2': light('Hallway 3', 'on', 120, TRI),
  'light.demo_hue_filament_bulb_1': light('Globe 1', 'on', 83, [255, 147, 40], 2207),
  'light.demo_hue_filament_bulb_2': light('Globe 2', 'on', 81, [255, 147, 40], 2207),
  'light.demo_hue_filament_bulb_3': light('Globe 3', 'on', 83, [255, 147, 40], 2207),
  'light.demo_hue_color_lamp_3': light('Floor lamp', 'on', 69, [255, 138, 18], 2028),
  'light.demo_tv_backlight': light('TV backlight', 'on', 255, [255, 138, 17], 2020),
  'light.demo_lava_lamp': light('Lava lamp', 'on', 138, TRI),
  'light.demo_extended_color_light_2_3': light('Entry 1', 'off'),
  'light.demo_extended_color_light_1_3': light('Entry 2', 'off'),
  'light.demo_extended_color_light_3_3': light('Entry 3', 'off'),
  'light.demo_color_temperature_light_1_2': light('Bathroom ceiling 1', 'off'),
  'light.demo_color_temperature_light_2_2': light('Bathroom ceiling 2', 'off'),
  'light.demo_hue_smart_plug_1': s('off', { friendly_name: 'Bathroom mirror', supported_color_modes: ['onoff'] }),
  'light.demo_hue_color_lamp_3_2': light('Office ceiling', 'off'),
  'light.demo_hue_play_1': light('Monitor light', 'off'),
  'light.demo_hue_lightstrip_plus_1': s('unavailable', { friendly_name: 'Desk lightstrip' }),
  'light.demo_hue_color_lamp_4': light('Office lamp', 'off'),
  'light.demo_bedroom_ceiling': light('Bedroom ceiling', 'off'),
  'light.demo_dimmable_light_1': light('Bedroom wall', 'off'),
  'light.demo_hue_color_spot_1': light('Bed 1', 'off'),
  'light.demo_hue_color_spot_2': light('Bed 2', 'off'),
  'light.demo_outdoor_stringlight': light('Outdoor stringlight', 'on', 3),
  'light.demo_christmas_light': s('unavailable', { friendly_name: 'Christmas light' }),
  // light groups: a fixture with several lights switches the group that has exactly those lights
  'light.demo_hallway': group('Hallway', 'on', ['light.demo_extended_color_light_4_2', 'light.demo_extended_color_light_3_2', 'light.demo_extended_color_light_2_2'], 120, TRI),
  'light.demo_entry': group('Entry', 'off', ['light.demo_extended_color_light_1_3', 'light.demo_extended_color_light_3_3', 'light.demo_extended_color_light_2_3']),
  'light.demo_bathroom_ceiling': group('Bathroom ceiling', 'off', ['light.demo_color_temperature_light_1_2', 'light.demo_color_temperature_light_2_2']),
  'light.demo_kitchen': group('Kitchen', 'on', ['light.demo_hue_color_lamp_2', 'light.demo_kitchen_kitchen_ceiling_3', 'light.demo_kitchen_kitchen_ceiling_1', 'light.demo_hue_color_lamp_1', 'light.demo_kitchen_kitchen_ceiling_2', 'light.demo_kitchen_kitchen_ceiling_4'], 128, AMBER),
  'light.demo_bedroom': group('Bedroom', 'off', ['light.demo_hue_color_spot_1', 'light.demo_dimmable_light_1', 'light.demo_hue_color_spot_2']),
  'light.demo_office': group('Office', 'off', ['light.demo_hue_play_1', 'light.demo_hue_color_lamp_3_2', 'light.demo_hue_color_lamp_4', 'light.demo_hue_lightstrip_plus_1']),

  // Scenes (the room sheets list them)
  ...Object.fromEntries(
    [
      'living_room_chill_2', 'living_room_concentrate', 'living_room_energize', 'living_room_natural_light', 'living_room_nightlight',
      'living_room_read', 'living_room_relax', 'living_room_rest', 'living_room_ceiling_off', 'bedroom_chill', 'bedroom_off',
      'kitchen_chill_2', 'kitchen_natural_light', 'kitchen_off', 'entry_natural_light', 'entry_relax', 'office_bright',
      'office_chill_2', 'office_orange_fields', 'office_off', 'bathroom_natural_light', 'bathroom_relax', 'bathroom_off', 'hallway_off',
    ].map((x) => [`scene.demo_${x}`, s('2026-12-16T21:29:26+00:00', { friendly_name: humanize(x.replace(/_\d+$/, '')) })]),
  ),
};

/** `base` with some states replaced (null removes the entity; a function gets the old state). */
const states = (changes: Record<string, TestState | StateUpdater | null>, from: TestStates = base) => {
  const out = { ...from };
  Object.entries(changes).forEach(([id, v]) => {
    if (v == null) delete out[id];
    else if (typeof v === 'function') {
      const current = out[id];
      if (!current) throw new Error('No fixture for ' + id);
      out[id] = v(current);
    } else out[id] = v;
  });
  return out;
};
const attrs = (more: Record<string, unknown>) => (st: TestState) => ({ ...st, attributes: { ...st.attributes, ...more } });
const turn = (state: string, more: Record<string, unknown> = {}) => (st: TestState) => ({ ...st, state, attributes: { ...st.attributes, ...more } });

// Music Assistant: registry entries, devices and areas (the header names the room music plays in).
const REGISTRY = {
  entities: {
    'media_player.demo_lounge_audio': { entity_id: 'media_player.demo_lounge_audio', platform: 'music_assistant', device_id: 'dev_emergency' },
    'media_player.demo_speaker_2': { entity_id: 'media_player.demo_speaker_2', platform: 'music_assistant', device_id: 'dev_voice_ma' },
    'media_player.demo_second_tv': { entity_id: 'media_player.demo_second_tv', platform: 'music_assistant', device_id: 'dev_tv_ma' },
    'media_player.demo_small_tv': { entity_id: 'media_player.demo_small_tv', platform: 'music_assistant', device_id: 'dev_tv48_ma' },
    'media_player.demo_speaker': { entity_id: 'media_player.demo_speaker', platform: 'esphome', device_id: 'dev_voice' },
    'media_player.demo_main_tv': { entity_id: 'media_player.demo_main_tv', platform: 'webostv', device_id: 'dev_tv' },
  },
  devices: {
    dev_emergency: { id: 'dev_emergency', area_id: 'living_room' },
    dev_voice_ma: { id: 'dev_voice_ma', area_id: 'living_room' },
    dev_tv_ma: { id: 'dev_tv_ma', area_id: null },
    dev_tv48_ma: { id: 'dev_tv48_ma', area_id: null },
  },
  areas: { living_room: { area_id: 'living_room', name: 'Living Room' }, office: { area_id: 'office', name: 'Office' } },
  config: { latitude: 64.1, longitude: -21.9 }, // Reykjavik, for the moon
};

/** Hourly forecast from `start` (ms): one entry per item of `hours`: [condition, temp, precipitation, wind]. The wind turns by the hour. */
const hourly = (start: number, hours: Hour[]) =>
  hours.map(([condition, temperature, precipitation, wind_speed], i) => ({ datetime: iso(start + i * 36e5), condition, temperature, precipitation, wind_speed, wind_bearing: (150.4 + i * 40) % 360 }));
/** Strong wind on one day, no direction on another, and no wind at all on a third. */
const DAILY = [
  ['partlycloudy', 1.2, -3.1, { wind_speed: 7.4, wind_bearing: 355.2 }],
  ['snowy', -0.4, -4.8, { wind_speed: 17.8, wind_bearing: 104 }],
  ['cloudy', 2.6, -1.0, { wind_speed: 0.3 }],
  ['rainy', 4.1, 1.5, {}],
  ['sunny', 0.3, null, { wind_speed: 5.5, wind_bearing: 21.1 }],
  ['fog', 1.0, -2.0, { wind_speed: 3.1, wind_bearing: 210 }],
].map(([condition, temperature, templow, wind], i) =>
  ({ datetime: iso(Date.parse('2026-12-17T12:00:00Z') + i * 864e5), condition, temperature, templow, ...(wind as object) }));
function forecast<T>(list: T[]) {
  return { forecast: list };
}
const CALM = (start: number) =>
  hourly(start, [
    ['partlycloudy', -1.7, 0, 6.1], ['cloudy', -1.9, 0, 6.5], ['cloudy', -2.0, 0, 7.0], ['partlycloudy', -1.6, 0, 7.4], ['partlycloudy', -0.8, 0, 7.1],
    ['cloudy', 0.2, 0, 6.6], ['cloudy', 0.9, 0.1, 6.0], ['partlycloudy', 1.1, 0, 5.2], ['partlycloudy', 0.6, 0, 4.8], ['cloudy', 0.1, 0, 4.4],
    ['cloudy', -0.3, 0, 4.1], ['clear-night', -1.2, 0, 3.9], ['clear-night', -1.8, 0, 3.5],
  ]);

/** A reading every three hours of the day before `now`. */
const warmth = (now: number, values: number[]) => values.map((v, i) => ({ s: String(v), lu: now / 1e3 - (24 - i * 3) * 3600 }));
const WARMTH = { 'history/history_during_period': { 'sensor.demo_living_room_air_temperature': warmth(NOW, [21.4, 21.8, 22.6, 22.9, 22.4, 21.9, 22.1, 22.4]) } };
const hass = (start: number, hours?: ReturnType<typeof hourly> | null, more: Record<string, unknown> = {}) => ({
  ...REGISTRY,
  subscribe: {
    'weather/subscribe_forecast hourly': forecast(hours || CALM(start)),
    'weather/subscribe_forecast daily': forecast(DAILY),
  },
  ws: {
    ...more,
  },
});

// --- Afternoon: everything busy -------------------------------------------------------------
const DAY = Date.parse('2026-12-17T13:20:00Z');
const BEDROOM_DAY = thermostatDay(DAY, [[24, 20, 'heating'], [17, 18, 'idle'], [7, 21, 'heating']]);
const dayClimate = (st: TestState, more: Record<string, unknown> = {}) => attrs({ specific_states: { ...specificStates(st), last_temperature_datetime: ago(15, DAY) }, ...more })(st);
/** Map extractor samples every ten seconds (HA history, minimal response). */
const TRACK = [
  [612, 15], [613, 15], [-928, 1537], [-3045, 1972], [-2456, -893], [-1486, -1371], [-1958, -2214], [-3860, -1874], [-4412, -3132], [-3173, -2879],
].map(([x, y], i) => ({ s: JSON.stringify({ x, y, a: 90 }), lu: DAY / 1e3 - (11 - i) * 10 }));
const dayBusy = states({
  'sun.sun': attrs({ elevation: 2.6, azimuth: 181.2 }),
  'weather.demo_forecast_home': turn('sunny', { temperature: 1.4, humidity: 71, wind_speed: 3.2 }),
  'lock.demo_front': turn('locked'),
  [`vacuum.${V}robot_cleaner`]: turn('cleaning', { 'vacuum.sweep_mop_type': 3 }),
  [`sensor.${V}status`]: s('sweeping'),
  [`sensor.${V}battery_level`]: s('64.0', { unit_of_measurement: '%' }),
  [POS]: at(-2768, -2657, iso(DAY - 10_000)),
  [`sensor.${W}operation_state`]: s('run', { friendly_name: 'Siemens Washer Operation State' }, { last_changed: ago(50, DAY) }),
  [`sensor.${W}remaining_program_time`]: s('0.75', { unit_of_measurement: 'h', device_class: 'duration' }),
  'sensor.demo_hot_tub_power': s('1500', { unit_of_measurement: 'W' }),
  'script.demo_open_downstairs_door': s('on', { friendly_name: 'Open downstairs door' }),
  'cover.demo_curtain': s('open', { current_position: 40, device_class: 'curtain' }),
  'cover.demo_curtain_2': s('closed', { device_class: 'curtain' }),
  'media_player.demo_main_tv': turn('off'),
  'media_player.demo_lounge_audio': turn('playing', { media_position: 120, media_position_updated_at: ago(10 / 60, DAY), shuffle: false }),
  'binary_sensor.demo_living_room_presence_occupancy': s('on', { device_class: 'occupancy' }, { last_changed: ago(3 / 60, DAY) }),
  'binary_sensor.demo_bathroom_presence_sensor_presence': s('on', { device_class: 'occupancy' }, { last_changed: ago(30, DAY) }),
  'climate.demo_living_room_thermostat': (st) => dayClimate(st, { hvac_action: 'off' }),
  'climate.demo_bathroom_thermostat': (st) => dayClimate(st),
  'climate.demo_office_thermostat': (st) => dayClimate(st),
  'climate.demo_bedroom_thermostat': (st) => dayClimate(st, { hvac_action: 'heating', temperature: 21 }),
  'light.demo_hue_color_spot_1': light('Bed 1', 'on', 200, null, 2700),
  'light.demo_hue_color_spot_2': light('Bed 2', 'on', 40, null, 4000),
  'light.demo_hue_play_1': light('Monitor light', 'on', 255, [80, 120, 255]),
  'light.demo_bedroom': group('Bedroom', 'on', ['light.demo_hue_color_spot_1', 'light.demo_dimmable_light_1', 'light.demo_hue_color_spot_2'], 120, null),
});

// --- Evening: moonlight, washer done, door open ---------------------------------------------------
const EVE = Date.parse('2026-12-17T20:30:00Z');
const eveClimate = (st: TestState) => attrs({ specific_states: { ...specificStates(st), last_temperature_datetime: ago(5, EVE) } })(st);
const evening = states({
  'sun.sun': attrs({ elevation: -40.2, azimuth: 290.1, next_rising: '2026-12-18T11:14:02+00:00', next_setting: '2026-12-18T15:34:20+00:00' }),
  'weather.demo_forecast_home': turn('clear-night', { temperature: -4.2, humidity: 77, wind_speed: 1.4 }),
  'sensor.demo_balcony_air_temperature': s('-2.31', { unit_of_measurement: '°C' }),
  'binary_sensor.demo_door_sensor_contact': s('on', { device_class: 'door' }, { last_changed: ago(2, EVE) }),
  [`vacuum.${V}robot_cleaner`]: turn('returning'),
  [`sensor.${V}status`]: s('go charging'),
  [`sensor.${V}battery_level`]: s('31.0', { unit_of_measurement: '%' }),
  [`sensor.${W}operation_state`]: s('finished', { friendly_name: 'Siemens Washer Operation State' }, { last_changed: ago(25, EVE) }),
  'input_boolean.demo_laundry_waiting': s('on', { friendly_name: 'Laundry waiting' }),
  'input_boolean.demo_guest_mode': s('on', { friendly_name: 'Guest mode' }),
  'switch.demo_hot_tub': s('off', { friendly_name: 'Hot tub' }),
  'switch.demo_scooter_charger': s('off', { friendly_name: 'Scooter charger' }),
  'media_player.demo_lounge_audio': turn('paused', { media_position: 61, media_position_updated_at: ago(4, EVE) }),
  'climate.demo_living_room_thermostat': eveClimate,
  'climate.demo_bathroom_thermostat': eveClimate,
  'climate.demo_office_thermostat': eveClimate,
  'climate.demo_bedroom_thermostat': eveClimate,
  'light.demo_outdoor_stringlight': light('Outdoor stringlight', 'off'),
  'light.demo_christmas_light': light('Christmas light', 'on', 255),
  'light.demo_extended_color_light_2_3': light('Entry 1', 'on', 254, null, 3000),
  'light.demo_extended_color_light_1_3': light('Entry 2', 'off'),
  'light.demo_extended_color_light_3_3': light('Entry 3', 'off'),
  'light.demo_entry': group('Entry', 'on', ['light.demo_extended_color_light_1_3', 'light.demo_extended_color_light_3_3', 'light.demo_extended_color_light_2_3'], 254, null),
  'binary_sensor.demo_entry_presence_occupancy': s('on', { device_class: 'occupancy' }, { last_changed: ago(1, EVE) }),
});

// --- Problems: smoke, jammed lock, vacuum error, thermostats in trouble -------------------------
const alerts = states({
  'binary_sensor.demo_smoke_detector_smoke': s('on', { device_class: 'smoke' }),
  'lock.demo_front': turn('jammed'),
  [`vacuum.${V}robot_cleaner`]: turn('error', { 'vacuum.room_information': JSON.stringify({ rooms: [11, 12, 13, 14, 15, 16, 17].map((id) => ({ id, name: '' })), map_uid: 1800000000 }) }),
  [`sensor.${V}status`]: s('error'),
  [`sensor.${W}operation_state`]: s('error', { friendly_name: 'Siemens Washer Operation State' }),
  'input_boolean.demo_laundry_waiting': s('on'),
  'weather.demo_forecast_home': turn('exceptional'),
  'climate.demo_living_room_thermostat': attrs({ specific_states: { last_temperature_datetime: ago(5), unavailable_underlying_entities: ['number.demo_living_room_radiator_valve'] } }),
  'climate.demo_bathroom_thermostat': s('unavailable', { friendly_name: 'Bathroom thermostat' }),
  'climate.demo_office_thermostat': attrs({ specific_states: { last_temperature_datetime: ago(8 * 60 + 10), unavailable_underlying_entities: [] } }),
  'climate.demo_bedroom_thermostat': attrs({ safety_manager: { safety_state: 'on' } }),
  'media_player.demo_lounge_audio': s('unavailable', { friendly_name: 'Lounge speaker' }),
  'cover.demo_curtain': s('unavailable'),
});

// --- Everything offline ---------------------------------------------------------------------
const offline = Object.fromEntries(Object.entries(base).map(([id, st]) => [id, s('unavailable', { friendly_name: st.attributes.friendly_name })]));

const SHEET = '#sheet [data-act],#sheet button[data-light]';
const CHORES = '#chore-vac [data-cl],.rchip,#bd-washer';
// The lounge speaker playing, and a small Music Assistant library.
const PLAYING = s('playing', { friendly_name: 'Lounge speaker', supported_features: 8320959, media_title: 'Play That Funky Music', media_artist: 'Wild Cherry', media_duration: 300, media_position: 61, media_position_updated_at: ago(0, NOW), volume_level: 0.4, is_volume_muted: false, repeat: 'off' });
const item = (kind: string, id: number, title: string, open = true) => ({ title, media_class: kind, media_content_type: 'music', media_content_id: `library://${kind}/${id}`, can_play: true, can_expand: open });
const LIBRARY = {
  'config/entity_registry/get': { config_entry_id: 'demo_music' },
  'music_assistant.get_library playlist': { response: { items: [{ uri: 'library://playlist/2', name: 'Evening' }, { uri: 'library://playlist/1', name: 'Morning' }] } },
  'music_assistant.get_library album': { response: { items: [{ uri: 'library://album/7', name: 'Example Album', artists: [{ name: 'Example Band' }] }] } },
  'media_player/browse_media playlists': { children: [item('playlist', 1, 'Morning'), item('playlist', 2, 'Evening'), item('playlist', 3, 'Party')] },
  'media_player/browse_media albums': { children: [item('album', 7, 'Example Band - Example Album')] },
  'media_player/browse_media artists': { children: [item('artist', 4, 'Example Band')] },
  'media_player/browse_media library://playlist/2': { children: [item('track', 11, 'Example Band - First Song', false), item('track', 12, 'Example Band - Second Song', false)] },
  'media_player.search_media': { response: { 'media_player.demo_lounge_audio': { result: [item('artist', 4, 'Example Band'), item('track', 11, 'Example Band - First Song', false)] } } },
};
// The vacuum's settings and parts, which only Chores shows.
const VACUUM_PARTS = {
  [`select.${V}sweep_mop_type`]: s('Sweep Before Mopping', { options: ['Sweep', 'Mop', 'Sweep Mop', 'Sweep Before Mopping'] }),
  [`sensor.${V}cleaning_area`]: s('1830'),
  [`sensor.${V}cleaning_time`]: s('760', { unit_of_measurement: 'seconds' }),
  [`sensor.${V}filter_life_level`]: s('72', { unit_of_measurement: '%' }),
};
// Long presses on the map: washer (laundry emptied), speaker (the music library).
const MAP_HOLDS: NonNullable<Fixture['actions']> = [
  { sel: '#bd-washer', how: 'hold' },
  { sel: '#spk-lounge-speaker', how: 'hold' },
];

/** All rooms of the Climate tab: two with a history, and with radiators that say how far they are open. */
const allRooms: Omit<Fixture['scenarios'][number], 'name' | 'about'> = {
  home: (settings) => {
    for (const room of ['bedroom', 'living']) settings.rooms[room]!.valve = `sensor.demo_${room}_valve`;
  },
  time: iso(DAY),
  states: { ...dayBusy, 'sensor.demo_bedroom_valve': s('9', { unit_of_measurement: '%' }), 'sensor.demo_living_valve': s('0', { unit_of_measurement: '%' }) },
  hass: hass(DAY, null, { 'history/history_during_period': {
    'sensor.demo_bedroom_air_temperature': warmth(DAY, [19.2, 19, 18.8, 19.6, 20.1, 19.9, 19.5, 19.4]),
    'sensor.demo_living_room_air_temperature': warmth(DAY, [21.4, 21.8, 22.6, 22.9, 22.4, 21.9, 22.1, 22.4]),
    'sensor.demo_bedroom_valve': warmth(DAY, [10, 9, 14, 0, 11, 2, 8, 9]), 'climate.demo_bedroom_thermostat': BEDROOM_DAY,
  } }),
};

/**
 * The hot tub as one that needs a reset by hand after a power cut. `rows`: the watts so many minutes ago, repeated each minute while it draws.
 * `phases`: what its automation says that it is doing since so many hours ago. The last one is now, and the others are in its calendar.
 */
const metered = (name: string, about: string, watts: string, since: number, rows: [number, string][], plug = 'on', phases: [number, string][] = []) => ({
  name, about,
  home: (settings: Settings) => {
    Object.assign(settings.devices!.find(({ kind }) => kind === 'heater')!, { manual_reset: true, heating_watts: 1500, no_load_watts: 3,
      energy_today: 'sensor.demo_hot_tub_today', energy_yesterday: 'sensor.demo_hot_tub_yesterday', voltage: 'sensor.demo_hot_tub_voltage' });
  },
  states: states({
    'switch.demo_hot_tub': s(plug, { friendly_name: 'Hot tub' }, { last_changed: ago(plug === 'on' ? 3000 : 5) }),
    'sensor.demo_hot_tub_power': s(watts, { unit_of_measurement: 'W', device_class: 'power' }, { last_changed: ago(since), last_updated: ago(since) }),
    'sensor.demo_hot_tub_today': s('3.45', { unit_of_measurement: 'kWh' }), 'sensor.demo_hot_tub_yesterday': s('7.8', { unit_of_measurement: 'kWh' }),
    'sensor.demo_hot_tub_voltage': s('229.4', { unit_of_measurement: 'V' }),
    ...Object.fromEntries(phases.slice(-1).flatMap(([hours, word]) => [['input_select.demo_hot_tub_state', s(word)],
      ['input_datetime.demo_hot_tub_since', s('', { has_date: true, has_time: true, timestamp: NOW / 1e3 - 3600 * hours })]])),
  }),
  hass: hass(NOW, null, { 'history/history_during_period': {
    'switch.demo_hot_tub': [{ s: 'on', lu: NOW / 1e3 - 3000 * 60 }, ...(plug === 'on' ? [] : [{ s: plug, lu: NOW / 1e3 - 300 }])],
    'sensor.demo_hot_tub_power': rows.flatMap(([from, watt], i) => {
      const until = rows[i + 1]?.[0] ?? from - 1, repeated = Number(watt) > 0 ? from - until : 1;
      return Array.from({ length: repeated }, (_, n) => ({ s: watt, lu: NOW / 1e3 - (from - n) * 60 }));
    }),
  }, 'calendar.get_events': { response: { 'calendar.demo_hot_tub': { events: phases.slice(0, -1).map(([hours, summary], i) =>
    ({ summary, start: iso(NOW - hours * 36e5), end: iso(NOW - phases[i + 1]![0] * 36e5) })) } } } }),
  prep: [{ click: '[data-heater]' }],
  controls: SHEET,
  actions: [],
});

export default {
  tag: 'floorplan-panel-card',
  controls:
    '[data-act],[data-room],[data-more],[data-wash],[data-cover],[data-mu],[data-dock],[data-action],[data-alert],[data-pl],[data-cl],.head [data-tab],input',
  actions: MAP_HOLDS,
  dom: true,
  time: '2026-12-17T04:15:00Z',
  timezone: 'Atlantic/Reykjavik',
  scenarios: [
    {
      name: 'now',
      about: 'Real states at 04:15: kitchen, living room and hallway lights on, TV on, music idle, vacuum docked, door unlocked. Calm forecast.',
      states: base,
      hass: hass(NOW),
    },
    {
      name: 'day-busy',
      about: 'Low winter sun: music playing, vacuum cleaning the living room (with its track), washer running, hot tub heating, bedroom heating, curtains half shut, someone just walked in.',
      time: iso(DAY),
      states: dayBusy,
      hass: hass(DAY, null, { 'history/history_during_period': { [POS]: TRACK } }),
    },
    {
      name: 'evening',
      about: 'Clear night with the moon up and lamps on inside: front door open, washer done and laundry waiting, vacuum heading home, music paused, Christmas light and guest mode on.',
      time: iso(EVE),
      states: evening,
      hass: hass(EVE),
    },
    {
      name: 'alerts',
      about: 'Smoke, jammed lock, vacuum error, another map, washer error, laundry waiting, a radiator offline, a thermostat offline, a stale sensor, safety mode, speaker offline.',
      states: alerts,
      hass: hass(NOW),
    },
    {
      name: 'offline',
      about: 'Every entity unavailable and no forecast. The lighting total must distinguish missing data from off.',
      states: offline,
      hass: { ...REGISTRY },
    },
    {
      name: 'weather-rain',
      about: 'Raining now, dry from 16:00.',
      time: iso(DAY),
      states: states({ 'weather.demo_forecast_home': turn('rainy'), 'sun.sun': attrs({ elevation: 2.6, azimuth: 181.2 }) }),
      hass: hass(DAY, hourly(DAY - 18e5, [['rainy', 1, 1.2, 5], ['rainy', 1, 0.8, 5], ['pouring', 1, 2.1, 6], ['cloudy', 2, 0, 5], ['cloudy', 2, 0, 4]])),
      controls: '[data-more]',
      actions: [],
    },
    {
      name: 'weather-snow-ahead',
      about: 'Before dawn, dry now, snow from 10:00.',
      time: '2026-12-17T08:05:00Z',
      states: states({ 'sun.sun': attrs({ elevation: -14.2 }) }),
      hass: hass(Date.parse('2026-12-17T08:00:00Z'), hourly(Date.parse('2026-12-17T08:00:00Z'), [['cloudy', -1, 0, 4], ['cloudy', -1, 0, 4], ['snowy', -2, 0.6, 5], ['snowy', -2, 1.1, 6]])),
      controls: '[data-more]',
      actions: [],
    },
    {
      name: 'weather-snowing-wind',
      about: 'Snowing on the balcony; forecast dry but strong wind this evening.',
      time: '2026-12-17T14:50:00Z',
      states: states({ 'weather.demo_forecast_home': turn('snowy', { wind_speed: 9 }) }),
      hass: hass(Date.parse('2026-12-17T14:00:00Z'), hourly(Date.parse('2026-12-17T14:00:00Z'), [['snowy', 0, 0.4, 9], ['cloudy', 0, 0, 12], ['cloudy', 0, 0, 17.4], ['windy', -1, 0, 16]])),
      controls: '[data-more]',
      actions: [],
    },
    {
      name: 'weather-storm',
      about: 'Night, a snowstorm from the east: everything that falls is driven sideways.',
      time: '2026-12-17T21:10:00Z',
      states: states({ 'weather.demo_forecast_home': turn('snowy', { wind_speed: 24, wind_bearing: 95, temperature: -3 }), 'sun.sun': attrs({ elevation: -38 }) }),
      hass: hass(Date.parse('2026-12-17T21:00:00Z'), hourly(Date.parse('2026-12-17T21:00:00Z'), [['snowy', -3, 1.4, 24], ['snowy', -3, 1.2, 22], ['snowy', -2, 0.6, 18]])),
      controls: '[data-more]',
      actions: [],
    },
    {
      name: 'weather-warnings',
      about: 'The weather service warns of a storm that is on its way, and of snow that lasts until the day after tomorrow.',
      time: iso(DAY),
      states: states({ 'sun.sun': attrs({ elevation: 2.6, azimuth: 181.2 }), 'sensor.demo_weather_warnings': s('2', { alerts: [
        { event: 'Weather warning: Snow', headline: 'Snow and drifting snow', severity: 'Moderate', color: 'yellow', onset: iso(DAY - 36e5), expires: iso(DAY + 44 * 36e5),
          description: 'Snow at times, with drifts on high ground. Roads may close at short notice.' },
        { event: 'Weather warning: Wind', headline: 'Severe gale or storm', severity: 'Severe', color: 'orange', onset: iso(DAY + 5 * 36e5), expires: iso(DAY + 11 * 36e5),
          description: 'Wind of 20 to 28 m/s, strongest near mountains, with gusts above 40 m/s. Secure what is loose outside, and wait with journeys.' },
      ] }) }),
      hass: hass(DAY),
      controls: '[data-alert]',
      actions: [],
    },
    {
      name: 'weather-by-the-hour',
      about: 'A weather entity with a forecast by the hour and none by the day: its days are worked out from the hours, and the last, of a few hours, is left out.',
      time: iso(DAY),
      states: states({ 'sun.sun': attrs({ elevation: 2.6, azimuth: 181.2 }) }),
      hass: { ...hass(DAY), subscribe: { 'weather/subscribe_forecast hourly': forecast(hourly(Date.parse('2026-12-17T14:00:00Z'),
        Array.from({ length: 63 }, (_, i): Hour => [i > 14 && i < 24 ? 'snowy' : i < 40 ? 'cloudy' : 'sunny', Math.round(3 - i / 8), i > 14 && i < 24 ? 0.6 : 0, i === 20 ? 17 : 4]))) } },
      controls: '[data-more]',
      actions: [],
    },
    {
      name: 'weather-snow-lies',
      about: 'A clear, cold day after a day of snow, which lies on the balcony.',
      time: iso(DAY),
      states: states({ 'weather.demo_forecast_home': turn('sunny', { temperature: -4, wind_speed: 2 }), 'sun.sun': attrs({ elevation: 2.6, azimuth: 181.2 }) }),
      hass: hass(DAY, null, { 'history/history_during_period': { 'weather.demo_forecast_home': [30, 24, 18, 12, 6].map((hours) => ({ s: hours > 12 ? 'snowy' : 'cloudy', a: { temperature: -3 }, lu: DAY / 1e3 - hours * 3600 })) } }),
      controls: '[data-more]',
      actions: [],
    },
    {
      name: 'wooden-floor',
      about: 'Midday in summer, on a floor of dark boards that run down the plan, with tiles in the bathroom, a plain laundry and a window with a post.',
      time: '2026-06-21T13:30:00Z',
      home: (settings) => {
        const floor = settings.plan!.floors[0]!;
        floor.flooring = { boards: 'down', colour: '#443328' };
        floor.rooms.bathroom!.tiles = '#d6d8d9';
        floor.rooms.laundry!.plain = true;
        const window = floor.openings!.find(({ type }) => type === 'window')!;
        window.posts = [[(window.from[0] + window.to[0]) / 2, (window.from[1] + window.to[1]) / 2]];
      },
      states: states({ 'weather.demo_forecast_home': turn('sunny', { temperature: 15, wind_speed: 2 }), 'sun.sun': attrs({ elevation: 49, azimuth: 180 }) }),
      hass: hass(Date.parse('2026-06-21T13:00:00Z')),
      controls: '[data-more]',
      actions: [],
    },
    {
      name: 'sunset',
      about: 'Calm afternoon 40 minutes before sunset, nothing going on.',
      time: '2026-12-17T14:53:40Z',
      states: states({ 'sun.sun': attrs({ elevation: 0.9, azimuth: 214 }), 'switch.demo_hot_tub': s('off') }),
      hass: hass(Date.parse('2026-12-17T14:00:00Z')),
      controls: '[data-more]',
      actions: [],
    },
    {
      name: 'morning',
      about: 'Good morning line: dry forecast, a few lights.',
      time: '2026-12-17T09:30:00Z',
      states: states({ 'sun.sun': attrs({ elevation: -8.4, next_rising: '2026-12-17T11:13:15+00:00' }) }),
      hass: hass(Date.parse('2026-12-17T09:00:00Z')),
      controls: '[data-more]',
      actions: [],
    },
    {
      name: 'room-living',
      about: 'Living room sheet open: its light with the scenes and the way to its six lamps, the thermostat, and last the vacuum.',
      states: base,
      hass: hass(NOW),
      prep: [{ click: '[data-room="1"]' }],
      controls: SHEET,
      actions: [
        { sel: '#sheet [data-light=bar]', how: 'slide' },
        { sel: '#sheet [data-act="temp"]', how: 'click', wait: 1000 },
      ],
    },
    {
      name: 'room-bedroom',
      about: 'Bedroom sheet in the afternoon: heating, bed lights on, curtains, the vacuum cleaning elsewhere.',
      time: iso(DAY),
      states: dayBusy,
      hass: hass(DAY, null, { 'history/history_during_period': { [POS]: TRACK } }),
      prep: [{ click: '[data-room="6"]' }],
      controls: SHEET,
      actions: [{ sel: '#sheet [data-light=bar]', how: 'slide' }],
    },
    {
      name: 'room-living-cleaning',
      about: 'Living room sheet while the vacuum cleans it: Return button.',
      time: iso(DAY),
      states: dayBusy,
      hass: hass(DAY, null, { 'history/history_during_period': { [POS]: TRACK } }),
      prep: [{ click: '#rc1' }],
      controls: SHEET,
      actions: [],
    },
    {
      name: 'room-entry',
      about: 'Entry sheet in the evening: door open, light on, motion.',
      time: iso(EVE),
      states: evening,
      hass: hass(EVE),
      prep: [{ click: '[data-room="3"]' }],
      controls: SHEET,
      actions: [],
    },
    {
      name: 'room-balcony',
      about: 'Balcony sheet: hot tub, string lights, Christmas light.',
      states: base,
      hass: hass(NOW),
      prep: [{ click: '#rc8' }],
      controls: SHEET,
      actions: [],
    },
    metered('heater-heating', 'A heater that needs a reset by hand, heating for half an hour. Nothing here switches it.', '2140', 0,
      [[300, '40'], [240, '2100'], [200, '40'], [90, 'unavailable'], [70, '40'], [30, '2140'], [0, '2140']]),
    metered('heater-check', 'The same one without any draw for 35 minutes: a flat 0 that Home Assistant told once.', '0', 35,
      [[300, '40'], [240, '2100'], [200, '40'], [35, '0']]),
    metered('heater-keeping', 'The same one between two bursts of heat, kept warm for use since six hours ago.', '40', 0,
      [[300, '40'], [290, '2100'], [240, '40'], [225, '2100'], [170, '40'], [150, '2100'], [100, '40'], [80, '2100'], [20, '40'], [0, '40']], 'on', [[40, 'Heating up'], [6, 'Ready']]),
    metered('heater-in-use', 'The same one in use for 40 minutes, with two completed phases in its editable calendar.', '2140', 0,
      [[300, '40'], [40, '2140'], [0, '2140']], 'on', [[40, 'Heating up'], [6, 'Ready'], [2 / 3, 'In use']]),
    metered('heater-off', 'The same one with its plug off.', '0', 5, [[300, '40'], [5, '0']], 'off'),
    {
      name: 'room-office-offline',
      about: 'Office sheet with the thermostat and lights offline.',
      states: offline,
      hass: { ...REGISTRY },
      prep: [{ click: '[data-room="5"]' }],
      controls: SHEET,
      actions: [],
    },
    {
      name: 'laundry',
      about: 'The washer on the map opens Chores, with the washer and its controls. It is done, and the laundry waits.',
      time: iso(EVE),
      states: evening,
      hass: hass(EVE),
      prep: [{ click: '#bd-washer' }, { wait: 100 }],
      controls: '[data-wash]',
      actions: [],
    },
    {
      name: 'shower',
      about: 'Someone in the shower: bathroom humidity 78% against about 37% in the other rooms, so steam over the shower.',
      time: iso(EVE),
      states: { ...evening, 'sensor.demo_bathroom_air_humidity': s('78.4', { unit_of_measurement: '%' }) },
      hass: hass(EVE),
      controls: '#fl-4',
      actions: [],
    },
    {
      name: 'shower-starting',
      about: 'A shower just started: bathroom humidity only 46%, but up from 39% four minutes ago (HA history), so steam already.',
      time: iso(EVE),
      states: { ...evening, 'sensor.demo_bathroom_air_humidity': s('46.2', { unit_of_measurement: '%' }) },
      hass: hass(EVE, null, {
        'history/history_during_period': {
          'sensor.demo_bathroom_air_humidity': [
            { s: '39.1', lu: (EVE - 4 * 60e3) / 1e3 },
            { s: '42.5', lu: (EVE - 2 * 60e3) / 1e3 },
          ],
        },
      }),
      controls: '#fl-4',
      actions: [],
    },
    {
      name: 'chores',
      about: 'Chores with the vacuum on the dock: the kitchen, then the bathroom picked for cleaning.',
      states: { ...base, ...VACUUM_PARTS },
      hass: hass(NOW),
      prep: [{ click: '.head [data-tab="chores"]' }, { click: '#rc0' }, { click: '#rc4' }],
      controls: CHORES,
      actions: [],
    },
    {
      name: 'chores-all',
      about: 'Chores with nothing picked yet, the mop is being washed, the filter worn and the laundry waiting.',
      states: { ...base, ...VACUUM_PARTS, 'sensor.demo_robot_filter_life_level': s('12', { unit_of_measurement: '%' }), [`sensor.${V}status`]: s('stationworking'), 'input_boolean.demo_laundry_waiting': s('on') },
      hass: hass(NOW),
      prep: [{ click: '.head [data-tab="chores"]' }],
      controls: CHORES,
      actions: [],
    },
    {
      name: 'chores-cleaning',
      about: 'Chores while the vacuum cleans the living room and the washer runs.',
      time: iso(DAY),
      states: { ...dayBusy, ...VACUUM_PARTS },
      hass: hass(DAY, null, { 'history/history_during_period': { [POS]: TRACK } }),
      prep: [{ click: '.head [data-tab="chores"]' }],
      controls: CHORES,
      actions: [],
    },
    {
      name: 'chores-paused',
      about: 'Chores with the clean paused.',
      time: iso(DAY),
      states: { ...dayBusy, ...VACUUM_PARTS, [`vacuum.${V}robot_cleaner`]: s('paused'), [`sensor.${V}status`]: s('paused') },
      hass: hass(DAY),
      prep: [{ click: '.head [data-tab="chores"]' }],
      controls: CHORES,
      actions: [],
    },
    {
      name: 'security',
      about: 'The Security tab of a home that lists it: its lock, its door and its detector are there without a setting of their own.',
      states: base,
      home: (settings) => { settings.home!.tabs = ['home', 'chores', 'security']; },
      hass: hass(NOW),
      prep: [{ click: '.head [data-tab="security"]' }],
      controls: '.head [data-tab],#device-tab button',
      actions: [],
    },
    {
      name: 'energy-empty',
      about: 'An Energy tab with nothing on it yet: it says what belongs there, and an administrator gets the words for an LLM.',
      states: base,
      home: (settings) => { settings.home!.tabs = ['home', 'energy']; },
      hass: { ...hass(NOW), user: { is_admin: true } },
      prep: [{ click: '.head [data-tab="energy"]' }],
      controls: '#device-tab button',
      actions: [],
    },
    {
      name: 'lights',
      about: 'The Lights tab: only light on the plan, with how bright each room is, and the living room beside it. The light strip on the desk is on.',
      states: states({ 'light.demo_hue_lightstrip_plus_1': light('Desk lightstrip', 'on', 180, [80, 120, 255]) }),
      hass: hass(NOW),
      prep: [{ click: '.head [data-tab="lights"]' }],
      controls: '[data-fx],.rchip,#lights-all button,#lights-room button',
      actions: [{ sel: '#fx1-0', how: 'hold' }, { sel: '#lights-room [data-light=bar]', how: 'slide' }],
    },
    {
      name: 'lights-rooms',
      about: 'Every room’s lights over the plan, the kitchen picked.',
      states: base,
      hass: hass(NOW),
      prep: [{ click: '.head [data-tab="lights"]' }, { click: '[data-overlay=lights]' }, { wait: 700 }, { click: '#overlay [data-i="0"].lvb' }],
      controls: '#overlay button,#lights-all button',
      actions: [{ sel: '#overlay [data-i="0"].lvb', how: 'slide' }],
    },
    {
      name: 'phone-lights',
      about: 'Phone (portrait) with Lights: the plan has the light, and no buttons for the lamps.',
      viewport: 'phone',
      states: base,
      hass: hass(NOW),
      prep: [{ click: '.low [data-tab="lights"]' }],
      controls: '.low [data-tab]',
      actions: [],
    },
    {
      name: 'climate',
      about: 'The Climate tab in the afternoon: the bedroom picked, which is heating, with its day and its target through it.',
      time: iso(DAY),
      states: dayBusy,
      hass: hass(DAY, null, { 'history/history_during_period': {
        'sensor.demo_bedroom_air_temperature': warmth(DAY, [19.2, 19, 18.8, 19.6, 20.1, 19.9, 19.5, 19.4]), 'climate.demo_bedroom_thermostat': BEDROOM_DAY,
      } }),
      prep: [{ click: '.head [data-tab="climate"]' }, { click: '#rc6' }],
      controls: '#rail [data-climate]',
      actions: [],
    },
    {
      name: 'climate-week',
      about: 'The bedroom’s last seven days: the averages of each hour, and a target that was lower at the weekend.',
      time: iso(DAY),
      states: dayBusy,
      hass: hass(DAY, null, {
        'history/history_during_period': {
          'sensor.demo_bedroom_air_temperature': warmth(DAY, [19.2, 19, 18.8, 19.6, 20.1, 19.9, 19.5, 19.4]),
          'climate.demo_bedroom_thermostat': thermostatDay(DAY, [[200, 21, 'idle'], [120, 18, 'idle'], [70, 21, 'heating'], [40, 21, 'idle'], [7, 21, 'heating']]),
        },
        'recorder/statistics_during_period': { 'sensor.demo_bedroom_air_temperature': averagesBefore(DAY, 7, [20.8, 21.2, 20.4, 18.6, 18.2, 20.6, 21.1, 19.8, 19.4]) },
      }),
      prep: [{ click: '.head [data-tab="climate"]' }, { click: '#rc6' }, { click: '#climate-room [data-v="week"]' }],
      controls: '#climate-room [data-climate=period]',
      actions: [],
    },
    {
      ...allRooms,
      name: 'climate-rooms',
      about: 'Every room’s day over the plan, with the one in the side panel marked.',
      prep: [{ click: '.head [data-tab="climate"]' }, { click: '[data-overlay=climate]' }, { wait: 700 }],
      controls: '#overlay [data-climate],#climate-all button',
      actions: [],
    },
    {
      ...allRooms,
      name: 'climate-room-large',
      about: 'The bedroom picked there: its chart is large, and the others are small below it.',
      prep: [{ click: '.head [data-tab="climate"]' }, { click: '[data-overlay=climate]' }, { wait: 700 }, { click: '#overlay [data-v=bedroom]' }],
      controls: '#overlay :is(.btn:not(.x),.few)',
      actions: [],
    },
    {
      name: 'films',
      about: 'A home with the menu for films, before one starts: the TV opens it.',
      home: withFilms,
      states: { ...base, ...films() },
      hass: hass(NOW),
      controls: '[data-media]',
      actions: [],
    },
    {
      name: 'two-tvs',
      about: 'Two TVs on one floor, each with a screen of its own: a film waits on the large one, and the small one in a corner is off.',
      home: (settings) => {
        withFilms(settings);
        const tv = settings.devices!.find(({ id }) => id === 'tv')!;
        Object.assign(tv, { turn: 90, width: 150 });
        settings.devices!.push({ id: 'bed-tv', kind: 'tv', name: 'Bedroom TV', room: 'bedroom', at: [940, 300], turn: 315, entity: 'media_player.demo_bed_tv' });
      },
      states: { ...base, ...films('Film'), ...episode('paused'), 'media_player.demo_bed_tv': s('off') },
      hass: hass(NOW),
      controls: '.cinema',
      actions: [],
    },
    {
      name: 'music-rest',
      about: 'Home with nothing playing: the last song, three recent covers, and shortcuts to all music and Movie night.',
      home: withFilms,
      states: { ...base, ...films() },
      hass: hass(NOW, null, LIBRARY),
      prep: [{ wait: 50 }],
      controls: '#rc-mu button',
      actions: [],
    },
    {
      name: 'library',
      about: 'The music library over the plan while music plays, and the record player with its speakers beside it.',
      home: withFilms,
      states: { ...base, 'media_player.demo_lounge_audio': PLAYING },
      hass: hass(NOW, null, LIBRARY),
      prep: [{ click: '#rc-mu .pl-art' }, { wait: 800 }],
      controls: '#media-deck [data-pl],#media-deck [data-mu],#overlay [data-overlay]',
      actions: [],
    },
    {
      name: 'film',
      about: 'A film on the TV: on Home its controls take the place of the music, with the lights for it below.',
      home: withFilms,
      states: { ...base, ...films(), [TV]: s('playing', { source: 'Plex' }), [PLEX]: s('playing', { media_title: 'Example episode', media_series_title: 'Test show', media_season: 1, media_episode: 2, media_duration: 1200, media_position: 300, media_position_updated_at: iso(NOW), supported_features: 152127 }) },
      hass: hass(NOW),
      controls: '#rc-mu button',
      actions: [],
    },
    {
      name: 'movie-night',
      about: 'Movie night in the side panel, opened from the TV on the plan.',
      home: withFilms,
      states: { ...base, ...films() },
      hass: hass(NOW),
      prep: [{ click: '.cinema' }],
      controls: '#media-film button,.cinema',
      actions: [],
    },
    {
      name: 'photos',
      about: 'A tablet on which somebody has switched the photos on, and that nobody has touched for a while.',
      viewport: 'tablet',
      home: withPhotos,
      states: { ...base, 'input_boolean.demo_guest_mode': s('off') },
      hass: { ...hass(NOW, null, album(1)), entities: REGISTRY.entities },
      prep: [{ click: '#alc' }, { click: '[data-status=photos]' }, { click: '[data-status=close]' }, { wait: 600 }],
      actions: [],
    },
    {
      name: 'movie-night-shelf',
      about: 'Movie night with something to watch: what was begun, and six new posters below the lights.',
      home: withFilms,
      states: { ...base, ...films(), [CAST]: s('off') },
      hass: { ...hass(NOW, null, SHELF.ws), entities: { ...REGISTRY.entities, ...SHELF.entities } },
      prep: [{ click: '.cinema' }, { until: '.posters:not(.begun)>.poster:nth-child(6) img' }],
      controls: '#media-film button,.cinema',
      actions: [],
    },
    {
      name: 'phone-climate',
      about: 'Phone (portrait) with the Climate tab: the rooms in their colours, the living room and its day below.',
      viewport: 'phone',
      states: base,
      hass: hass(NOW, null, WARMTH),
      prep: [{ click: '.low [data-tab="climate"]' }],
      controls: '.low [data-tab]',
      actions: [],
    },
    {
      name: 'chores-dock',
      about: 'The dock popup from Chores.',
      states: { ...base, ...VACUUM_PARTS },
      hass: hass(NOW),
      prep: [{ click: '.head [data-tab="chores"]' }, { click: '[data-cl="dock"]' }],
      controls: '#wpop [data-act]',
      actions: [],
    },
    {
      name: 'phone-chores',
      about: 'Phone (portrait) with Chores open and the office picked.',
      viewport: 'phone',
      states: { ...base, ...VACUUM_PARTS },
      hass: hass(NOW),
      prep: [{ click: '.low [data-tab="chores"]' }, { click: '#rc5' }],
      controls: '.low [data-tab]',
      actions: [],
    },
    {
      name: 'phone',
      about: 'Phone (portrait): the map turned, side panel below it.',
      viewport: 'phone',
      time: iso(DAY),
      states: dayBusy,
      hass: hass(DAY, null, { 'history/history_during_period': { [POS]: TRACK } }),
    },
    {
      name: 'phone-heart',
      about: 'Behind the heart on a phone, warnings come before the health groups and the admin shortcut stays below.',
      viewport: 'phone', time: iso(DAY), states: states({ 'binary_sensor.demo_door_sensor_contact': s('on'),
        'sensor.demo_remote_battery': s('5', { device_class: 'battery', friendly_name: 'Remote battery' }) }),
      hass: { ...hass(DAY), user: { is_admin: true } },
      prep: [{ click: '#alc' }],
      controls: '[data-status]', actions: [],
    },
    {
      name: 'phone-settings',
      about: 'The settings of the home over the map, on a phone.',
      viewport: 'phone', time: iso(DAY), states: dayBusy, hass: { ...hass(DAY), user: { is_admin: true } },
      prep: [{ click: '#alc' }, { click: '.to-settings' }],
      controls: '[data-status]', actions: [],
    },
    {
      name: 'phone-room',
      about: 'Phone with the bedroom sheet open.',
      viewport: 'phone',
      time: iso(DAY),
      states: dayBusy,
      hass: hass(DAY, null, { 'history/history_during_period': { [POS]: TRACK } }),
      prep: [{ click: '#rc6' }],
      controls: SHEET,
      actions: [],
    },
    {
      name: 'crowded',
      about: 'A house with sixteen rooms, long names in one word, two floors, many lamps that are on and many devices.',
      states: { ...base, ...crowdedStates, 'media_player.demo_lounge_audio': PLAYING },
      home: crowded,
      hass: hass(NOW),
      controls: '[data-floor]',
      actions: [],
    },
    {
      name: 'townhouse',
      about: 'Abstract weather over two floors, °F and 12 hours, doors with sensors, a dishwasher under way, no music library.',
      base: 'townhouse', states: townhouseStates(), hass: townhouse, time: '2026-12-20T15:20:00Z',
      controls: '[data-more],[data-wash],[data-dock],[data-action],[data-floor],[data-act=spk]',
      actions: [],
    },
    {
      name: 'townhouse-kitchen',
      about: 'The kitchen’s sheet, with a device that is of no kind: a cat feeder with a module of the home.',
      base: 'townhouse', states: townhouseStates(), hass: townhouse, time: '2026-12-20T15:20:00Z',
      prep: [{ click: '#fl-1' }],
      controls: SHEET, actions: [],
    },
    {
      name: 'townhouse-upstairs',
      about: 'Its other floor, with a slanted wall, and the bedroom’s sheet.',
      base: 'townhouse', states: townhouseStates(), hass: townhouse, time: '2026-12-20T15:20:00Z',
      prep: [{ click: '[data-floor=upper]' }, { click: '#fl-3' }],
      controls: SHEET, actions: [],
    },
    {
      name: 'townhouse-chores',
      about: 'Chores with two robots: the one downstairs cleans the areas of Home Assistant, with the general module.',
      base: 'townhouse', states: townhouseStates(), hass: townhouse, time: '2026-12-20T15:20:00Z',
      prep: [{ click: '.head [data-tab="chores"]' }, { click: '#fl-1' }],
      controls: '#chore-vac [data-cl]', actions: [],
    },
    {
      name: 'townhouse-security',
      about: 'Security: an alarm system that waits for its code and a smoke detector that is offline come first, a window is open and a camera sees a person.',
      base: 'townhouse', hass: townhouse, time: '2026-12-20T15:20:00Z',
      states: { ...townhouseStates(), 'binary_sensor.driveway_person': s('on'), 'alarm_control_panel.house': s('pending'), 'binary_sensor.living_room_window': s('on', { device_class: 'window' }) },
      prep: [{ click: '.head [data-tab="security"]' }],
      controls: '#device-tab button', actions: [],
    },
    {
      name: 'townhouse-energy',
      about: 'Energy, filled by a module of the home: what the house takes from the grid and what for. The boiler is there with its power.',
      base: 'townhouse', hass: townhouse, time: '2026-12-20T15:20:00Z',
      states: {
        ...townhouseStates(), 'switch.boiler': s('on', {}, { last_changed: '2026-12-20T09:00:00Z' }),
        'sensor.boiler_power': s('2100', { unit_of_measurement: 'W' }, { last_updated: '2026-12-20T15:19:00Z' }), 'sensor.boiler_today': s('3.4', { unit_of_measurement: 'kWh' }),
      },
      prep: [{ click: '.head [data-tab="energy"]' }],
      controls: '#device-tab button', actions: [],
    },
    {
      name: 'townhouse-devices',
      about: 'All devices over the map, by room: the rooms with a warning first, and what is in no room at the end.',
      base: 'townhouse', hass: townhouse, time: '2026-12-20T15:20:00Z',
      states: { ...townhouseStates(), 'binary_sensor.living_room_window': s('on', { device_class: 'window' }), 'alarm_control_panel.house': s('pending') },
      prep: [{ click: '#alc' }, { click: '[data-status=devices]' }],
      controls: '#overlay button', actions: [],
    },
  ],
} satisfies Fixture;
