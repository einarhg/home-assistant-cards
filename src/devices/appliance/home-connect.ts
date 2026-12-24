// Siemens washers through Home Connect Direct. Other Home Connect brands use the same codes, but haven't been tried.

import { attrOf, isMissing, stateOf } from '../../core/ha.ts';
import type { Word } from '../../core/languages.ts';
import { say, sayWord } from '../../core/say.ts';
import { cap } from '../../core/text.ts';
import { usesPlatform } from '../facts.ts';
import type { Role } from '../facts.ts';
import { progressOf, secondsLeft } from './general.ts';
import type { ApplianceModule, Hass } from './types.ts';

const role = (domain: string, ends: RegExp, about: string): Role => ({ domain, ends, about });

const PROGRAM_NAMES: Record<string, Word | undefined> = {
  automatic30_auto30_auto30: 'Auto 30°',
  cotton_cotton_cotton: 'Cotton',
  darkwash_darkwash_darkwash: 'Dark wash',
  delicatessilk_delicatessilk_delicatessilk: 'Delicates / Silk',
  delicatessilk_delicatessilk_delicatessilkmp: 'Delicates / Silk (alt)',
  drumclean_drumclean70_drumclean70: 'Drum clean 70°',
  easycare_easycare_easycare: 'Easy care',
  labeleu19_labeleu19_eco4060: 'Eco 40-60',
  mix_mix_mix: 'Mix',
  rinse_rinse_rinse: 'Rinse',
  sensitive_sensitive_sensitive: 'Sensitive',
  shirtsblouses_shirtsblouses_shirtsblouses: 'Shirts / Blouses',
  shirtsblouses_sportfitness_sportfitness: 'Sportswear',
  spin_spin_spindrain: 'Spin / Drain',
  steaming_steaming_steaming: 'Steam',
  super153045_super1530_super1530: 'Super 15-45 min',
  waterproofidos_waterproofidos_waterproofidos: 'Waterproof',
  wool_wool_wool: 'Wool',
};

/** A program code without its "laundrycare_washer_program_" start: "cotton_cotton_cotton". */
const programCode = (p: unknown) => String(p || '').replace(/^.*?_program_/i, '');

/**
 * A program as words: "laundrycare_washer_program_cotton_cotton_cotton" is "Cotton"; "–" when there is none. Home Connect Direct
 * names a group twice before the program. In any other code everything counts: of "eco_50" the number alone would say nothing.
 */
export function programName(p: unknown) {
  if (isMissing(p)) return '–';
  const code = programCode(p);
  const name = PROGRAM_NAMES[code];
  if (name) return say(name);
  const parts = code.split('_').filter((part, i, all) => part !== all[i - 1]);
  const words = /^laundrycare_/i.test(String(p)) ? parts.slice(-1) : parts;
  return sayWord(cap(words.join(' ').replace(/([a-z])(\d)/gi, '$1 $2').replace('4060', '40-60').replace(/^intensiv\b/i, 'intensive').trim()));
}

const TEMP_NAMES: Record<string, Word | undefined> = {
  cold: 'Cold', ulcold: 'Cold', ulwarm: 'Warm [wash]', ulhot: 'Hot', ulextrahot: 'Extra hot', auto: 'Auto', max: 'Max',
};
const SPIN_NAMES: Record<string, Word | undefined> = {
  off: 'No spin', uloff: 'No spin', ullow: 'Low [spin]', ulmedium: 'Medium [spin]', ulhigh: 'High [spin]', rinsehold: 'Rinse hold', auto: 'Auto', max: 'Max',
};

/** A temperature option as words: "gc40" is "40°C". */
export function tempName(v: unknown) {
  if (isMissing(v)) return '–';
  const m = /^gc(\d{2})$/i.exec(String(v));
  const name = TEMP_NAMES[String(v)];
  return m ? m[1] + '°C' : name ? say(name) : programName(v);
}

