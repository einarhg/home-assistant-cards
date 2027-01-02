import { townhouse, townhouseStates } from '../townhouse.mts';
import type { Fixture } from '../fixture-types.mts';
import type { Settings } from '../../config/load.mts';
import type { StateChanges } from '../states.mts';
// Fake HA states for room-panel-card (dashboard living-room: view home with page: home, view music
// with page: music; Lights and Movie night open from home). Starts from the demo states in test/states.mts; each scenario changes what it needs.

import { album, CAST, house, LEVELS, lightGroup, s, SHELF, START_LIGHTS, V, W, withChanges, withFilms, withPhotos, withStartLights } from '../states.mts';

const base = withChanges(house(), {
  'scene.demo_living_room_chill_2': s('2026-12-16T20:11:04+00:00', { friendly_name: 'Living room Chill' }),
  'scene.demo_living_room_energize': s('2026-12-15T07:30:12+00:00', { friendly_name: 'Living room Energize' }),
  // In the room's group, and no lamp on the plan: numbered ones are one lamp.
  ...Object.fromEntries([2, 3, 4].map((n) => [`light.demo_extended_color_light_${n}_2`, s('on', { supported_color_modes: ['brightness'], friendly_name: `Living room spot ${n - 1}` })])),
});
const at = (changes: StateChanges) => withChanges(base, changes);

export const roomlessDetectors = ['smoke', 'carbon-monoxide', 'gas'].map((kind) =>
  ({ kind, id: 'alarm', entity: 'binary_sensor.demo_smoke_detector_smoke' }));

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

const movie = {
  ...lamps,
  'script.demo_movie': s('off'), 'scene.demo_movie_before': s('unknown'), 'input_select.demo_movie_mode': s('Film · Plex'),
  'input_text.demo_movie_levels': s(JSON.stringify(LEVELS)),
};
const plex = {
  'media_player.demo_plex': s('playing', {
    media_title: 'Pilot', media_series_title: 'Example Show', media_season: 1, media_episode: 1, supported_features: 20483, // pause, seek, stop, play
    media_duration: 3120, media_position: 840, media_position_updated_at: '2026-12-17T00:44:30+00:00', entity_picture: '/api/media_player_proxy/demo?token=test',
  }),
  'media_player.demo_main_tv': s('playing', { source: 'Plex' }),
};

const HOME = { page: 'home' };
/** A room with curtains and an alarm, and neither speaker nor TV. */
const BEDROOM = { page: 'home', room: 'bedroom', hide: ['films', 'music'] };
const simple = (settings: Settings) => {
  settings.rooms.bedroom!.alarm = { time: 'input_datetime.demo_wake_up', active: 'input_boolean.demo_wake_up' };
};
const evening = {
  ...movie, ...playing('playing'),
  ...lightGroup(base, 'light.demo_bedroom', 'on', { brightness: 90, rgb_color: [255, 160, 80] }),
  'cover.demo_curtain': s('open', { current_position: 35, device_class: 'curtain' }), 'cover.demo_curtain_2': s('closed', { current_position: 0, device_class: 'curtain' }),
  'input_boolean.demo_wake_up': s('on', { friendly_name: 'Wake-up alarm' }),
};
const MUSIC = { page: 'music' };

