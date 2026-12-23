// Any appliance that says what it is doing: a sensor with a state in words, a switch or sensor that is on while it
// runs, or only the power it uses.

import { attrOf, isMissing, numberOf, stateObj, stateOf } from '../../core/ha.ts';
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
  ['off', /^off|idle|stop|inactive|stand ?by|not ?running|power ?off/],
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

export const general: ApplianceModule = {
  kind: 'appliance',
  id: 'general',
  name: 'Any appliance with a state or a power sensor',
  roles: {
    time_left: { domain: 'sensor', ends: /(?:remaining|time_left|left_time|finish_at|completion_time)(?:_time)?$/, about: 'Time left, or when it finishes' },
    progress: { domain: 'sensor', ends: /progress$/, about: 'How far it is, in percent' },
    program: { domain: 'sensor', ends: /program$/, about: 'The program' },
    start: { domain: 'button', ends: /start$/, about: 'Starts it' },
    pause: { domain: 'button', ends: /pause$/, about: 'Pauses it' },
    stop: { domain: 'button', ends: /(?:stop|abort|cancel)$/, about: 'Stops it' },
    power: { domain: 'switch', ends: /power$/, about: 'Turns it on and off' },
  },
  // A printer and a router have a status too: that alone counts only for a device that says what it is.
  fits: (device) => (device.entities.some((e) => STATES.some((ends) => isCalled(e, ends)) || (typeOf(device) && isCalled(e, STATUS))) ? 1 : 0),

  read(hass, appliance) {
    const { entity, entities = {}, running_watts: watts = 5 } = appliance;
    const raw = stateOf(hass, entity);
    const unit = attrOf(hass, entity, 'unit_of_measurement');
    let word: typeof WORDS[number][0] | undefined;
    if (isMissing(raw)) word = 'offline';
    else {
      if (unit === 'W' || unit === 'kW') word = Number(raw) * (unit === 'kW' ? 1000 : 1) > watts ? 'running' : 'off';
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

  call(_hass, { entities = {} }, command) {
    if (command.do === 'power') return entities.power ? ['switch', 'toggle', { entity_id: entities.power }] : undefined;
    if (command.do === 'choose' || command.do === 'refresh') return undefined;
    const id = entities[command.do];
    return id ? ['button', 'press', { entity_id: id }] : undefined;
  },
  choices: () => [],
  accepts: () => true,
  facts: () => [],
};
