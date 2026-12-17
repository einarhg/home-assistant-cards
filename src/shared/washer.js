// The Siemens washer (Home Connect Direct, entities laundry_room_siemens_washer_*):
// its entities, names for its program and option codes, what it is doing, and the time left.

import { isMissing, numberOf, stateObj, stateOf } from './ha.js';
import { cap } from './text.js';
import { clamp } from './num.js';
import { ALERT_RED, AMBER, BLUE, GREEN } from './colors.js';

const P = 'laundry_room_siemens_washer_';

/** The washer's entities. Many are unavailable while it is off or when a program doesn't use them. */
export const WASHER = {
  op: `sensor.${P}operation_state`,
  power: `sensor.${P}power_state`,
  powerSwitch: `switch.${P}power`,
  activeProgram: `sensor.${P}active_program`,
  program: `select.${P}selected_program`,
  progress: `sensor.${P}program_progress`,
  remaining: `sensor.${P}remaining_program_time`,
  finished: `binary_sensor.${P}program_finished`,
  temp: `select.${P}washing_temperature`,
  spin: `select.${P}spin_speed`,
  spinNow: `sensor.${P}spin_speed`,
  start: `button.${P}start`,
  pause: `button.${P}pause`,
  abort: `button.${P}abort`,
  count: `sensor.${P}completed_count`,
  errors: [`binary_sensor.${P}fatal_error`, `binary_sensor.${P}pump_error`, `binary_sensor.${P}water_level_high`, `binary_sensor.${P}door_open_alarm`],
};

/** Colours of the clothes drawn in the drum. */
export const CLOTHES = ['#ef6f8e', '#6fa8ef', '#f2c14e', '#8be0a4', '#c28bf2'];

/** On while clean clothes wait in the drum; "Mark emptied" turns it off. */
export const LAUNDRY_WAITING = 'input_boolean.laundry_waiting';

/** The Home Connect Direct config entry. Reloading it refreshes the washer's option lists, which freeze at load. */
export const WASHER_ENTRY = '01M8T2Q9745D93KF5KMN6FPPC6';

const PROGRAM_NAMES = {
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
export const programCode = (p) => String(p || '').replace(/^laundry_?care_washer_program_/i, '');

/** A program as words: "laundrycare_washer_program_cotton_cotton_cotton" is "Cotton"; "–" when there is none. */
export function programName(p) {
  if (isMissing(p)) return '–';
  const code = programCode(p);
  if (PROGRAM_NAMES[code]) return PROGRAM_NAMES[code];
  const parts = code.split('_');
  return cap(parts[parts.length - 1].replace(/(\d+)/g, ' $1').trim());
}

const TEMP_NAMES = { cold: 'Cold', ulcold: 'Cold', ulwarm: 'Warm', ulhot: 'Hot', ulextrahot: 'Extra hot', auto: 'Auto', max: 'Max' };
const SPIN_NAMES = { off: 'No spin', uloff: 'No spin', ullow: 'Low', ulmedium: 'Medium', ulhigh: 'High', rinsehold: 'Rinse hold', auto: 'Auto', max: 'Max' };

/** A temperature option as words: "gc40" is "40°C". */
export function tempName(v) {
  if (isMissing(v)) return '–';
  const m = /^gc(\d{2})$/i.exec(String(v));
  return m ? m[1] + '°C' : TEMP_NAMES[v] || programName(v);
}

/** A spin option as words: "rpm1200" is "1200 rpm". */
export function spinName(v) {
  if (isMissing(v)) return '–';
  const m = /^rpm(\d{3,4})$/i.exec(String(v));
  return m ? m[1] + ' rpm' : SPIN_NAMES[v] || programName(v);
}

/** The operation state as a short code: "run", "pause", "finished", "delayedstart", "actionrequired", "error", … */
export const opCode = (hass, id) =>
  String(stateOf(hass, id))
    .replace(/[^a-z]/gi, '')
    .toLowerCase();

/**
 * What the washer is doing. `ids` names its entities: op, power, powerSwitch, finished, progress.
 * progress is 0–100 (the sensor may report a fraction while running).
 */
export function readWasher(hass, ids) {
  const raw = stateOf(hass, ids.op);
  const op = opCode(hass, ids.op);
  const off = stateOf(hass, ids.power) === 'off' || stateOf(hass, ids.powerSwitch) === 'off';
  const run = op === 'run';
  const pause = op === 'pause';
  const error = op === 'error';
  const finished = op === 'finished' || stateOf(hass, ids.finished) === 'on';
  const waiting = op === 'delayedstart' || op === 'actionrequired';
  const p = numberOf(hass, ids.progress);
  return {
    op,
    off,
    run,
    pause,
    error,
    finished,
    waiting,
    progress: p == null ? 0 : clamp(p <= 1 && run ? 100 * p : p, 0, 100),
    status: error
      ? 'Error'
      : finished
        ? 'Finished'
        : run
          ? 'Washing'
          : pause
            ? 'Paused'
            : waiting
              ? op === 'delayedstart'
                ? 'Delayed start'
                : 'Needs attention'
              : off || isMissing(raw)
                ? 'Off'
                : 'Ready',
  };
}

/** Colour for the washer's state (from readWasher); `idle` when it is doing nothing. */
export const washerColor = (w, idle) => (w.error ? ALERT_RED : w.finished ? GREEN : w.run ? BLUE : w.pause ? AMBER : idle);

/** Seconds left from the "remaining program time" sensor (a duration, h:mm, or a finish time), or null. */
export function secondsLeft(hass, id) {
  const st = stateObj(hass, id);
  if (!st || isMissing(st.state)) return null;
  const v = String(st.state);
  const unit = String((st.attributes && st.attributes.unit_of_measurement) || '').toLowerCase();
  let sec = NaN;
  const hms = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(v);
  if (hms) sec = 3600 * +hms[1] + 60 * +hms[2] + +(hms[3] || 0);
  else if (/^-?\d+(\.\d+)?$/.test(v)) sec = parseFloat(v) * (unit === 'h' ? 3600 : unit === 'min' ? 60 : unit === 'd' ? 86400 : unit === 'ms' ? 0.001 : 1);
  else {
    const t = Date.parse(v);
    if (Number.isFinite(t)) sec = (t - Date.now()) / 1e3;
  }
  return Number.isFinite(sec) && sec > 0 ? sec : null;
}

/** Time left as words: "1h 05m" or "25 min"; null when unknown. */
export function timeLeft(sec) {
  if (sec == null) return null;
  const min = Math.max(1, Math.round(sec / 60));
  const h = Math.floor(min / 60);
  return h ? `${h}h ${String(min % 60).padStart(2, '0')}m` : `${min} min`;
}

/** Time left for the washer's display: "1:05" or "25m". */
export function displayTime(sec) {
  const min = Math.max(1, Math.round(sec / 60));
  return min >= 60 ? `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}` : `${min}m`;
}
