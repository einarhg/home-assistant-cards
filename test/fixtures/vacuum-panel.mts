import { townhouse, townhouseStates } from '../townhouse.mts';
import type { Fixture } from '../fixture-types.mts';
import type { StateChanges, TestStates } from '../states.mts';
// Fake HA states for vacuum-panel-card. `base` is a copy of the demo states (Dec 2026);
// each scenario changes what it needs.

const P = 'demo_robot_';
const s = (state: string, attributes: Record<string, unknown> = {}) => ({ state, attributes });
const pick = (state: string, options: string[]) => s(state, { options });

const base = {
  'sun.sun': s('above_horizon', { elevation: 20 }),
  [`vacuum.${P}robot_cleaner`]: s('docked', {
    friendly_name: 'Xiaomi Robot Vacuum 5 Pro Robot Cleaner',
    'vacuum.sweep_mop_type': 4,
    'vacuum.cleaning_progress': 0,
    'base_station_working_status-2-18': '{"mode":0,"progress":0}',
  }),
  [`sensor.${P}status`]: s('charged'),
  [`sensor.${P}battery_level`]: s('100.0', { unit_of_measurement: '%' }),
  [`sensor.${P}charging_state`]: s('charging'),
  [`sensor.${P}cleaning_area`]: s('0'),
  [`sensor.${P}cleaning_time`]: s('0', { unit_of_measurement: 'seconds' }),
  [`binary_sensor.${P}mop_status`]: s('on'),
  'input_boolean.demo_vacuum_mop_phase': s('off'),
  'image.demo_robot_live_map': s('2026-12-16T23:08:29+00:00', { entity_picture: '/api/image_proxy/image.demo_robot_live_map?token=test' }),
  [`select.${P}mode`]: pick('Full Speed', ['Silent', 'Basic', 'Strong', 'Full Speed']),
  [`select.${P}sweep_mop_type`]: pick('Sweep Before Mopping', ['Sweep', 'Mop', 'Sweep Mop', 'Sweep Before Mopping']),
  [`select.${P}sweep_route`]: pick('Daily', ['Quick', 'Daily', 'Careful']),
  [`select.${P}clean_times`]: pick('One Time', ['One Time', 'Two Time', 'Three Time']),
  [`select.${P}mop_water_output_level`]: pick('Level3', ['Off', 'Level1', 'Level2', 'Level3']),
  [`switch.${P}carpet_boost`]: s('on'),
  [`switch.${P}no_disturb`]: s('on'),
  [`sensor.${P}filter_life_level`]: s('72', { unit_of_measurement: '%' }),
  [`sensor.${P}filter_left_time`]: s('108', { unit_of_measurement: 'hours' }),
  [`sensor.${P}mop_life_level`]: s('80', { unit_of_measurement: '%' }),
  [`sensor.${P}dust_bag_life_level`]: s('40', { unit_of_measurement: '%' }),
  [`sensor.${P}brush_life_level`]: s('82', { unit_of_measurement: '%' }),
  [`sensor.${P}brush_left_time`]: s('247', { unit_of_measurement: 'hours' }),
  [`sensor.${P}brush_life_level_2`]: s('97', { unit_of_measurement: '%' }),
  [`sensor.${P}brush_left_time_2`]: s('194', { unit_of_measurement: 'hours' }),
};

/** `base` with some states replaced (null removes the entity). Vacuum attributes are merged. */
function states(changes: StateChanges) {
  const out: TestStates = { ...base };
  Object.entries(changes).forEach(([id, v]) => {
    if (v == null) delete out[id];
    else if (id.startsWith('vacuum.') && out[id]) out[id] = { state: v.state, attributes: { ...out[id].attributes, ...v.attributes } };
    else out[id] = v;
  });
  return out;
}

const VAC = `vacuum.${P}robot_cleaner`;
const STATUS = `sensor.${P}status`;

