// Thermostats: what they report, and setting their target. Any climate entity works.

import { isMissing, stateObj } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import type { Word } from '../../core/languages.ts';
import { clamp, oneDecimal } from '../../core/num.ts';
import type { Change } from '../../core/pending.ts';
import { say } from '../../core/say.ts';
import { humanize } from '../../core/text.ts';
import { celsius } from '../../core/units.ts';
import type { Units } from '../../core/units.ts';
import type { Home } from '../../home/home.ts';
import { tempColor } from '../../ui/colors.ts';
import type { Call } from '../facts.ts';
import type { CardHost } from '../../ui/host.ts';

/** The temperatures on a dial, and what a thermostat that doesn't say gets. */
export interface DialScale { low: number; high: number; tick: number; major: number; step: number; min: number; max: number }
const SCALES: Record<Units['temperature'], DialScale> = {
  '°C': { low: 10, high: 30, tick: 2, major: 10, step: 0.5, min: 7, max: 35 },
  '°F': { low: 50, high: 86, tick: 3, major: 18, step: 1, min: 45, max: 95 },
};
export const dialScale = ({ temperature }: Pick<Units, 'temperature'>) => SCALES[temperature];

type ThermostatAttributes = Readonly<Record<string, unknown>>;
const degrees = (value: unknown) => {
  const t = parseFloat(String(value));
  return Number.isFinite(t) ? t : null;
};

/** What a thermostat aims for: one temperature, or both ends of a range. */
export type Target = number | readonly [low: number, high: number];
export const targetEnds = (target: Target | null): readonly number[] => (target == null ? [] : typeof target === 'number' ? [target] : target);
/** "21.5°", "20.0–23.0°" for a range, or "–" when it aims for nothing. */
export const targetText = (target: Target | null) => (target == null ? '–' : `${targetEnds(target).map(oneDecimal).join('–')}°`);
export const sameTarget = (a: Target | null, b: Target | null) => {
  const [these, those] = [targetEnds(a), targetEnds(b)];
  return these.length === those.length && these.every((t, i) => Math.abs(t - those[i]!) < 0.001);
};
/** The target a thermostat reports. One that is off often has none. */
export function targetOf(attrs: ThermostatAttributes = {}): Target | null {
  const [low, high] = [degrees(attrs.target_temp_low), degrees(attrs.target_temp_high)];
  return degrees(attrs.temperature) ?? (low != null && high != null ? [low, high] : null);
}

/** Home Assistant's own modes. A brand may add others. */
const MODES: Readonly<Record<string, Word | undefined>> = {
  off: 'Off', heat: 'Heat', cool: 'Cool', heat_cool: 'Heat/cool', auto: 'Auto', dry: 'Dry [mode]', fan_only: 'Fan',
};
/** A mode in words: "heat_cool" is "Heat/cool". */
export const modeName = (mode: string) => (MODES[mode] ? say(MODES[mode]) : humanize(mode));
export const modeCall = (id: string, mode: string): Call => ['climate', 'set_hvac_mode', { entity_id: id, hvac_mode: mode }];
/** How it will be after such a command. */
export const modeAfter = ([, service, data]: Call): Change[] => (service === 'set_hvac_mode' && typeof data.entity_id === 'string'
  ? [{ id: data.entity_id, state: String(data.hvac_mode), ...(data.hvac_mode === 'off' && { attributes: { hvac_action: 'off' } }) }] : []);
const targetCall = (id: string, target: Target): Call => ['climate', 'set_temperature', {
  entity_id: id, ...(typeof target === 'number' ? { temperature: target } : { target_temp_low: target[0], target_temp_high: target[1] }),
}];
/** What it says it is doing (`hvac_action`), in a word. "off" in another mode than off means that it rests. */
const DOING: Readonly<Record<string, Word | undefined>> = {
  heating: 'Heating', preheating: 'Heating', cooling: 'Cooling', drying: 'Drying', fan: 'Fan', defrosting: 'Defrosting', idle: 'Idle', off: 'Idle',
};
const HEATS = ['heating', 'preheating'];
export type Doing = 'heating' | 'cooling';
/** Whether it heats or cools, as far as it says so. */
export const doingOf = ({ hvac_action: action }: ThermostatAttributes = {}): Doing | null =>
  (HEATS.includes(String(action)) ? 'heating' : action === 'cooling' ? 'cooling' : null);

