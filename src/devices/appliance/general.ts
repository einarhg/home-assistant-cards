// Any appliance that says what it is doing: a sensor with a state in words, a switch or sensor that is on while it
// runs, or only the power it uses.

import { DEFAULTS } from '../../home/defaults.ts';
import { attrOf, isMissing, numberOf, stateObj, stateOf } from '../../core/ha.ts';
import type { Word } from '../../core/languages.ts';
import { wattsOf } from '../../core/power.ts';
import { clamp } from '../../core/num.ts';
import { humanize } from '../../core/text.ts';
import { isCalled } from '../facts.ts';
import type { DeviceFacts, EntityFacts } from '../facts.ts';
import type { Appliance, ApplianceModule, Hass } from './types.ts';

/** Seconds left from a duration, an "h:mm" text or the time it finishes, or null. */
export function secondsLeft(hass: Hass, id?: string) {
  const s = stateObj(hass, id);
  if (!s || isMissing(s.state)) return null;
  const v = String(s.state);
  const unit = String(s.attributes?.unit_of_measurement || '').toLowerCase();
  let sec = NaN;
  const hms = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(v);
  if (hms) sec = 3600 * Number(hms[1]) + 60 * Number(hms[2]) + Number(hms[3] || 0);
  else if (/^-?\d+(\.\d+)?$/.test(v)) sec = parseFloat(v) * (unit === 'h' ? 3600 : unit === 'min' ? 60 : unit === 'd' ? 86400 : unit === 'ms' ? 0.001 : 1);
  else {
    const t = Date.parse(v);
    if (Number.isFinite(t)) sec = (t - Date.now()) / 1e3;
  }
  return Number.isFinite(sec) && sec > 0 ? sec : null;
}

/** Progress 0–100. A sensor without a % unit may give a fraction. */
export function progressOf(hass: Hass, id?: string, running = true) {
  const p = numberOf(hass, id);
  if (p == null) return 0;
  const fraction = p <= 1 && running && attrOf(hass, id, 'unit_of_measurement') !== '%';
  return clamp(fraction ? 100 * p : p, 0, 100);
}

/** The words appliances use, whatever their brand, with spaces for underscores. The first that fits counts. */
const WORDS = [
  ['offline', /not connected|disconnected|offline/],
  ['error', /error|fault|fail|alarm/],
  ['paused', /pause|interrupt/],
  ['scheduled', /delay|schedul|reserv|waiting to start|program ?waiting/],
  ['attention', /action|attention|required/],
  ['finished', /finish|complete|done|\bend(?:ed)?\b/],
  ['off', /^off|idle|stop|inactive|stand ?by|not ?(?:running|active|in ?use)|power ?off/],
  ['ready', /ready|initial|^on$/],
  ['running', /run|wash|dry|rins|spin|clean|soak|heat|cool|in ?use|active|progress/],
] as const;

/** Sensors for what an appliance is doing, the one that says most first: a job's step is "none" between two jobs. */
const STATES = [/^sensor\..*(?:operation_state|machine_state|run_state)$/, /^sensor\..*job_state$/];
/** Many other devices have one of these as well. */
const STATUS = /^sensor\..*_(?:status|current_state)$/;
/** The entity that says what an appliance is doing. */
export const stateEntity = (entities: readonly EntityFacts[]) =>
  [...STATES, STATUS].map((ends) => entities.find((e) => isCalled(e, ends))).find((found) => found)?.id;

/** What a device is, from its name or its entities'. */
export function typeOf({ name, entities }: Pick<DeviceFacts, 'name' | 'entities'>): Appliance['type'] | undefined {
  for (const text of [name, entities.map(({ id, key = '' }) => `${id} ${key}`).join(' ')]) {
    const words = text.replace(/[^\p{L}]+/gu, ' ');
    if (/dish/i.test(words)) return 'dishwasher';
    if (/\bdryer|tumble/i.test(words)) return 'dryer';
    if (/wash|laundry/i.test(words)) return 'washer';
  }
  return undefined;
}

