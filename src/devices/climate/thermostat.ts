// Thermostats: what they report, and setting their target. Any climate entity works.

import { stateObj } from '../../core/ha.ts';
import type { HassStates, ServiceData } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';
import { tempColor } from '../../ui/colors.ts';

/** What a dial shows for a climate entity: temperatures in °C or null, heating, and off (or missing). */
export function readThermostat(hass: HassStates | undefined, id?: string, pending?: number | null) {
  const st = stateObj(hass, id);
  const a = st?.attributes || {};
  const current = a.current_temperature != null ? parseFloat(String(a.current_temperature)) : null;
  return {
    current,
    target: pending ?? (a.temperature != null ? parseFloat(String(a.temperature)) : null),
    heating: a.hvac_action === 'heating',
    off: !st || st.state === 'off' || st.state === 'unavailable',
    color: tempColor(current),
  };
}

type ThermostatAttributes = Readonly<Record<string, unknown>>;
const stepOf = (attrs: ThermostatAttributes) => Number(attrs.target_temp_step) > 0 ? Number(attrs.target_temp_step) : 0.5;

/** Apply the device's step and limits. Only the visible ring is restricted to 10–30. */
export function targetTemperature(attrs: ThermostatAttributes, value: number, ring = false) {
  const step = stepOf(attrs);
  const min = Math.max(Number(attrs.min_temp ?? 7), ring ? 10 : -Infinity);
  const max = Math.min(Number(attrs.max_temp ?? 35), ring ? 30 : Infinity);
  if (min > max || !Number.isFinite(value)) return null;
  const t = clamp(Math.round(value / step) * step, min, max);
  return Number.isFinite(t) ? Number(t.toFixed(4)) : null;
}

/** Coalesce rapid taps per entity. A drag supersedes taps on the same thermostat only. */
interface ThermostatHost {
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
    const step = stepOf(attrs);
    const value = targetTemperature(attrs, from + direction * step);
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
