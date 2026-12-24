// Xiaomi robots through the Xiaomi Miot integration (xiaomi_miot). Written for a Robot Vacuum 5 Pro: status words,
// clean modes, dock jobs, parts and the place on its map were recorded from one.

import { attrOf, fields, isMissing, numberOf, stateOf } from '../../core/ha.ts';
import type { HassState } from '../../core/ha.ts';
import type { Word } from '../../core/languages.ts';
import { say, sayWord } from '../../core/say.ts';
import { humanize } from '../../core/text.ts';
import { usesPlatform } from '../facts.ts';
import type { Role } from '../facts.ts';
import type { Hass, Place, Vacuum, VacuumModule } from './types.ts';
import { WORDS } from './words.ts';

const role = (domain: string, ends: RegExp, about: string): Role => ({ domain, ends, about });
const roles = {
  status: role('sensor', /_status$/, 'What it is doing, in Xiaomi\'s words'),
  battery: role('sensor', /_battery_level$/, 'Battery in percent'),
  charging: role('sensor', /_charging_state$/, 'Whether it charges'),
  area: role('sensor', /_cleaning_area$/, 'Area cleaned'),
  time: role('sensor', /_cleaning_time$/, 'Time cleaned'),
  mop: role('binary_sensor', /_mop_status$/, 'Whether the mop is attached'),
  locate: role('button', /_identify$/, 'Makes it say where it is'),
  suction: role('select', /_mode$/, 'Suction'),
  how: role('select', /_sweep_mop_type$/, 'Vacuum, mop or both'),
  route: role('select', /_sweep_route$/, 'Route'),
  passes: role('select', /_clean_times$/, 'How often it goes over a spot'),
  water: role('select', /_mop_water_output_level$/, 'Water on the mop'),
  carpet: role('switch', /_carpet_boost$/, 'More suction on carpets'),
  quiet: role('switch', /_no_disturb$/, 'Do not disturb'),
  start_vacuum: role('button', /_start_only_sweep$/, 'Starts vacuuming only'),
  start_mop: role('button', /_start_mop$/, 'Starts mopping only'),
  start_both: role('button', /_start_sweep_mop$/, 'Starts both at once'),
  wash: role('button', /_start_mop_wash$/, 'Washes the mop'),
  dry: role('button', /_start_dry$/, 'Dries the mop'),
  empty: role('button', /_start_dust_arrest$/, 'Empties the bin'),
  filter: role('sensor', /_filter_life_level$/, 'What is left of the filter'),
  filter_time: role('sensor', /_filter_left_time$/, 'Hours left for the filter'),
  filter_reset: role('button', /_reset_filter_life$/, 'The filter was replaced'),
  pads: role('sensor', /_mop_life_level$/, 'What is left of the mop pads'),
  pads_reset: role('button', /_reset_mop_life$/, 'The mop pads were replaced'),
  bag: role('sensor', /_dust_bag_life_level$/, 'What is left of the dust bag'),
  bag_reset: role('button', /_reset_dust_bag_life$/, 'The dust bag was replaced'),
  brush: role('sensor', /_brush_life_level$/, 'What is left of the main brush'),
  brush_time: role('sensor', /_brush_left_time$/, 'Hours left for the main brush'),
  brush_reset: role('button', /_reset_brush_life$/, 'The main brush was replaced'),
  side_brush: role('sensor', /_brush_life_level_2$/, 'What is left of the side brush'),
  side_brush_time: role('sensor', /_brush_left_time_2$/, 'Hours left for the side brush'),
  position: role('sensor', /_vacuum_position$/, 'Its place on its map'),
  dock_position: role('sensor', /_charger_position$/, 'The dock\'s place on its map'),
  room: role('sensor', /_room_name$/, 'The room it is in'),
  picture: role('image', /_live_map$/, 'A picture of its map'),
  mopping: role('input_boolean', /mop_phase$/, 'A helper that is on during the mopping part of a job that vacuums first'),
};

