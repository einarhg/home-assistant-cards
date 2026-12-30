// What a home lets its cards set on a device that is of no kind: a switch, a number within its bounds, or one of its choices. Only what the settings
// name under `controls`, and never a lock or an alarm system: those have Home Assistant's own dialog.

import { attrOf, isMissing, stateObj, stateOf } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';
import { numberText, say } from '../../core/say.ts';
import { humanize } from '../../core/text.ts';
import type { Call } from '../facts.ts';
import type { Hass, Other } from './types.ts';

interface Named { id: string; name: string; entity: string; offline: boolean; says: string }
export type Control = Named & (
  | { is: 'switch'; on: boolean }
  /** `down` and `up`: what a tap would make it, or nothing at its end. */
  | { is: 'number'; down?: string | undefined; up?: string | undefined }
  | { is: 'choice'; value: string; options: string[] });
/** The state of an entity, or what somebody has just set it to. */
type State = (id: string) => string;

const domainOf = (id: string) => id.split('.')[0]!;
/** From one end to the other in no more taps than this. */
const TAPS = 20;
const digits = (step: number) => (String(step).split('.')[1] ?? '').length;

/** The bounds of a number, and how far one tap goes: a whole number of its own steps. */
function boundsOf(hass: Hass, id: string) {
  const { min, max, step } = stateObj(hass, id)?.attributes ?? {};
  const [lo, hi, own] = [Number(min ?? 0), Number(max ?? 100), Number(step) || 1];
  return { lo, hi, own, tap: own * Math.max(1, Math.ceil((hi - lo) / own / TAPS)) };
}

function read(hass: Hass, id: string, entity: string, state: State): Control {
  // Whether it is away only Home Assistant knows, whatever somebody has just set.
  const domain = domainOf(entity), offline = isMissing(stateOf(hass, entity)), now = state(entity);
  const named = { id, name: humanize(id), entity, offline };
  if (/switch$|^input_boolean$/.test(domain)) return { ...named, is: 'switch', on: now === 'on', says: say(offline ? 'Offline' : now === 'on' ? 'On' : 'Off') };
  if (/select$/.test(domain)) {
    const options = attrOf(hass, entity, 'options');
    return { ...named, is: 'choice', value: now, options: Array.isArray(options) ? options.map(String) : [], says: offline ? say('Offline') : humanize(now) };
  }
  const { lo, hi, own, tap } = boundsOf(hass, entity), value = parseFloat(now), unit = String(attrOf(hass, entity, 'unit_of_measurement') ?? '');
  const places = Math.max(digits(own), digits(lo));
  // The highest value may not be a whole number of steps from the lowest.
  const last = lo + Math.floor((hi - lo) / own + 1e-9) * own;
  /** A value of its own steps in that direction, or nothing at its end. */
  const to = (next: number) => {
    const at = clamp(lo + Math.round((next - lo) / own) * own, lo, last);
    return !offline && (next > value ? at > value : at < value) ? at.toFixed(places) : undefined;
  };
  const says = () => `${numberText(Number(value.toFixed(places)))}${/^[%°]/.test(unit) ? '' : ' '}${unit}`.trim();
  return { ...named, is: 'number', down: to(value - tap), up: to(value + tap), says: offline || !Number.isFinite(value) ? say('Offline') : says() };
}

/** What can be set, in the order of the settings. */
export const controlsOf = (hass: Hass, { controls = {} }: Other, state: State = (id) => stateOf(hass, id)) =>
  Object.entries(controls).map(([id, entity]) => read(hass, id, entity, state));

/** The call that sets one, or nothing when it can't be that. */
export function setCall(hass: Hass, { controls = {} }: Other, id: string, to: string): Call | undefined {
  const entity = controls[id], domain = entity && domainOf(entity);
  if (!entity || !domain || isMissing(stateOf(hass, entity))) return undefined;
  if (/switch$|^input_boolean$/.test(domain)) return to === 'on' || to === 'off' ? [domain, `turn_${to}`, { entity_id: entity }] : undefined;
  if (/select$/.test(domain)) {
    const options = attrOf(hass, entity, 'options');
    return Array.isArray(options) && options.includes(to) ? [domain, 'select_option', { entity_id: entity, option: to }] : undefined;
  }
  if (domain !== 'number' && domain !== 'input_number') return undefined;
  const { lo, hi, own } = boundsOf(hass, entity), value = Number(to), steps = (value - lo) / own;
  if (!to.trim() || !(own > 0) || !Number.isFinite(steps) || Math.abs(steps - Math.round(steps)) > 1e-7) return undefined;
  return to !== '' && value >= lo && value <= hi ? [domain, 'set_value', { entity_id: entity, value }] : undefined;
}