export default {
  tag: 'room-panel-card',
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
      config: HOME,
      home: withFilms,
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
        ...lightGroup(base, LIGHT, 'off'),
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
        ...lightGroup(base, LIGHT, 'on', { brightness: 40, rgb_color: [120, 80, 255] }),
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
        ...lightGroup(base, LIGHT, 'unavailable'),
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
      config: HOME,
      home: withFilms,
      prep: [{ click: '[data-path=movie]' }],
      actions: [],
      states: at(movie),
      hass: HASS,
    },
    {
      name: 'movie-shelf',
      about: 'Movie night before the lights are set: what there is to watch has the place of the drawing.',
      viewport: 'panel',
      config: HOME,
      home: withFilms,
      prep: [{ click: '[data-path=movie]' }, { until: '.posters:not(.begun)>.poster:nth-child(6) img' }],
      actions: [],
      states: at({ ...movie, 'scene.demo_movie_before': null, 'input_select.demo_movie_mode': s('Inactive'), [CAST]: s('off') }),
      hass: { ...SHELF, ws: { ...HASS.ws, ...SHELF.ws } },
    },
    {
      name: 'movie-shelf-lights',
      about: 'The same with the switch for the lights of what is started here, beside the posters.',
      viewport: 'panel',
      config: HOME,
      home: withStartLights,
      prep: [{ click: '[data-path=movie]' }, { until: '.posters:not(.begun)>.poster:nth-child(6) img' }],
      actions: [],
      states: at({ ...movie, 'scene.demo_movie_before': null, 'input_select.demo_movie_mode': s('Inactive'), [CAST]: s('off'), [START_LIGHTS]: s('on') }),
      hass: { ...SHELF, ws: { ...HASS.ws, ...SHELF.ws } },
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
      config: MUSIC,
      home: withFilms,
      controls: '[data-act],[data-film]',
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
    {
      name: 'bedroom',
      about: 'A bedroom: two curtains, partly open and closed, and the alarm set. Films and music are hidden, although a song plays and there is Movie night.',
      viewport: 'panel', config: BEDROOM, home: withFilms, states: at(evening), hass: HASS,
    },
    {
      name: 'bedroom-busy',
      about: 'A bedroom that hides nothing, with four buttons below the curtains and a song in the place of the humidity.',
      viewport: 'panel', config: { page: 'home', room: 'bedroom' }, states: at(evening), hass: HASS, actions: [],
      home: (settings) => {
        withFilms(settings);
        settings.actions!.push({ name: 'Open the front gate', icon: 'mdi:gate', run: 'script.demo_gate', rooms: ['bedroom'] });
      },
    },
    {
      name: 'bedroom-low',
      about: 'The same where Home Assistant\'s header takes a part of the screen: the curtains stay, the scenes, the song and most buttons are on the page More.',
      viewport: 'low', config: { page: 'home', room: 'bedroom' }, states: at(evening), hass: HASS, actions: [], home: withFilms,
    },
    {
      name: 'home-low-more', about: 'The page More of a low screen.', viewport: 'low', config: HOME, home: withFilms,
      states: at({ ...movie, ...playing('playing') }), hass: HASS, actions: [], prep: [{ click: '[data-path=rest]' }],
    },
    {
      name: 'bedroom-phone',
      about: 'The same upright: the curtains have a row of their own.',
      viewport: 'phone', config: BEDROOM, home: withFilms, states: at(evening), hass: HASS, actions: [],
    },
    {
      name: 'covers',
      about: 'Each curtain, opened from Home: one partly open, one offline.',
      viewport: 'panel', config: BEDROOM, prep: [{ click: '[data-path=covers]' }], actions: [],
      states: at({ ...evening, 'cover.demo_curtain_2': s('unavailable', { device_class: 'curtain' }) }),
    },
    {
      name: 'alarm',
      about: 'The alarm, opened from its chip on Home: set for the weekdays and off at the weekend, with all that it does.',
      viewport: 'panel', config: BEDROOM, prep: [{ click: '[data-path=alarm]' }], actions: [], states: at(evening),
    },
    {
      name: 'alarm-simple',
      about: 'An alarm with one time for every day, whose automation alone knows what it does.',
      viewport: 'panel', config: { ...BEDROOM, page: 'alarm' }, actions: [], home: simple, states: at(evening),
    },
    {
      name: 'alarm-off',
      about: 'The alarm turned off, on a 12-hour clock, upright. Without the lights there is nothing to make brighter.',
      viewport: 'phone', config: { ...BEDROOM, page: 'alarm' }, actions: [], home: (settings) => { settings.home!.clock = '12'; },
      states: at({ 'input_datetime.demo_wake_up': s('22:35:00', { has_date: false, has_time: true }), 'input_boolean.demo_wake_up_lights': s('off') }),
    },
    {
      name: 'alarm-offline',
      about: 'The helpers of the alarm are gone: its chip says so, and nothing on its page can be tapped but the way back.',
      viewport: 'panel', config: BEDROOM, prep: [{ click: '[data-path=alarm]' }], actions: [],
      states: at(Object.fromEntries(Object.keys(base).filter((id) => id.includes('wake_up')).map((id) => [id, s('unavailable')]))),
    },
    {
      name: 'townhouse-bedroom',
      about: 'A panel with abstract weather, in °F, with one blind. The garage door has its button only downstairs.',
      base: 'townhouse', viewport: 'panel', config: { page: 'home', room: 'bedroom' }, states: townhouseStates(), hass: townhouse, time: '2026-12-20T15:20:00Z', actions: [],
    },
    {
      name: 'photos',
      about: 'Nobody has touched the panel for a while: a photo over all of it, with the time and what it is like outside.',
      viewport: 'panel', config: HOME, home: withPhotos, prep: [{ wait: 600 }], actions: [],
      states: at({ [PLAYER]: s('idle', { friendly_name: 'Lounge speaker', volume_level: 0.4 }) }),
      hass: { ws: { ...HASS.ws, ...album(1) } },
    },
    {
      name: 'photos-odd',
      about: 'A photo that no browser shows is left out. A tall one shows whole.',
      viewport: 'panel', config: HOME, home: withPhotos, prep: [{ wait: 2000 }], actions: [],
      states: at({ [PLAYER]: s('idle', { friendly_name: 'Lounge speaker', volume_level: 0.4 }) }),
      hass: { ws: { ...HASS.ws, ...album(4, 2) } },
    },
    {
      name: 'home-apart',
      about: 'Every light of the room has only a button of its own: no switch for all of them, and the way to each lamp.',
      viewport: 'panel',
      config: HOME,
      states: base,
      hass: HASS,
      actions: [],
      home: (set) => {
        const room = set.rooms.living!;
        room.lights_apart = [room.light!, ...(room.more_lights ?? []), ...(set.plan!.floors[0]!.rooms.living!.lamps ?? []).flatMap(({ lights }) => lights)];
      },
    },
  ],
} satisfies Fixture;
