// The townhouse of config/townhouse in Home Assistant: °F and 12 hours, areas with names, robots without a module,
// a dryer, a cat feeder and an energy meter with private ones, two of most things. All made up.
import type { Extra } from './harness.ts';
import { s } from './states.mts';
import type { TestStates } from './states.mts';

const area = (name: string, temperature?: string, humidity?: string) => ({ name, icon: null, temperature_entity_id: temperature ?? null, humidity_entity_id: humidity ?? null });
export const townhouse: Extra = {
  areas: {
    living_room: area('Living room', 'sensor.living_room_temperature', 'sensor.living_room_humidity'), kitchen: area('Kitchen', 'sensor.kitchen_temperature'), hall: area('Hall'), garage: area('Garage'),
    bedroom: area('Bedroom', 'sensor.bedroom_temperature'), kids_room: area('Kids’ room'), study: area('Study'), bathroom: area('Bathroom', 'sensor.bathroom_temperature', 'sensor.bathroom_humidity'),
  },
  config: { time_zone: 'America/New_York', latitude: 40.7, longitude: -74, unit_system: { temperature: '°F', length: 'mi', area: 'ft²', wind_speed: 'mph' } },
  locale: { language: 'en-US', time_format: 'language' },
};

const fahrenheit = { unit_of_measurement: '°F', device_class: 'temperature' };
const thermostat = (current: number, target: number, action: string) =>
  s('heat', { hvac_modes: ['off', 'heat_cool', 'heat', 'cool'], min_temp: 45, max_temp: 95, current_temperature: current, temperature: target, hvac_action: action });
const bulb = (on: boolean, brightness = 200, rgb = [255, 190, 110]) => s(on ? 'on' : 'off', { supported_color_modes: ['color_temp'], ...(on && { brightness, rgb_color: rgb }) });
const group = (on: boolean, ...members: string[]) => s(on ? 'on' : 'off', { supported_color_modes: ['color_temp'], entity_id: members, ...(on && { brightness: 200 }) });
/** Start, pause, home, find, two speeds; and rooms by area for the one downstairs. */
const robot = (state: string, areas: boolean) => s(state, { supported_features: 8192 + 4 + 16 + 32 + 512 + (areas ? 16384 : 0), fan_speed_list: ['quiet', 'standard', 'turbo'], fan_speed: 'standard' });

