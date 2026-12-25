import { townhouse, townhouseStates } from '../townhouse.mts';
import type { Fixture } from '../fixture-types.mts';
import type { StateChanges, TestStates } from '../states.mts';
// Fake HA states for the robot's popups in Chores (src/features/cleaning/). `base` is a copy of the demo states (Dec 2026);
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
const robot = { vacuum: 'robot' };

export default {
  twice: true, // two-tap confirms
  tag: 'dashboard-robot-panel',
  scenarios: [
    { name: 'settings', about: 'The settings. The mode is beside the map.', config: { ...robot, part: 'settings' }, states: base },
    { name: 'dock', about: 'The dock, with the robot on it.', config: { ...robot, part: 'dock' }, states: base },
    {
      name: 'dock-away',
      about: 'The robot cleans, without its mop.',
      config: { ...robot, part: 'dock' },
      states: states({
        [VAC]: s('cleaning'), [`sensor.${P}status`]: s('sweeping'), [`sensor.${P}charging_state`]: s('not_charging'), [`binary_sensor.${P}mop_status`]: s('off'),
      }),
    },
    { name: 'parts', about: 'What is left of the parts.', config: { ...robot, part: 'parts' }, states: base },
    {
      name: 'parts-worn',
      about: 'A worn filter, a dust bag that is nearly full, and a brush that says nothing.',
      config: { ...robot, part: 'parts' },
      states: states({
        [`sensor.${P}filter_life_level`]: s('12', { unit_of_measurement: '%' }), [`sensor.${P}dust_bag_life_level`]: s('22', { unit_of_measurement: '%' }),
        [`sensor.${P}brush_life_level`]: s('unavailable'), [`sensor.${P}brush_left_time`]: s('unavailable'),
      }),
    },
    {
      name: 'dock-any-robot',
      about: 'A robot without a module: no jobs of its dock, and the button to find it.',
      base: 'townhouse', config: { vacuum: 'robot-up', part: 'dock' }, states: townhouseStates(), hass: townhouse,
    },
    { name: 'offline', about: 'None of its entities exist.', config: { ...robot, part: 'settings' }, states: {} },
  ],
} satisfies Fixture;
