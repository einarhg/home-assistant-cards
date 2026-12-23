import { townhouse, townhouseStates } from '../townhouse.mts';
import type { Fixture } from '../fixture-types.mts';
import type { StateChanges } from '../states.mts';
// Fake HA states for overview-panel-card (dashboard system-overview, config: just the type).
// Starts from the demo states in test/states.mts; each scenario changes what it needs.

import { house, registry, s, SPINS, V, W, withChanges } from '../states.mts';

const base = house();
const at = (changes: StateChanges) => withChanges(base, changes);

const NOW = Date.parse('2026-12-17T00:45:00Z');

/** History as HA's minimal response gives it: a reading every 3 hours over the last 24 h. */
const series = (values: number[]) => values.map((v, i) => ({ s: String(v), lu: (NOW - 864e5 + i * 3 * 36e5 + 6e4) / 1e3 }));
const HISTORY = {
  'sensor.demo_living_room_air_temperature': series([21.8, 21.5, 21.2, 21.6, 22.3, 22.6, 22.5, 22.4]),
  'sensor.demo_bedroom_air_temperature': series([19.2, 19.0, 18.8, 19.1, 19.6, 19.9, 19.8, 19.7]),
  'sensor.demo_kitchen_air_temperature': series([22.9, 22.4, 22.0, 22.8, 23.6, 23.9, 23.5, 23.4]),
  'sensor.demo_office_air_temperature': series([21.6, 21.2, 20.9, 21.0, 21.5, 21.9, 21.8, 21.8]),
  'sensor.demo_bathroom_air_temperature': series([22.6, 22.3, 22.1, 23.9, 24.6, 23.5, 23.2, 23.8]),
  'sensor.demo_balcony_air_temperature': series([2.1, 1.4, 0.8, 1.9, 4.2, 5.6, 6.0, 6.3]),
};
const FORECAST = {
  forecast: [
    { datetime: '2026-12-17T12:00:00+00:00', condition: 'partlycloudy', temperature: 1.2, templow: -3.1 },
    { datetime: '2026-12-18T12:00:00+00:00', condition: 'snowy', temperature: -0.4, templow: -4.8 },
    { datetime: '2026-12-19T12:00:00+00:00', condition: 'cloudy', temperature: 2.6, templow: -1.0 },
    { datetime: '2026-12-20T12:00:00+00:00', condition: 'rainy', temperature: 4.1, templow: 1.5 },
    { datetime: '2026-12-21T12:00:00+00:00', condition: 'sunny', temperature: 0.3, templow: null },
    { datetime: '2026-12-22T12:00:00+00:00', condition: 'fog', temperature: 1.0, templow: -2.0 },
  ],
};
const FULL = { entities: registry, ws: { 'history/history_during_period': HISTORY }, subscribe: { 'weather/subscribe_forecast': FORECAST } };

const OP = `sensor.${W}operation_state`;
const POWER = { [`switch.${W}power`]: s('on'), [`sensor.${W}power_state`]: s('on') };
const BUTTONS = { [`button.${W}start`]: s('unknown'), [`button.${W}pause`]: s('unknown'), [`button.${W}abort`]: s('unknown') };
const program = (p: string) => `laundrycare_washer_program_${p}`;
const selected = (p: string) => ({ [`select.${W}selected_program`]: s(program(p), base[`select.${W}selected_program`].attributes) });
const VAC = `vacuum.${V}robot_cleaner`;
const sky = (elevation: number) => ({ 'sun.sun': s(elevation > 0 ? 'above_horizon' : 'below_horizon', { elevation }) });

