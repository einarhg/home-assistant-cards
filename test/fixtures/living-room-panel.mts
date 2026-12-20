import type { Fixture } from '../fixture-types.mts';
import type { StateChanges } from '../states.mts';
// Fake HA states for living-room-panel-card (dashboard living-room: view home with page: home, view music
// with page: music). Starts from the demo states in test/states.mts; each scenario changes what it needs.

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

const HOME = { page: 'home' };
const MUSIC = { page: 'music' };

export default {
  tag: 'living-room-panel-card',
  controls: '[data-act],.hit,[data-pl],input',
  actions: [{ sel: '#lsl', how: 'slide' }], // drag the brightness bar from a third to two thirds
  dom: true,
  time: '2026-12-17T00:45:00Z',
  timezone: 'Atlantic/Reykjavik',
  scenarios: [
    {
      name: 'home-now',
      about: 'Real states just after midnight: heating, lights on, door unlocked, washer off, music idle. Humidity history loaded.',
      config: HOME,
      states: base,
      hass: HASS,
    },
    {
      name: 'home-busy',
      about: 'Golden hour: washer running (45 min left), vacuum cleaning, music playing, door locked, goodnight running.',
      config: HOME,
      states: at({
        ...sky(4),
        ...washer('Run', 0.75),
        [`vacuum.${V}robot_cleaner`]: s('cleaning', { friendly_name: 'Xiaomi Robot Vacuum 5 Pro Robot Cleaner' }),
        [`sensor.${V}status`]: s('sweeping'),
        ...playing('playing'),
        'lock.demo_front': s('locked'),
        'script.demo_goodnight': s('on', { friendly_name: 'Goodnight' }),
      }),
      hass: HASS,
    },
    {
      name: 'home-day',
      about: 'Day: laundry waiting, lights off, thermostat off, lock jammed, vacuum washing its mop.',
      config: HOME,
      states: at({
        ...sky(20),
        ...washer('Finished'),
        'input_boolean.demo_laundry_waiting': s('on', { friendly_name: 'Laundry waiting' }),
        'light.demo_living_room': s('off', { friendly_name: 'Living room', supported_color_modes: ['brightness'], entity_id: base['light.demo_living_room']!.attributes.entity_id }),
        'climate.demo_living_room_thermostat': s('off', { ...base['climate.demo_living_room_thermostat']!.attributes, hvac_action: 'off' }),
        'lock.demo_front': s('jammed'),
        [`sensor.${V}status`]: s('washing'),
      }),
      hass: HASS,
    },
    {
      name: 'home-washer',
      about: 'Washer finished, door locking, music paused, light dimmed and coloured, dusk.',
      config: HOME,
      states: at({
        ...sky(-3),
        ...washer('Finished'),
        'lock.demo_front': s('locking'),
        ...playing('paused'),
        'light.demo_living_room': s('on', { ...base['light.demo_living_room']!.attributes, brightness: 40, rgb_color: [120, 80, 255] }),
      }),
      hass: HASS,
    },
    {
      name: 'home-washer-states',
      about: 'Washer paused, door unlocking.',
      config: HOME,
      states: at({ ...washer('Pause', 0.4), 'lock.demo_front': s('unlocking') }),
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
      actions: [], // An unavailable light has no brightness slider.
      config: HOME,
      states: at({
        'climate.demo_living_room_thermostat': s('unavailable'),
        'light.demo_living_room': s('unavailable'),
        [PLAYER]: s('unavailable'),
        'weather.demo_forecast_home': s('unavailable'),
        'sensor.demo_balcony_air_temperature': s('unavailable'),
        'sensor.demo_living_room_air_humidity': s('unavailable'),
        'sensor.demo_living_room_air_temperature': s('unavailable'),
        'lock.demo_front': s('unavailable'),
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
      name: 'music-playing',
      about: 'Music page: playing, with cover art and a position.',
      config: MUSIC,
      actions: [], // no brightness bar on the music page
      states: at(playing('playing')),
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