/** A spin option as words: "rpm1200" is "1200 rpm". */
export function spinName(v: unknown) {
  if (isMissing(v)) return '–';
  const m = /^rpm(\d{3,4})$/i.exec(String(v));
  const name = SPIN_NAMES[String(v)];
  return m ? say('{n} rpm', { n: m[1]! }) : name ? say(name) : programName(v);
}

// What each program allows. t: temperature, s: spin, each one of:
//   [low, high]   a range on the scales below     "A"  automatic     0  not used
//   "F:<value>"   a fixed value
type Rule = [number, number] | 'A' | 0 | `F:${string}`;
const PROGRAM_RULES: Record<string, { t: Rule; s: Rule } | undefined> = {
  automatic30_auto30_auto30: { t: 'A', s: 'A' },
  cotton_cotton_cotton: { t: [0, 8], s: [40, 160] },
  darkwash_darkwash_darkwash: { t: [0, 3], s: [40, 120] },
  delicatessilk_delicatessilk_delicatessilk: { t: [0, 3], s: [0, 80] },
  delicatessilk_delicatessilk_delicatessilkmp: { t: [0, 3], s: [0, 80] },
  drumclean_drumclean70_drumclean70: { t: 'F:gc70', s: [100, 120] },
  easycare_easycare_easycare: { t: [0, 5], s: [40, 140] },
  labeleu19_labeleu19_eco4060: { t: 'A', s: [40, 160] },
  mix_mix_mix: { t: [0, 5], s: [40, 160] },
  rinse_rinse_rinse: { t: 0, s: [0, 160] },
  sensitive_sensitive_sensitive: { t: [0, 5], s: [40, 160] },
  shirtsblouses_shirtsblouses_shirtsblouses: { t: [0, 5], s: [40, 80] },
  shirtsblouses_sportfitness_sportfitness: { t: [0, 3], s: [40, 80] },
  spin_spin_spindrain: { t: 0, s: [0, 160] },
  steaming_steaming_steaming: { t: 0, s: 0 },
  super153045_super1530_super1530: { t: [0, 3], s: [40, 120] },
  waterproofidos_waterproofidos_waterproofidos: { t: [0, 3], s: [40, 80] },
  wool_wool_wool: { t: [0, 3], s: [0, 80] },
};
const TEMP_SCALE = { cold: 0, gc20: 1, gc30: 2, gc40: 3, gc50: 4, gc60: 5, gc70: 6, gc80: 7, gc90: 8 };
const SPIN_SCALE = { rpm400: 40, rpm600: 60, rpm700: 70, rpm800: 80, rpm900: 90, rpm1000: 100, rpm1200: 120, rpm1400: 140, rpm1500: 150, rpm1600: 160 };

/** The options a rule allows, in the order of the scale, or what to say instead. */
function allowed(rule: Rule | undefined, scale: Record<string, number>) {
  const all = Object.keys(scale).sort((a, b) => scale[a]! - scale[b]!);
  if (rule === undefined) return { list: all, fixed: null };
  if (rule === 0) return { list: [], fixed: say('Not used') };
  if (rule === 'A') return { list: [], fixed: say('Automatic') };
  if (typeof rule === 'string') return { list: [], fixed: rule.slice(2) };
  return { list: all.filter((k) => scale[k]! >= rule[0] && scale[k]! <= rule[1]), fixed: null };
}

/** The values a select entity offers. They freeze when the integration loads, so a new program's may be missing. */
const offered = (hass: Hass, id?: string) => {
  const options = attrOf(hass, id, 'options');
  return Array.isArray(options) ? options.filter((value: unknown): value is string => typeof value === 'string') : [];
};

