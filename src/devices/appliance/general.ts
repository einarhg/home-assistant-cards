// Any appliance that says what it is doing: a sensor with a state in words, a switch or sensor that is on while it
// runs, or only the power it uses.

import { attrOf, isMissing, numberOf, stateObj, stateOf } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';
import { humanize } from '../../core/text.ts';
import type { ApplianceModule, Hass } from './types.ts';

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

/** The words appliances use, whatever their brand. The first that fits counts. */
const WORDS = [
  ['error', /error|fault|fail|alarm/],
  ['paused', /pause|interrupt/],
  ['scheduled', /delay|schedul|waiting to start|program_?waiting/],
  ['attention', /action|attention|required/],
  ['finished', /finish|complete|done|^end/],
  ['off', /^off|idle|stop|inactive|standby|not_?running|power_?off/],
  ['ready', /ready|^on$/],
  ['running', /run|wash|dry|rins|spin|clean|soak|heat|cool|in_?use|active|progress/],
] as const;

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
  // It can't tell a washer from a lamp: the setup asks which device is an appliance.
  fits: ({ entities }) => (entities.some((e) => /operation_state|machine_state|job_state|run_state|_status$/.test(e.id) && e.id.startsWith('sensor.')) ? 1 : 0),

  read(hass, appliance) {
    const { entity, entities = {}, running_watts: watts = 5 } = appliance;
    const raw = stateOf(hass, entity);
    const unit = attrOf(hass, entity, 'unit_of_measurement');
    const offline = isMissing(raw);
    let word: string | undefined;
    if (!offline) {
      if (unit === 'W' || unit === 'kW') word = Number(raw) * (unit === 'kW' ? 1000 : 1) > watts ? 'running' : 'off';
      else if (/^(?:binary_sensor|switch)\./.test(entity)) word = raw === 'on' ? 'running' : 'off';
      else word = WORDS.find(([, words]) => words.test(raw.toLowerCase()))?.[0];
    }
    const running = word === 'running';
    const program = stateOf(hass, entities.program);
    return {
      running, offline,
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