export default {
  twice: true, // two-tap confirms
  tag: 'overview-panel-card',
  controls: '[data-a],[data-pl],select,input,.hit',
  time: '2026-12-17T00:45:00Z',
  timezone: 'Atlantic/Reykjavik',
  scenarios: [
    {
      name: 'now',
      about: 'Real states just after midnight: door unlocked, washer off, music idle, vacuum docked. History and forecast loaded.',
      states: base,
      hass: FULL,
    },
    {
      name: 'morning-busy',
      about: 'Golden hour: door locked but open, guest mode, washer running, vacuum cleaning, music playing, goodnight script running.',
      time: '2026-12-17T08:20:00Z',
      states: at({
        ...sky(3),
        'lock.demo_front': s('locked'),
        'binary_sensor.demo_door_sensor_contact': s('on'),
        'input_boolean.demo_guest_mode': s('on'),
        'script.demo_goodnight': s('on'),
        'cover.demo_curtain': s('closed', { current_position: 0 }),
        'cover.demo_curtain_2': s('open', { current_position: 40 }),
        [OP]: s('run'), ...POWER, ...BUTTONS,
        [`sensor.${W}active_program`]: s(program('cotton_cotton_cotton')),
        ...selected('cotton_cotton_cotton'),
        [`sensor.${W}program_progress`]: s('42', { unit_of_measurement: '%' }),
        [`sensor.${W}remaining_program_time`]: s('1.25', { unit_of_measurement: 'h' }),
        [VAC]: s('cleaning'), [`sensor.${V}status`]: s('sweeping'), [`sensor.${V}battery_level`]: s('64'),
        [`sensor.${V}cleaning_area`]: s('1830'), [`sensor.${V}cleaning_time`]: s('760'),
        'media_player.demo_lounge_audio': s('playing', { ...base['media_player.demo_lounge_audio'].attributes, volume_level: 0.35 }),
      }),
      hass: { entities: registry },
    },
    {
      name: 'laundry-waiting',
      about: 'Day: wash done, laundry waiting, washer still on.',
      time: '2026-12-17T13:05:00Z',
      states: at({ ...sky(4.5), [OP]: s('finished'), ...POWER, ...selected('wool_wool_wool'), [`binary_sensor.${W}program_finished`]: s('on'), 'input_boolean.demo_laundry_waiting': s('on') }),
    },
    {
      name: 'washer-ready',
      about: 'Washer on, cotton picked; its temperature and spin lists are stale (only a few options), so picking another reloads the washer.',
      time: '2026-12-17T11:40:00Z',
      states: at({
        ...sky(4), [OP]: s('ready'), ...POWER, ...BUTTONS, ...selected('cotton_cotton_cotton'),
        [`select.${W}washing_temperature`]: s('gc30', { options: ['cold', 'gc20', 'gc30'] }),
        [`select.${W}spin_speed`]: s('rpm800', { options: ['rpm400', 'rpm800'] }),
      }),
    },
    {
      name: 'washer-delayed',
      about: 'Drum clean with delayed start: settings locked, temperature fixed.',
      time: '2026-12-17T18:00:00Z',
      states: at({
        ...sky(-8), [OP]: s('delayedstart'), ...POWER, ...BUTTONS,
        [`sensor.${W}active_program`]: s(program('drumclean_drumclean70_drumclean70')),
        ...selected('drumclean_drumclean70_drumclean70'),
        [`select.${W}spin_speed`]: s('rpm1200', { options: SPINS }),
      }),
    },
    {
      name: 'washer-error',
      about: 'Washer error with alarms, smoke detected, lock jammed, curtains closed and part open.',
      time: '2026-12-17T19:30:00Z',
      states: at({
        ...sky(-3), [OP]: s('error'), ...POWER,
        [`binary_sensor.${W}fatal_error`]: s('on', { friendly_name: 'Siemens Washer Fatal Error' }),
        [`binary_sensor.${W}door_open_alarm`]: s('on', { friendly_name: 'Siemens Washer Door Open Alarm' }),
        'binary_sensor.demo_smoke_detector_smoke': s('on'),
        'lock.demo_front': s('jammed'),
        'cover.demo_curtain': s('closed', { current_position: 0 }),
        'cover.demo_curtain_2': s('opening', {}),
        'climate.demo_office_thermostat': s('off', { min_temp: 7, max_temp: 35, target_temp_step: 0.5, current_temperature: 18.1, temperature: null }),
        'climate.demo_bathroom_thermostat': s('unavailable', {}),
        'media_player.demo_lounge_audio': s('paused', { volume_level: 0.2, is_volume_muted: true, media_title: 'Radio "Rás 2" & more <live>' }),
      }),
    },
    { name: 'offline', about: 'No entities at all.', states: {} },
    {
      name: 'health',
      about: 'Home health on its own page: low batteries, a disabled automation, a device that is gone.',
      tag: 'home-health-card',
      states: at({ 'light.demo_gone': s('unavailable', { friendly_name: 'Desk lamp' }) }),
      hass: { entities: registry },
    },
    {
      name: 'townhouse',
      about: 'Another home: °F, two locks, two robots, two appliances, two people.',
      base: 'townhouse', states: townhouseStates(), hass: townhouse, time: '2026-12-20T15:20:00Z',
    },
  ],
} satisfies Fixture;