type Named = { role: keyof typeof roles; name: Word; icon: string };
const CHOICES: (Named & { labels?: Record<string, Word>; how?: boolean })[] = [
  { role: 'suction', name: 'Suction', icon: 'mdi:fan', labels: { 'Full Speed': 'Max' } },
  {
    role: 'how', name: 'Mode', icon: 'mdi:broom', how: true,
    labels: { Sweep: 'Vacuum [mode]', 'Sweep Mop': 'Both [mode]', 'Sweep Before Mopping': 'Vac → mop' },
  },
  { role: 'route', name: 'Route', icon: 'mdi:map-marker-path' },
  { role: 'passes', name: 'Passes', icon: 'mdi:repeat' },
  { role: 'water', name: 'Mop water', icon: 'mdi:water', labels: { Level1: 'Low [water]', Level2: 'Mid [water]', Level3: 'High [water]' } },
];
const TIMES: Record<string, string | undefined> = { 'One Time': '1×', 'Two Time': '2×', 'Three Time': '3×' };
/** Options and statuses that the robot names itself. Here, so that the cards have them in every language. */
export const OWN_WORDS = [
  'Mop', 'Silent', 'Basic', 'Strong', 'Quick', 'Daily', 'Careful', 'Charged', 'Charging', 'Paused', 'Error', 'Idle', 'Sleeping', 'Washing', 'Drying',
] as const satisfies readonly Word[];
/** An option as people read it. */
const labelOf = (value: string, label: Word | undefined) => TIMES[value] ?? (label ? say(label) : sayWord(value));
const SWITCHES: Named[] = [
  { role: 'carpet', name: 'Carpet boost', icon: 'mdi:rug' },
  { role: 'quiet', name: 'Do not disturb', icon: 'mdi:sleep' },
];
const JOBS: Named[] = [
  { role: 'start_vacuum', name: 'Vacuum only', icon: 'mdi:broom' },
  { role: 'start_mop', name: 'Mop only', icon: 'mdi:spray-bottle' },
  { role: 'start_both', name: 'Vacuum + mop', icon: 'mdi:water-sync' },
];
const DOCK_JOBS: Named[] = [
  { role: 'wash', name: 'Wash mop', icon: 'mdi:water-sync' },
  { role: 'dry', name: 'Dry mop', icon: 'mdi:weather-windy' },
  { role: 'empty', name: 'Empty bin', icon: 'mdi:delete-empty' },
];
const PARTS: (Named & { time?: keyof typeof roles; reset?: keyof typeof roles; action?: [siid: number, aiid: number] })[] = [
  { role: 'filter', name: 'Filter', icon: 'mdi:air-filter', time: 'filter_time', reset: 'filter_reset' },
  { role: 'pads', name: 'Mop pads', icon: 'mdi:spray-bottle', reset: 'pads_reset' },
  { role: 'bag', name: 'Dust bag', icon: 'mdi:sack', reset: 'bag_reset' },
  { role: 'brush', name: 'Main brush', icon: 'mdi:broom', time: 'brush_time', reset: 'brush_reset' },
  // The integration makes no button for this one, so its action is called by number.
  { role: 'side_brush', name: 'Side brush', icon: 'mdi:brush', time: 'side_brush_time', action: [13, 1] },
];
/** Starts cleaning rooms: takes their numbers on the robot's map, in one text. */
const CLEAN_ROOMS: [siid: number, aiid: number] = [2, 16];
/** It gives the area in hundredths of a square metre. */
const AREA = 0.01;

const entityOf = (vacuum: Vacuum, name: keyof typeof roles) => vacuum.entities?.[name];
const has = (vacuum: Vacuum) => (item: Named) => !!entityOf(vacuum, item.role);
const button = (vacuum: Vacuum) => ({ role, name, icon }: Named) => ({ id: entityOf(vacuum, role)!, name: say(name), icon });
const action = (vacuum: Vacuum, [siid, aiid]: [number, number], params: unknown[]) =>
  ['xiaomi_miot', 'call_action', { entity_id: vacuum.entity, siid, aiid, params }] as const;

