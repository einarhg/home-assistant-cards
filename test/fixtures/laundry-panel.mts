// The appliances with all their controls, as they are in Chores (src/features/laundry/). Starts from the demo states in
// test/states.mts; each scenario changes what it needs.
import { loadHome } from '../../config/load.mts';
import { devicesOf } from '../../src/home/home.ts';
import type { Fixture } from '../fixture-types.mts';
import { house, registry, s, SPINS, W, withChanges } from '../states.mts';
import type { StateChanges } from '../states.mts';
import { townhouse, townhouseStates } from '../townhouse.mts';

const base = house();
const config = { appliances: devicesOf(loadHome('example'), 'appliance') };
const OP = `sensor.${W}operation_state`;
const program = (p: string) => `laundrycare_washer_program_${p}`;
const selected = (p: string) => ({ [`select.${W}selected_program`]: s(program(p), base[`select.${W}selected_program`]!.attributes) });
/** Switched on, and doing `op`. */
const washer = (op: string, more: StateChanges = {}) => withChanges(base, {
  [OP]: s(op), [`switch.${W}power`]: s('on'), [`sensor.${W}power_state`]: s('on'),
  [`button.${W}start`]: s('unknown'), [`button.${W}pause`]: s('unknown'), [`button.${W}abort`]: s('unknown'), ...more,
});

export default {
  twice: true, // two-tap confirms
  tag: 'dashboard-laundry-panel',
  controls: '[data-a],select',
  time: '2026-12-17T11:40:00Z',
  timezone: 'Atlantic/Reykjavik',
  scenarios: [
    {
      name: 'ready',
      about: 'Switched on, cotton picked. Its temperature and spin lists are stale (only a few options), so picking another reloads the washer.',
      config,
      states: washer('ready', {
        ...selected('cotton_cotton_cotton'),
        [`select.${W}washing_temperature`]: s('gc30', { options: ['cold', 'gc20', 'gc30'] }), [`select.${W}spin_speed`]: s('rpm800', { options: ['rpm400', 'rpm800'] }),
      }),
    },
    {
      name: 'running',
      about: 'Washing cotton, 42%, 1 h 15 left.',
      config,
      states: washer('run', {
        ...selected('cotton_cotton_cotton'), [`sensor.${W}active_program`]: s(program('cotton_cotton_cotton')),
        [`sensor.${W}program_progress`]: s('42', { unit_of_measurement: '%' }), [`sensor.${W}remaining_program_time`]: s('1.25', { unit_of_measurement: 'h' }),
      }),
      hass: { entities: registry },
    },
    {
      name: 'waiting',
      about: 'The wash is done and still inside, the washer is on.',
      config,
      states: washer('finished', { ...selected('wool_wool_wool'), [`binary_sensor.${W}program_finished`]: s('on'), 'input_boolean.demo_laundry_waiting': s('on') }),
    },
    {
      name: 'delayed',
      about: 'Drum clean with a delayed start: its settings are locked, the temperature is fixed.',
      config,
      states: washer('delayedstart', {
        ...selected('drumclean_drumclean70_drumclean70'), [`sensor.${W}active_program`]: s(program('drumclean_drumclean70_drumclean70')),
        [`select.${W}spin_speed`]: s('rpm1200', { options: SPINS }),
      }),
    },
    {
      name: 'error',
      about: 'An error, with two alarms.',
      config,
      states: washer('error', {
        [`binary_sensor.${W}fatal_error`]: s('on', { friendly_name: 'Siemens Washer Fatal Error' }),
        [`binary_sensor.${W}door_open_alarm`]: s('on', { friendly_name: 'Siemens Washer Door Open Alarm' }),
      }),
    },
    { name: 'offline', about: 'No entities at all.', config, states: {} },
    {
      name: 'townhouse',
      about: 'Two appliances of other brands.',
      base: 'townhouse', states: townhouseStates(), hass: townhouse, time: '2026-12-20T15:20:00Z',
      config: { appliances: devicesOf(loadHome('townhouse', { areas: townhouse.areas as never, shows: townhouse as never }), 'appliance') },
    },
  ],
} satisfies Fixture;