export default {
  twice: true, // two-tap confirms
  tag: 'vacuum-panel-card',
  scenarios: [
    { name: 'docked', about: 'On the dock, full, as on 17 Dec 2026. Day sky.', states: base },
    {
      name: 'docked-after-clean',
      about: 'Charging after a clean; low battery, worn filter, no mop, do not disturb off. Dusk.',
      states: states({
        'sun.sun': s('below_horizon', { elevation: -3 }),
        [STATUS]: s('charging'),
        [`sensor.${P}battery_level`]: s('15', { unit_of_measurement: '%' }),
        [`sensor.${P}cleaning_area`]: s('4250'),
        [`sensor.${P}cleaning_time`]: s('1980', { unit_of_measurement: 'seconds' }),
        [`binary_sensor.${P}mop_status`]: s('off'),
        [`switch.${P}no_disturb`]: s('off'),
        [`sensor.${P}filter_life_level`]: s('12', { unit_of_measurement: '%' }),
        [`sensor.${P}dust_bag_life_level`]: s('22', { unit_of_measurement: '%' }),
      }),
    },
    {
      name: 'cleaning',
      about: 'Vacuum-then-mop clean, vacuum phase, 35% done. Golden hour.',
      states: states({
        'sun.sun': s('above_horizon', { elevation: 5 }),
        [VAC]: s('cleaning', { 'vacuum.cleaning_progress': 35 }),
        [STATUS]: s('sweeping'),
        [`sensor.${P}battery_level`]: s('64', { unit_of_measurement: '%' }),
        [`sensor.${P}charging_state`]: s('not_charging'),
        [`sensor.${P}cleaning_area`]: s('1830'),
        [`sensor.${P}cleaning_time`]: s('760', { unit_of_measurement: 'seconds' }),
      }),
    },
    {
      name: 'mopping',
      about: 'Same clean, now in the mop phase (input_boolean.demo_vacuum_mop_phase on). Time in minutes.',
      states: states({
        [VAC]: s('cleaning', { 'vacuum.cleaning_progress': 70 }),
        [STATUS]: s('sweeping'),
        'input_boolean.demo_vacuum_mop_phase': s('on'),
        [`sensor.${P}charging_state`]: s('not_charging'),
        [`sensor.${P}cleaning_time`]: s('25', { unit_of_measurement: 'min' }),
      }),
    },
    {
      name: 'dock-busy',
      about: 'Mid-clean trip to the dock to wash the mop, 16% done. Night.',
      states: states({
        'sun.sun': s('below_horizon', { elevation: -10 }),
        [VAC]: s('cleaning', { 'base_station_working_status-2-18': '{"mode":3,"progress":16}' }),
        [STATUS]: s('multitaskstationworking'),
        [`sensor.${P}battery_level`]: s('95', { unit_of_measurement: '%' }),
      }),
    },
    {
      name: 'paused',
      about: 'Paused mid-clean.',
      states: states({
        [VAC]: s('paused'),
        [STATUS]: s('paused'),
        [`sensor.${P}charging_state`]: s('not_charging'),
        [`sensor.${P}battery_level`]: s('51', { unit_of_measurement: '%' }),
      }),
    },
    {
      name: 'returning',
      about: 'Heading back to the dock.',
      states: states({
        [VAC]: s('returning'),
        [STATUS]: s('go charging'),
        [`sensor.${P}charging_state`]: s('not_charging'),
        [`sensor.${P}battery_level`]: s('38', { unit_of_measurement: '%' }),
      }),
    },
    {
      name: 'error',
      about: 'Error; status sensor unknown, no map, selects and parts unavailable.',
      states: states({
        [VAC]: s('error'),
        [STATUS]: s('unknown'),
        'image.demo_robot_live_map': null,
        [`select.${P}mode`]: s('unavailable'),
        [`select.${P}sweep_route`]: s('unavailable'),
        [`sensor.${P}filter_life_level`]: s('unavailable'),
        [`sensor.${P}filter_left_time`]: s('unavailable'),
        [`binary_sensor.${P}mop_status`]: s('unavailable'),
      }),
    },
    { name: 'offline', about: 'None of the vacuum entities exist.', states: { 'sun.sun': s('below_horizon', { elevation: -20 }) } },
    { name: 'only-settings', about: 'Only the settings, as in the popup from Chores (which has the mode beside the map).', config: { only: 'settings' }, states: base },
    { name: 'only-dock', about: 'Only the dock.', config: { only: 'dock' }, states: base },
    { name: 'only-parts', about: 'Only the parts to replace.', config: { only: 'parts' }, states: base },
    {
      name: 'townhouse',
      about: 'Two robots without a module: a picker, and only what every robot can do.',
      base: 'townhouse', states: townhouseStates(), hass: townhouse, time: '2026-12-20T15:20:00Z',
    },
  ],
} satisfies Fixture;
