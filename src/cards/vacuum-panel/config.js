// Default config: the entities of the Xiaomi Robot Vacuum 5 Pro (xiaomi_miot integration).
// Any key can be overridden in the card's YAML; the dashboard uses these as they are.

import { VACUUM_PREFIX as P } from '../../shared/vacuum.js';

/** Set by the 'Vacuum mop phase tracker' automation when the mop phase of a "vacuum, then mop" clean starts. */
export const MOP_PHASE = 'input_boolean.vacuum_mop_phase';

export const DEFAULTS = {
  name: 'Robot vacuum',
  vacuum: `vacuum.${P}robot_cleaner`,
  status: `sensor.${P}status`,
  battery: `sensor.${P}battery_level`,
  charging: `sensor.${P}charging_state`,
  area: `sensor.${P}cleaning_area`,
  area_factor: 0.01, // the area sensor counts in 1/100 m²
  time: `sensor.${P}cleaning_time`,
  map: 'image.xiaomi_robot_vacuum_5_pro_live_map',
  mop: `binary_sensor.${P}mop_status`,
  sun: 'sun.sun',
  locate: `button.${P}identify`, // "Find robot" (the vacuum has no vacuum.locate)

  // "How to clean": select entities shown as segmented choices. `labels` shortens option names.
  settings: [
    { entity: `select.${P}mode`, name: 'Suction', icon: 'mdi:fan', labels: { 'Full Speed': 'Max' } },
    { entity: `select.${P}sweep_mop_type`, name: 'Mode', icon: 'mdi:broom', labels: { Sweep: 'Vacuum', 'Sweep Mop': 'Both', 'Sweep Before Mopping': 'Vac → mop' } },
    { entity: `select.${P}sweep_route`, name: 'Route', icon: 'mdi:map-marker-path' },
    { entity: `select.${P}clean_times`, name: 'Passes', icon: 'mdi:repeat', labels: { 'One Time': '1×', 'Two Time': '2×', 'Three Time': '3×' } },
    { entity: `select.${P}mop_water_output_level`, name: 'Mop water', icon: 'mdi:water', labels: { Level1: 'Low', Level2: 'Mid', Level3: 'High' } },
  ],
  // On/off switches under the settings.
  toggles: [
    { entity: `switch.${P}carpet_boost`, name: 'Carpet boost', icon: 'mdi:rug' },
    { entity: `switch.${P}no_disturb`, name: 'Do not disturb', icon: 'mdi:sleep' },
  ],
  // Start buttons for one kind of clean (hidden while cleaning or paused).
  kinds: [
    { entity: `button.${P}start_only_sweep`, name: 'Vacuum only', icon: 'mdi:broom' },
    { entity: `button.${P}start_mop`, name: 'Mop only', icon: 'mdi:spray-bottle' },
    { entity: `button.${P}start_sweep_mop`, name: 'Vacuum + mop', icon: 'mdi:water-sync' },
  ],
  // Dock jobs.
  dock: [
    { entity: `button.${P}start_mop_wash`, name: 'Wash mop', icon: 'mdi:water-sync' },
    { entity: `button.${P}start_dry`, name: 'Dry mop', icon: 'mdi:weather-windy' },
    { entity: `button.${P}start_dust_arrest`, name: 'Empty bin', icon: 'mdi:delete-empty' },
  ],
  // Maintenance parts: life in %, optional time left, and how to reset after replacing.
  // `reset` is a button entity, or "miot:<siid>:<aiid>" for a MIoT action on the vacuum
  // (the side brush has no reset button).
  parts: [
    { entity: `sensor.${P}filter_life_level`, name: 'Filter', icon: 'mdi:air-filter', left: `sensor.${P}filter_left_time`, reset: `button.${P}reset_filter_life` },
    { entity: `sensor.${P}mop_life_level`, name: 'Mop pads', icon: 'mdi:spray-bottle', reset: `button.${P}reset_mop_life` },
    { entity: `sensor.${P}dust_bag_life_level`, name: 'Dust bag', icon: 'mdi:sack', reset: `button.${P}reset_dust_bag_life` },
    { entity: `sensor.${P}brush_life_level`, name: 'Main brush', icon: 'mdi:broom', left: `sensor.${P}brush_left_time`, reset: `button.${P}reset_brush_life` },
    { entity: `sensor.${P}brush_life_level_2`, name: 'Side brush', icon: 'mdi:brush', left: `sensor.${P}brush_left_time_2`, reset: 'miot:13:1' },
  ],
};
