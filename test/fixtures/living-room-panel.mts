import type { Fixture } from '../fixture-types.mts';
import type { StateChanges } from '../states.mts';
// Fake HA states for living-room-panel-card (dashboard living-room: view home with page: home, view music
// with page: music; Lights and Movie night open from home). Starts from the demo states in test/states.mts; each scenario changes what it needs.

import { house, s, V, W, withChanges } from '../states.mts';

const base = withChanges(house(), {
  'scene.demo_living_room_chill_2': s('2026-12-16T20:11:04+00:00', { friendly_name: 'Living room Chill' }),
  'scene.demo_living_room_energize': s('2026-12-15T07:30:12+00:00', { friendly_name: 'Living room Energize' }),
});
const at = (changes: StateChanges) => withChanges(base, changes);

const NOW = Date.parse('2026-12-17T00:45:00Z');
const HUMIDITY = 'sensor.demo_living_room_air_humidity';
/** Humidity over the last 24 h as HA's minimal history response gives it: a reading every 2 hours. */
const HISTORY = {
  [HUMIDITY]: [41.2, 40.6, 39.9, 39.1, 38.4, 38.0, 38.6, 39.4, 40.2, 40.9, 39.7, 38.9].map((v, i) => ({
    s: String(v),
    lu: (NOW - 864e5 + i * 2 * 36e5 + 6e4) / 1e3,
  })),
};
const HASS = { ws: { 'history/history_during_period': HISTORY } };

const PLAYER = 'media_player.demo_lounge_audio';
const playing = (state: string, extra: Record<string, unknown> = {}) => ({
  [PLAYER]: s(state, {
    ...base[PLAYER]!.attributes,
    media_duration: 212,
    media_position: 61,
    media_position_updated_at: '2026-12-17T00:44:30+00:00',
    ...extra,
  }),
});
const washer = (op: string, remaining?: number) => ({
  [`sensor.${W}operation_state`]: s(op, { friendly_name: 'Siemens Washer Operation State' }),
  ...(remaining != null ? { [`sensor.${W}remaining_program_time`]: s(String(remaining), { unit_of_measurement: 'h', device_class: 'duration' }) } : {}),
});
const sky = (elevation: number) => ({ 'sun.sun': s(elevation > 0 ? 'above_horizon' : 'below_horizon', { elevation }) });

/** The room's group also covers the hallway lamp, itself a group. Some lamps are lit, each its own way. */
const LIGHT = 'light.demo_living_room';
const HALL = ['light.demo_hall_bulb_1', 'light.demo_hall_bulb_2'];
const white = (kelvin: number, brightness: number) => s('on', {
  supported_color_modes: ['color_temp', 'xy'], color_mode: 'color_temp', color_temp_kelvin: kelvin, brightness,
  min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6500,
});
const lamps = {
  [LIGHT]: s('on', { ...base[LIGHT]!.attributes, entity_id: [...base[LIGHT]!.attributes.entity_id as string[], 'light.demo_hallway'] }),
  'light.demo_hallway': s('on', { friendly_name: 'Hallway', entity_id: HALL, supported_color_modes: ['color_temp'], color_temp_kelvin: 2700, brightness: 128 }),
  ...Object.fromEntries(HALL.map((id) => [id, white(2700, 128)])),
  ...Object.fromEntries([5, 6, 7, 8].map((n) => [`light.demo_extended_color_light_${n}`, white(3000, 204)])),
  'light.demo_hue_color_lamp_3': s('on', { supported_color_modes: ['xy'], rgb_color: [120, 80, 255], brightness: 90 }),
  'light.demo_tv_backlight': s('off', { supported_color_modes: ['xy'] }),
  'light.demo_lava_lamp': s('on', { supported_color_modes: ['onoff'] }),
  ...Object.fromEntries([1, 2, 3].map((n) => [`light.demo_hue_filament_bulb_${n}`, s('unavailable')])),
};
const scenes = Object.fromEntries(['Bright', 'Concentrate', 'Nightlight', 'Orange fields', 'Read', 'Relax', 'soho'].map((name) =>
  [`scene.demo_living_room_${name.toLowerCase().replace(' ', '_')}`, s('unknown', { friendly_name: `Living room ${name}` })]));

