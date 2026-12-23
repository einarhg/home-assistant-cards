// Thermostats: what they report, and setting their target. Any climate entity works.

import { stateObj } from '../../core/ha.ts';
import type { HassStates, ServiceData } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';
import { humanize } from '../../core/text.ts';
import { celsius } from '../../core/units.ts';
import type { Units } from '../../core/units.ts';
import { tempColor } from '../../ui/colors.ts';

/** The temperatures on a dial, and what a thermostat that doesn't say gets. */
export interface DialScale { low: number; high: number; tick: number; major: number; step: number; min: number; max: number }
const SCALES: Record<Units['temperature'], DialScale> = {
  '°C': { low: 10, high: 30, tick: 2, major: 10, step: 0.5, min: 7, max: 35 },
  '°F': { low: 50, high: 86, tick: 3, major: 18, step: 1, min: 45, max: 95 },
};
export const dialScale = ({ temperature }: Pick<Units, 'temperature'>) => SCALES[temperature];

/** What a dial shows for a climate entity: temperatures in the home's unit or null, heating, and off (or missing). */
export function readThermostat(hass: HassStates | undefined, id: string | undefined, units: Pick<Units, 'temperature'>, pending?: number | null) {
  const st = stateObj(hass, id);
  const a = st?.attributes || {};
  const current = a.current_temperature != null ? parseFloat(String(a.current_temperature)) : null;
  return {
    current,
    target: pending ?? (a.temperature != null ? parseFloat(String(a.temperature)) : null),
    heating: a.hvac_action === 'heating',
    off: !st || st.state === 'off' || st.state === 'unavailable',
    color: tempColor(current == null ? null : celsius(current, units)),
    scale: dialScale(units),
  };
}

/** A mode in words: "heat_cool" is "Heat/cool". */
export const modeName = (mode: string) => ({ heat_cool: 'Heat/cool', fan_only: 'Fan' })[mode] ?? humanize(mode);

type ThermostatAttributes = Readonly<Record<string, unknown>>;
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

/** Coalesce rapid taps per entity. A drag supersedes taps on the same thermostat only. */
interface ThermostatHost {
  readonly home: { units: Pick<Units, 'temperature'> };
  hass?: HassStates | undefined;
  isConnected: boolean;
  redraw(): void;
  call(domain: string, service: string, data: ServiceData): PromiseLike<boolean>;
}
interface PendingTarget {
  value: number;
  sent: boolean;
  send(): void;
  timer?: ReturnType<typeof setTimeout>;
}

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

  get(id: string) {
    const item = this.pending.get(id);
    if (!item) return null;
    if (item.sent && Math.abs(parseFloat(String(this.attrs(id)?.temperature)) - item.value) < 0.001) {
      clearTimeout(item.timer);
      this.pending.delete(id);
      return null;
    }
    return item.value;
  }

  step(id: string, direction: number) {
    const attrs = this.attrs(id);
    if (!attrs) return;
    const from = this.get(id) ?? parseFloat(String(attrs.temperature));
    const { scale } = this;
    const value = targetTemperature(attrs, from + direction * stepOf(attrs, scale), scale);
    if (value != null && value !== from) this.set(id, value, 400);
  }

  set(id: string, value: number, delay = 0) {
    clearTimeout(this.pending.get(id)?.timer);
    const send = async () => {
      clearTimeout(item.timer);
      item.sent = true;
      item.timer = setTimeout(() => {
        this.pending.delete(id);
        if (this.card.isConnected) this.card.redraw();
      }, 5000);
      const accepted = await this.card.call('climate', 'set_temperature', { entity_id: id, temperature: value });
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