/** Its words that need explaining. The robot says "sweeping" for every kind of clean: the kind comes from elsewhere. */
function words(hass: Hass, vacuum: Vacuum, status: string) {
  const s = status.toLowerCase();
  if (/stationworking/.test(s)) {
    const progress = dockProgress(attrOf(hass, vacuum.entity, 'base_station_working_status-2-18'));
    return say(WORDS.dockBusy) + (progress == null ? '' : ` · ${progress}%`);
  }
  if (/multitaskrecharge|breakcharging/.test(s)) return say(WORDS.recharging);
  if (s === 'gochargebreak') return say(WORDS.toRecharge);
  if (s === 'go charging' || s === 'gochargebuildingmap') return say(WORDS.home);
  if (s === 'washbreak') return say(WORDS.washPaused);
  if (s === 'buildingmap') return say(WORDS.mapping);
  if (s !== 'sweeping') return humanize(status);
  switch (Number(attrOf(hass, vacuum.entity, 'vacuum.sweep_mop_type'))) {
    case 2: return say(WORDS.mopping);
    case 3: return say(WORDS.both);
    case 4: return say(stateOf(hass, entityOf(vacuum, 'mopping')) === 'on' ? WORDS.mopping : WORDS.thenMopping);
    default: return say(WORDS.vacuuming);
  }
}

/** The fields of an attribute that is JSON, or none. */
function jsonFields(value: unknown) {
  try {
    return fields(typeof value === 'string' ? JSON.parse(value) : value);
  } catch { return {}; }
}
function dockProgress(value: unknown) {
  const { progress } = jsonFields(value);
  return progress === undefined ? null : Number(progress);
}

/** The rooms on its map. The number of a room changes when its app splits or joins rooms, and `map_uid` is when the map was made. */
function layout(hass: Hass, vacuum: Vacuum) {
  const { rooms, map_uid: id } = jsonFields(attrOf(hass, vacuum.entity, 'vacuum.room_information'));
  const zones = (Array.isArray(rooms) ? rooms : []).map((room) => fields(room).id).filter((number) => number != null).map(String);
  // None while it makes one.
  return zones.length ? { zones, id: id == null ? undefined : String(id) } : undefined;
}

const number = (value: unknown) => typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;

/** x and y as attributes, as JSON, or as the integration's nested {"position": {"x", "y", "yaw"}} with yaw in milliradians. */
export function readPlace({ state, attributes }: Partial<HassState>): Place | null {
  if (!state || isMissing(state)) return null;
  let value: unknown = attributes;
  if (attributes?.x == null || attributes.y == null) {
    try { value = JSON.parse(state); } catch { return null; }
  }
  if (!value || typeof value !== 'object') return null;
  if ('position' in value) value = value.position;
  if (!value || typeof value !== 'object' || !('x' in value) || !('y' in value)) return null;
  const x = number(value.x), y = number(value.y);
  const yaw = 'yaw' in value ? number(value.yaw) : NaN;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y, ...(Number.isFinite(yaw) && { heading: yaw / 1000 }) };
}

/** The time in minutes, whatever unit the sensor has. */
function minutes(hass: Hass, id?: string) {
  const t = numberOf(hass, id);
  if (t == null) return null;
  const unit = String(attrOf(hass, id, 'unit_of_measurement') || 's').toLowerCase();
  return unit.startsWith('min') ? t : unit.startsWith('h') ? t * 60 : t / 60;
}