/** The whole name of a button for a program: "start", "program_start", "start_program". */
const named = (does: string) => new RegExp(`^(?:(?:program|cycle|remote)_)?(?:${does})(?:_(?:program|cycle))?$`);
const press = (does: string, about: Word) => ({ domain: 'button', ends: named(does), whole: true, about }) as const;

export const general: ApplianceModule = {
  kind: 'appliance',
  id: 'general',
  name: 'Any appliance with a state or a power sensor',
  roles: {
    time_left: { domain: 'sensor', ends: /(?:remaining|time_left|left_time|finish_at|completion_time)(?:_time)?$/, about: 'Time left, or when it finishes' },
    progress: { domain: 'sensor', ends: /progress$/, about: 'How far it is, in percent' },
    program: { domain: 'sensor', ends: /program$/, about: 'The program' },
    start: press('start', 'Starts it'),
    pause: press('pause', 'Pauses it'),
    start_pause: press('start_(?:or_)?pause|pause_(?:or_)?start', 'Starts it, and pauses it while it runs'),
    stop: press('stop|abort|cancel', 'Stops it'),
    power: { domain: 'switch', ends: /^power$/, whole: true, about: 'Turns it on and off' },
  },
  // A printer and a router have a status too: that alone counts only for a device that says what it is.
  fits: (device) => (device.entities.some((e) => STATES.some((ends) => isCalled(e, ends)) || (typeOf(device) && isCalled(e, STATUS))) ? 1 : 0),

  read(hass, appliance) {
    const { entity, entities = {}, running_watts: watts = DEFAULTS.runningWatts } = appliance;
    const raw = stateOf(hass, entity);
    const drawn = wattsOf(hass, entity);
    let word: typeof WORDS[number][0] | undefined;
    if (isMissing(raw)) word = 'offline';
    else {
      if (drawn !== null) word = drawn > watts ? 'running' : 'off';
      else if (/^(?:binary_sensor|switch)\./.test(entity)) word = raw === 'on' ? 'running' : 'off';
      else word = WORDS.find(([, words]) => words.test(raw.toLowerCase().replace(/_/g, ' ')))?.[0];
    }
    const running = word === 'running';
    const program = stateOf(hass, entities.program);
    return {
      running, offline: word === 'offline', says: word ? undefined : humanize(raw),
      paused: word === 'paused', finished: word === 'finished', scheduled: word === 'scheduled', attention: word === 'attention', error: word === 'error',
      off: word === 'off' || stateOf(hass, entities.power) === 'off',
      progress: progressOf(hass, entities.progress, running), secondsLeft: secondsLeft(hass, entities.time_left),
      program: isMissing(program) ? '' : humanize(program), cycles: '',
    };
  },

  call(hass, appliance, command) {
    const { entities = {} } = appliance;
    if (command.do === 'power') return entities.power?.startsWith('switch.') ? ['switch', 'toggle', { entity_id: entities.power }] : undefined;
    if (command.do === 'choose' || command.do === 'refresh') return undefined;
    const id = entities[command.do] ?? bothInOne(hass, appliance, command.do);
    return id?.startsWith('button.') ? ['button', 'press', { entity_id: id }] : undefined;
  },
  choices: () => [],
  accepts: () => true,
  facts: () => [],
};

/** One button for both does the other thing in another state: it is Pause only while the machine runs, and Start only while it surely doesn't. */
function bothInOne(hass: Hass, appliance: Appliance, does: 'start' | 'pause' | 'stop') {
  const s = general.read(hass, appliance);
  const rests = s.paused || !(s.running || s.scheduled || s.attention || s.error || s.off || s.offline || s.says);
  return (does === 'pause' && s.running) || (does === 'start' && rests) ? appliance.entities?.start_pause : undefined;
}