export const homeConnect: ApplianceModule = {
  kind: 'appliance',
  id: 'home-connect',
  name: 'Siemens through Home Connect Direct',
  roles: {
    state: role('sensor', /_operation_state$/, 'What it is doing'),
    power_state: role('sensor', /_power_state$/, 'Whether it is on'),
    power: role('switch', /_power$/, 'Turns it on and off'),
    active_program: role('sensor', /_active_program$/, 'The program that runs'),
    program: role('select', /_selected_program$/, 'The program for the next wash'),
    temperature: role('select', /_washing_temperature$/, 'Its temperature'),
    spin: role('select', /_spin_speed$/, 'Its spin'),
    spin_now: role('sensor', /_spin_speed$/, 'The spin that is set, when the choice has none'),
    progress: role('sensor', /_program_progress$/, 'How far it is'),
    time_left: role('sensor', /_remaining_program_time$/, 'Time left'),
    finished: role('binary_sensor', /_program_finished$/, 'On when the program is done'),
    start: role('button', /_start$/, 'Starts it'),
    pause: role('button', /_pause$/, 'Pauses it'),
    stop: role('button', /_abort$/, 'Stops it'),
    cycles: role('sensor', /_completed_count$/, 'How often it has run'),
  },
  fits: (device) => (usesPlatform(device, 'home_connect_alt', 'homeconnect_ws', 'homeconnect_direct') ? 2 : 0),

  read(hass, { entity, entities = {} }) {
    const raw = stateOf(hass, entity);
    const code = raw.replace(/[^a-z]/gi, '').toLowerCase();
    const running = code === 'run';
    const active = stateOf(hass, entities.active_program);
    const program = isMissing(active) ? stateOf(hass, entities.program) : active;
    const cycles = stateOf(hass, entities.cycles);
    return {
      running, paused: code === 'pause', finished: code === 'finished' || stateOf(hass, entities.finished) === 'on',
      scheduled: code === 'delayedstart', attention: code === 'actionrequired', error: code === 'error',
      off: stateOf(hass, entities.power_state) === 'off' || stateOf(hass, entities.power) === 'off', offline: isMissing(raw),
      progress: progressOf(hass, entities.progress, running), secondsLeft: secondsLeft(hass, entities.time_left),
      program: isMissing(program) ? '' : programName(program), cycles: isMissing(cycles) ? '' : cycles,
    };
  },

  call(_hass, { entities = {}, config_entry: entry }, command) {
    switch (command.do) {
      case 'power': return entities.power ? ['switch', 'toggle', { entity_id: entities.power }] : undefined;
      case 'choose': return ['select', 'select_option', { entity_id: command.id, option: command.value }];
      case 'refresh': return entry ? ['homeassistant', 'reload_config_entry', { entry_id: entry }] : undefined;
      default: {
        const id = entities[command.do];
        return id ? ['button', 'press', { entity_id: id }] : undefined;
      }
    }
  },

  choices(hass, { entities = {} }, picked) {
    const program = picked || stateOf(hass, entities.program);
    const rule = PROGRAM_RULES[programCode(program)] || (isMissing(program) ? { t: 0, s: 0 } as const : undefined);
    const choice = (id: string | undefined, name: string, { list, fixed }: ReturnType<typeof allowed>, label: (value: string) => string) => id ? [{
      id, name, options: list.map((value) => ({ value, label: label(value) })),
      fixed: fixed && (/^gc\d+$/i.test(fixed) ? say('{value} (fixed)', { value: label(fixed) }) : fixed) || undefined,
    }] : [];
    const programs = offered(hass, entities.program).sort((a, b) => programName(a).localeCompare(programName(b)));
    return [
      ...choice(entities.program, say('Program'), { list: programs, fixed: null }, programName),
      ...choice(entities.temperature, say('Temperature'), allowed(rule?.t, TEMP_SCALE), tempName),
      ...choice(entities.spin, say('Spin'), allowed(rule?.s, SPIN_SCALE), spinName),
    ];
  },
  accepts: (hass, { entities = {} }, id, value) => id === entities.program || offered(hass, id).includes(value),
  facts(hass, { entities = {} }) {
    const spin = stateOf(hass, entities.spin);
    return [tempName(stateOf(hass, entities.temperature)), spinName(isMissing(spin) ? stateOf(hass, entities.spin_now) : spin)];
  },
};