export const xiaomiMiot: VacuumModule = {
  kind: 'vacuum',
  id: 'xiaomi-miot',
  name: 'Xiaomi through Xiaomi Miot',
  roles,
  fits: (device) => (usesPlatform(device, 'xiaomi_miot') && device.entities.some((e) => e.id.startsWith('vacuum.')) ? 2 : 0),

  read(hass, vacuum) {
    const { entities = {} } = vacuum;
    const state = stateOf(hass, vacuum.entity);
    const status = stateOf(hass, entities.status);
    // The status knows first: the vacuum can say "docked" before the robot gets there, and "returning" for a minute after.
    const returning = /go ?charg|recharg|back|return/i.test(status) || (state === 'returning' && !/charg/i.test(status));
    const docked = !returning && (state === 'docked' || /charg/i.test(status));
    const battery = numberOf(hass, entities.battery);
    const mop = stateOf(hass, entities.mop);
    const area = numberOf(hass, entities.area);
    const progress = parseFloat(String(attrOf(hass, vacuum.entity, 'vacuum.cleaning_progress')));
    const room = stateOf(hass, entities.room);
    const resting = /multitask/i.test(status);
    return {
      cleaning: state === 'cleaning' || resting || (/sweep|mop|clean/i.test(status) && !/wash|dry|return/i.test(status)),
      paused: state === 'paused' || /pause/i.test(status),
      returning, docked, resting, error: state === 'error', offline: isMissing(state),
      preparing: /station|wash/i.test(status),
      text: isMissing(status) ? humanize(state) : words(hass, vacuum, status),
      battery, charging: /^charging$/i.test(stateOf(hass, entities.charging)) || (docked && battery != null && battery < 100),
      squareMetres: area == null ? null : area * (attrOf(hass, entities.area, 'unit_of_measurement') === 'm²' ? 1 : AREA),
      minutes: minutes(hass, entities.time),
      progress: Number.isFinite(progress) ? progress : null,
      mop: isMissing(mop) ? null : mop === 'on',
      room: isMissing(room) ? '' : room,
    };
  },

  call(_hass, vacuum, command) {
    const { entity } = vacuum;
    const press = (id?: string) => id ? ['button', 'press', { entity_id: id }] as const : undefined;
    switch (command.do) {
      case 'start':
      case 'resume': return ['vacuum', 'start', { entity_id: entity }];
      case 'pause': return ['vacuum', 'pause', { entity_id: entity }];
      case 'home': return ['vacuum', 'return_to_base', { entity_id: entity }];
      case 'locate': return press(entityOf(vacuum, 'locate'));
      case 'rooms': return action(vacuum, CLEAN_ROOMS, [command.zones.join(',')]);
      case 'job':
      case 'dock': return press(command.id);
      case 'choose': return ['select', 'select_option', { entity_id: command.id, option: command.value }];
      case 'switch': return ['switch', command.on ? 'turn_on' : 'turn_off', { entity_id: command.id }];
      case 'reset': {
        const part = PARTS.find((p) => p.role === command.id);
        return part?.action ? action(vacuum, part.action, []) : press(part?.reset && entityOf(vacuum, part.reset));
      }
    }
  },

  // A number that its map doesn't have would clean nothing.
  zones(hass, vacuum) {
    const now = layout(hass, vacuum)?.zones;
    const known = Object.entries(vacuum.rooms ?? {}).map(([room, zone]) => [room, String(zone)] as const);
    return Object.fromEntries(known.filter(([, zone]) => !now || now.includes(zone)));
  },
  layout,
  choices: (hass, vacuum) => CHOICES.filter(has(vacuum)).map(({ role, name, icon, labels = {}, how = false }) => {
    const id = entityOf(vacuum, role)!;
    const options = attrOf(hass, id, 'options');
    return {
      id, name: say(name), icon, how, value: stateOf(hass, id),
      options: (Array.isArray(options) ? options : []).map(String).map((value) => ({ value, label: labelOf(value, labels[value]) })),
    };
  }),
  switches: (hass, vacuum) => SWITCHES.filter(has(vacuum)).map((item) => ({
    ...button(vacuum)(item), on: stateOf(hass, entityOf(vacuum, item.role)) === 'on', quiet: item.role === 'quiet',
  })),
  jobs: (_hass, vacuum) => JOBS.filter(has(vacuum)).map(button(vacuum)),
  dockJobs: (_hass, vacuum) => DOCK_JOBS.filter(has(vacuum)).map(button(vacuum)),
  parts: (hass, vacuum) => PARTS.filter(has(vacuum)).map(({ role, name, icon, time, reset, action }) => {
    const percent = numberOf(hass, entityOf(vacuum, role));
    const left = numberOf(hass, time && entityOf(vacuum, time));
    const unit = String(attrOf(hass, time && entityOf(vacuum, time), 'unit_of_measurement') || 'h');
    return {
      id: role, name: say(name), icon, percent: percent == null ? null : Math.max(0, Math.min(100, percent)),
      left: left == null ? '' : /^h/i.test(unit) ? say('{n} h left', { n: Math.round(left) }) : say('{n} {unit} left', { n: Math.round(left), unit }),
      reset: !!(action || reset && entityOf(vacuum, reset)),
    };
  }),
  track(vacuum) {
    const entity = entityOf(vacuum, 'position');
    return entity ? { entity, dock: entityOf(vacuum, 'dock_position'), read: readPlace } : undefined;
  },
  watches: (vacuum) => [vacuum.entity, ...Object.values(vacuum.entities ?? {})],
};