/** The Movie night menu, as it is configured on the Home Map. */
const MOVIE = {
  script: 'script.demo_movie', snapshot: 'scene.demo_movie_before', settings: 'input_text.demo_movie_levels', mode: 'input_text.demo_movie_mode',
  lights: { tv: ['light.demo_tv_backlight'], floor: ['light.demo_hue_color_lamp_3'], globe: ['light.demo_extended_color_light_5'], lava: ['light.demo_lava_lamp'], hallway: ['light.demo_hallway'] },
};
const movie = {
  ...lamps,
  'script.demo_movie': s('off'), 'scene.demo_movie_before': s('unknown'), 'input_text.demo_movie_mode': s('Film · Plex'),
  'input_text.demo_movie_levels': s(JSON.stringify({
    film: { tv: 40, floor: 0, globe: 0, lava: 100, hallway: 5, kitchen: 0 },
    intermission: { tv: 60, floor: 30, globe: 20, lava: 100, hallway: 40, kitchen: 0 },
  })),
};
const plex = {
  'media_player.demo_plex': s('playing', {
    media_title: 'Pilot', media_series_title: 'Example Show', media_season: 1, media_episode: 1, supported_features: 20483, // pause, seek, stop, play
    media_duration: 3120, media_position: 840, media_position_updated_at: '2026-12-17T00:44:30+00:00', entity_picture: '/api/media_player_proxy/demo?token=test',
  }),
  'media_player.demo_tv': s('playing', { source: 'Plex' }),
};

const HOME = { page: 'home' };
const MUSIC = { page: 'music' };