/** Everything a card shows of a thermostat, in the home's unit. `pending`: a target just set here. */
export function readThermostat(
  hass: HassStates | undefined, id: string | undefined, { units, climateModes }: Pick<Home, 'units' | 'climateModes'>, pending?: Target | null,
) {
  const st = stateObj(hass, id);
  const a = st?.attributes ?? {};
  const mode = st?.state ?? 'unavailable';
  const doing = DOING[String(a.hvac_action)], does = doingOf(a);
  const current = degrees(a.current_temperature);
  return {
    current,
    target: pending ?? targetOf(a),
    mode,
    /** The modes it has that get a button in this home. */
    modes: (Array.isArray(a.hvac_modes) ? a.hvac_modes : []).filter((m: unknown): m is string => typeof m === 'string' && climateModes.includes(m)),
    /** One that doesn't say what it is doing gets its mode: "Idle" would be a guess. */
    word: isMissing(mode) ? say('Offline') : mode === 'off' ? say('Off') : doing ? say(doing) : modeName(mode),
    heating: does === 'heating',
    cooling: does === 'cooling',
    /** Off, or not there. */
    off: isMissing(mode) || mode === 'off',
    color: tempColor(current == null ? null : celsius(current, units)),
    scale: dialScale(units),
  };
}

const stepOf = (attrs: ThermostatAttributes, scale: DialScale) => Number(attrs.target_temp_step) > 0 ? Number(attrs.target_temp_step) : scale.step;

/** Apply the device's step and limits. Only the ring is restricted to what it shows. */
export function targetTemperature(attrs: ThermostatAttributes, value: number, scale: DialScale, ring = false) {
  const step = stepOf(attrs, scale);
  const min = Math.max(Number(attrs.min_temp ?? scale.min), ring ? scale.low : -Infinity);
  const max = Math.min(Number(attrs.max_temp ?? scale.max), ring ? scale.high : Infinity);
  if (min > max || !Number.isFinite(value)) return null;
  const t = clamp(Math.round(value / step) * step, min, max);
  return Number.isFinite(t) ? Number(t.toFixed(4)) : null;
}

/** A target some degrees warmer or cooler. A range keeps its width, and stops when one end is at the limit. */
function moved(attrs: ThermostatAttributes, from: Target, by: number, scale: DialScale): Target | null {
  if (typeof from === 'number') return targetTemperature(attrs, from + by, scale);
  const [low, high] = from;
  const first = by > 0 ? high : low;
  const end = targetTemperature(attrs, first + by, scale);
  if (end == null) return null;
  return [Number((low + end - first).toFixed(4)), Number((high + end - first).toFixed(4))];
}

type ThermostatHost = Pick<CardHost, 'home' | 'hass' | 'isConnected' | 'redraw' | 'call'>;
interface PendingTarget {
  value: Target;
  sent: boolean;
  send(): void;
  timer?: ReturnType<typeof setTimeout>;
}

/** Targets on their way. Rapid taps on a thermostat become one command, and a drag replaces its taps. */
export class ThermostatTargets {
  card: ThermostatHost;
  pending: Map<string, PendingTarget>;

  constructor(card: ThermostatHost) {
    this.card = card;
    this.pending = new Map();
  }

  /** The card shows other thermostats now: drops taps not sent yet. */
  cancel() {
    for (const item of this.pending.values()) clearTimeout(item.timer);
    this.pending.clear();
  }

  /** The card leaves the page: sends taps still waiting for more, so a target it showed isn't lost. */
  flush() {
    for (const item of this.pending.values()) if (!item.sent) item.send();
  }

  get scale() { return dialScale(this.card.home.units); }

  attrs(id: string) {
    return stateObj(this.card.hass, id)?.attributes;
  }

  /** The target just set here, until the thermostat reports it. */
  get(id: string) {
    const item = this.pending.get(id);
    if (!item) return null;
    if (item.sent && sameTarget(targetOf(this.attrs(id)), item.value)) {
      clearTimeout(item.timer);
      this.pending.delete(id);
      return null;
    }
    return item.value;
  }

  step(id: string, direction: number) {
    const attrs = this.attrs(id);
    const from = this.get(id) ?? targetOf(attrs);
    if (!attrs || from == null) return;
    const { scale } = this;
    const value = moved(attrs, from, direction * stepOf(attrs, scale), scale);
    if (value != null && !sameTarget(value, from)) this.set(id, value, 400);
  }

  set(id: string, value: Target, delay = 0) {
    clearTimeout(this.pending.get(id)?.timer);
    const send = async () => {
      clearTimeout(item.timer);
      item.sent = true;
      item.timer = setTimeout(() => {
        this.pending.delete(id);
        if (this.card.isConnected) this.card.redraw();
      }, 5000);
      const accepted = await this.card.call(...targetCall(id, value));
      if (!accepted && this.pending.get(id) === item) {
        clearTimeout(item.timer);
        this.pending.delete(id);
        if (this.card.isConnected) this.card.redraw();
      }
    };
    const item: PendingTarget = { value, sent: false, send };
    this.pending.set(id, item);
    if (delay) item.timer = setTimeout(send, delay);
    else send();
    this.card.redraw();
  }
}