export const townhouseStates = (): TestStates => ({
  'sun.sun': s('above_horizon', { elevation: 21, azimuth: 160 }),
  'weather.home': s('partlycloudy', { temperature: 41, temperature_unit: '°F', humidity: 60, wind_speed: 9, wind_speed_unit: 'mph', precipitation_unit: 'in' }),
  'sensor.garden_temperature': s('39.2', fahrenheit), 'sensor.living_room_temperature': s('70.5', fahrenheit), 'sensor.living_room_humidity': s('41'),
  'sensor.kitchen_temperature': s('72.1', fahrenheit), 'sensor.bedroom_temperature': s('66.4', fahrenheit), 'sensor.study_desk_temperature': s('73.4', fahrenheit),
  'sensor.bathroom_temperature': s('74.3', fahrenheit), 'sensor.bathroom_humidity': s('52'),
  'climate.downstairs': thermostat(70.5, 70, 'idle'), 'climate.upstairs': thermostat(66, 69, 'heating'),
  'light.living_room_all': group(true, 'light.living_room_ceiling', 'light.living_room_reading'), 'light.living_room_ceiling': bulb(true), 'light.living_room_reading': bulb(false), 'switch.tree_plug': s('on', { friendly_name: 'Tree plug' }),
  'light.kitchen_all': group(false, 'light.kitchen_ceiling_1', 'light.kitchen_ceiling_2'), 'light.kitchen_ceiling_1': bulb(false), 'light.kitchen_ceiling_2': bulb(false), 'switch.kitchen_shelf': s('on', { friendly_name: 'Kitchen shelf' }),
  'light.hall': bulb(false), 'switch.garage_light': s('off', { friendly_name: 'Garage light' }), 'light.garden_string': s('unavailable'),
  'light.bedroom_all': group(false, 'light.bedroom_ceiling_lamp', 'light.bedroom_bedside'), 'light.bedroom_ceiling_lamp': bulb(false), 'light.bedroom_bedside': bulb(false),
  'light.kids_room': bulb(true, 90, [140, 110, 255]), 'light.study': bulb(false), 'light.bathroom_mirror': bulb(false), 'light.landing': bulb(false),
  'binary_sensor.living_room_motion': s('on'),
  'vacuum.downstairs': robot('docked', true), 'vacuum.upstairs': robot('cleaning', false), 'sensor.upstairs_battery': s('64'),
  'sensor.dishwasher_status': s('in_use'), 'sensor.dishwasher_remaining_time': s('48', { unit_of_measurement: 'min' }), 'button.dishwasher_stop': s('unknown'), 'input_boolean.dishes_waiting': s('off'),
  'sensor.dryer_plug_power': s('3.1', { unit_of_measurement: 'W' }), 'sensor.dryer_drum_temperature': s('118.4', fahrenheit),
  'media_player.living_room_tv': s('off'), 'media_player.study_tv': s('playing', { source: 'HDMI 1' }),
  'media_player.kitchen': s('playing', { media_title: 'Morning Song', media_artist: 'The Examples', volume_level: 0.3, supported_features: 152463 }), 'media_player.bedroom': s('idle'),
  'camera.driveway': s('recording'), 'binary_sensor.driveway_motion': s('off'), 'binary_sensor.driveway_person': s('off'),
  'lock.front': s('locked'), 'lock.garage_side': s('unlocked'), 'binary_sensor.front_door': s('off'),
  'binary_sensor.smoke_downstairs': s('off'), 'binary_sensor.smoke_upstairs': s('unavailable'),
  'binary_sensor.garage_co': s('off'), 'binary_sensor.kitchen_gas': s('off'), 'binary_sensor.bathroom_leak': s('off'), 'binary_sensor.closet_door': s('on'),
  'cover.bedroom_blind': s('open', { current_position: 70, device_class: 'blind' }), 'cover.study_blind': s('closed', { device_class: 'blind' }), 'person.robin': s('home', { friendly_name: 'Robin' }), 'person.sam': s('not_home', { friendly_name: 'Sam' }),
  'lawn_mower.garden': s('mowing', { friendly_name: 'Mower' }), 'sensor.mower_battery': s('81.4', { unit_of_measurement: '%' }),
  'sensor.feeder_scale': s('12', { unit_of_measurement: 'g' }), 'sensor.feeder_last_meal': s('07:30'), 'script.feed_the_cat': s('off'), 'button.feeder_clean': s('unknown'),
  'alarm_control_panel.house': s('disarmed'), 'cover.garage_door': s('closed', { device_class: 'garage' }), 'binary_sensor.living_room_window': s('off', { device_class: 'window' }),
  'sensor.car_charger_status': s('charging'), 'sensor.car_charger_full_at': s('2026-12-20T17:40:00Z', { device_class: 'timestamp' }), 'switch.car_charger': s('on'),
  'number.car_charger_limit': s('16', { min: 6, max: 32, step: 1, unit_of_measurement: 'A' }), 'select.car_charger_mode': s('solar_only', { options: ['fast', 'solar_only', 'off_peak'] }),
  'sensor.grid_power': s('1100', { unit_of_measurement: 'W' }), 'sensor.solar_power': s('4.2', { unit_of_measurement: 'kW' }), 'sensor.battery_power': s('800', { unit_of_measurement: 'W' }), 'sensor.car_charger_power': s('3.6', { unit_of_measurement: 'kW' }),
  'script.save_guard': s('off'), 'script.garage_door': s('off'), 'scene.away': s('unknown'),
});