export default {
  tag: 'living-room-panel-card',
  files: ['living-room-panel', 'fancy-cards'], // the Movie night menu is in fancy-cards.js
  controls: '[data-act],.hit,[data-pl],input',
  actions: [{ sel: '#lsl', how: 'slide' }], // drag the brightness bar from a third to two thirds
  dom: true,
  time: '2026-12-17T00:45:00Z',
  timezone: 'Atlantic/Reykjavik',
  scenarios: [
    {
      name: 'home-now',
      about: 'Just after midnight: heating, lights on, washer off, nothing on the speaker, so humidity shows. No Movie night, so no button for it.',
      viewport: 'panel',
      config: HOME,
      states: at({ [PLAYER]: s('idle', { friendly_name: 'Lounge speaker', volume_level: 0.4 }) }),
      hass: HASS,
    },
    {
      name: 'home-busy',
      about: 'Golden hour, on the wall panel: washer running (45 min left), vacuum cleaning, music playing, smoke detector offline, goodnight running, lamps each in their own state.',
      viewport: 'panel',
      config: { ...HOME, movie: MOVIE },
      states: at({
        ...sky(4),
        ...movie,
        'binary_sensor.demo_smoke_detector_smoke': s('unavailable'),
        ...washer('Run', 0.75),
        [`vacuum.${V}robot_cleaner`]: s('cleaning', { friendly_name: 'Xiaomi Robot Vacuum 5 Pro Robot Cleaner' }),
        [`sensor.${V}status`]: s('sweeping'),
        ...playing('playing'),
        'script.demo_goodnight': s('on', { friendly_name: 'Goodnight' }),
      }),
      hass: HASS,
    },
    {
      name: 'home-day',
      about: 'Day: laundry waiting, lights off, thermostat off, vacuum washing its mop.',
      config: HOME,
      states: at({
        ...sky(20),
        ...washer('Finished'),
        'input_boolean.demo_laundry_waiting': s('on', { friendly_name: 'Laundry waiting' }),
        'light.demo_living_room': s('off', { friendly_name: 'Living room', supported_color_modes: ['brightness'], entity_id: base['light.demo_living_room']!.attributes.entity_id }),
        'climate.demo_living_room_thermostat': s('off', { ...base['climate.demo_living_room_thermostat']!.attributes, hvac_action: 'off' }),
        [`sensor.${V}status`]: s('washing'),
      }),
      hass: HASS,
    },
    {
      name: 'home-washer',
      about: 'Washer finished, music paused, light dimmed and coloured, dusk.',
      config: HOME,
      states: at({
        ...sky(-3),
        ...washer('Finished'),
        ...playing('paused'),
        'light.demo_living_room': s('on', { ...base['light.demo_living_room']!.attributes, brightness: 40, rgb_color: [120, 80, 255] }),
      }),
      hass: HASS,
    },
    {
      name: 'home-washer-states',
      about: 'Washer paused.',
      config: HOME,
      states: at(washer('Pause', 0.4)),
      hass: HASS,
    },
    {
      name: 'home-washer-error',
      about: 'Washer error.',
      config: HOME,
      states: at(washer('Error')),
      hass: HASS,
    },
    {
      name: 'home-washer-action',
      about: 'Washer needs attention.',
      config: HOME,
      states: at(washer('ActionRequired')),
      hass: HASS,
    },
    {
      name: 'home-washer-delayed',
      about: 'Wash scheduled (delayed start, 2 h 10 min).',
      config: HOME,
      states: at(washer('DelayedStart', 2.1667)),
      hass: HASS,
    },
    {
      name: 'home-washer-ready',
      about: 'Washer on, no program.',
      config: HOME,
      states: at(washer('Ready')),
      hass: HASS,
    },
    {
      name: 'home-offline',
      about: 'Thermostat, light, speaker, weather and sensors unavailable; no history.',
      actions: [], // an unavailable light can't be dimmed
      config: HOME,
      states: at({
        'climate.demo_living_room_thermostat': s('unavailable'),
        'light.demo_living_room': s('unavailable'),
        [PLAYER]: s('unavailable'),
        'weather.demo_forecast_home': s('unavailable'),
        'sensor.demo_balcony_air_temperature': s('unavailable'),
        'sensor.demo_living_room_air_humidity': s('unavailable'),
        'sensor.demo_living_room_air_temperature': s('unavailable'),
        [`sensor.${W}operation_state`]: s('unavailable'),
        [`sensor.${V}status`]: s('unavailable'),
      }),
    },
    {
      name: 'home-smoke',
      about: 'Smoke detected: the red warning covers the panel.',
      config: HOME,
      states: at({ 'binary_sensor.demo_smoke_detector_smoke': s('on', { device_class: 'smoke' }) }),
      hass: HASS,
      controls: '[data-act]',
    },
    {
      name: 'home-phone',
      about: 'Portrait (phone): one column.',
      viewport: 'phone',
      config: HOME,
      states: at(playing('playing')),
      hass: HASS,
    },
    {
      name: 'lights',
      about: 'Lights page, opened from home: lamps lit warm, violet, on/off only, off and offline; the hallway lamp is in the group; nine scenes, so three columns.',
      viewport: 'panel',
      config: HOME,
      prep: [{ click: '.lamps' }],
      actions: [{ sel: '[data-lamp]', how: 'slide' }, { sel: '#warm', how: 'slide' }],
      states: at({ ...lamps, ...scenes }),
      hass: HASS,
    },
    {
      name: 'lights-off',
      about: 'Lights page: everything off, so no warmth to set.',
      viewport: 'panel',
      config: { page: 'lights' },
      actions: [],
      states: at(Object.fromEntries([LIGHT, ...base[LIGHT]!.attributes.entity_id as string[]].map((id) => [id, s('off', base[id]!.attributes)]))),
    },
    {
      name: 'movie',
      about: 'Movie night, opened from home: the shared menu in its wide layout.',
      viewport: 'panel',
      config: { ...HOME, movie: MOVIE },
      prep: [{ click: '[data-path=movie]' }],
      actions: [],
      states: at(movie),
      hass: HASS,
    },
    {
      name: 'music-playing',
      about: 'Music page: playing, with cover art and a position.',
      viewport: 'panel',
      config: MUSIC,
      actions: [], // no brightness bar on the music page
      states: at(playing('playing')),
    },
    {
      name: 'music-stop',
      about: 'Music page: a speaker that can stop, so one more button.',
      viewport: 'panel',
      config: MUSIC,
      actions: [],
      states: at(playing('playing', { supported_features: 20480 })),
    },
    {
      name: 'music-plex',
      about: 'Plex plays on the TV: its controls, and two buttons to switch to the music.',
      viewport: 'panel',
      config: { ...MUSIC, plex: 'media_player.demo_plex', tv: 'media_player.demo_tv' },
      controls: '[data-act],[data-plex]',
      actions: [],
      states: at({ ...playing('paused'), ...plex }),
    },
    {
      name: 'music-idle',
      about: 'Music page: idle (the real state): the "Choose music" button shows.',
      config: MUSIC,
      actions: [], // no brightness bar on the music page
      states: base,
    },
    {
      name: 'music-off',
      about: 'Music page: speaker off and muted, no picture.',
      config: MUSIC,
      actions: [], // no brightness bar on the music page
      states: at({ [PLAYER]: s('off', { volume_level: 0.35, is_volume_muted: true, friendly_name: 'Lounge speaker' }) }),
    },
    {
      name: 'music-phone',
      about: 'Music page in portrait.',
      viewport: 'phone',
      config: MUSIC,
      actions: [], // no brightness bar on the music page
      states: at(playing('paused')),
    },
  ],
} satisfies Fixture;
