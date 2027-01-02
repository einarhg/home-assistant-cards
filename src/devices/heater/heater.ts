// Metered heaters can require a physical reset. Only a reported off state establishes an interruption.
import { DEFAULTS } from '../../home/defaults.ts';
import { stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import type { Sample } from '../../core/history.ts';
import { powerSample, powerText } from '../../core/power.ts';
import { say } from '../../core/say.ts';
import { MINUTE } from '../../core/time.ts';
import type { Device } from '../../home/home.ts';
import { phaseNow, phaseText } from './phase.ts';

type Heater = Device<'heater'>;
export const heaterIcon = ({ entity, icon }: Pick<Heater, 'entity' | 'icon'>) =>
  icon ?? (entity.startsWith('water_heater.') ? 'mdi:water-boiler' : 'mdi:hot-tub');

/** It is heating above so many watts. */
export const threshold = ({ heating_watts: watts }: Pick<Heater, 'heating_watts'>) => watts ?? DEFAULTS.heatingWatts;

interface Meter {
  at: number;
  relay?: string;
  off?: number | undefined;
  check?: boolean;
  low?: number | undefined;
  active?: number | undefined;
  high?: number | undefined;
  last?: number | undefined;
}

/** No draw for this long asks for a look at the device. */
const NO_DRAW = 10 * MINUTE;

const meters = new WeakMap<Heater, Meter>();
const isIdle = (h: Heater, w: number) => w <= (h.no_load_watts ?? 0);
/**
 * How long a reading counts. Home Assistant only tells a browser about changes. A draw is never quite still, so silence there is
 * lost contact, but no draw is the same number for hours. Lost contact is then only known from `unavailable`.
 */
export const lifetime = (h: Heater, w: number) => (isIdle(h, w) ? Infinity : (h.report_minutes ?? DEFAULTS.heaterReportMinutes) * MINUTE);

function interrupt(m: Meter) {
  m.high = m.low = m.active = undefined;
}

function relay(m: Meter, state: string, at: number) {
  if (state === m.relay) return;
  if (state === 'off') {
    m.off = at;
    m.check = false;
  }
  if (state === 'on' && m.off != null) {
    m.check = true;
    m.off = undefined;
  }
  m.relay = state;
  interrupt(m);
}

function measure(h: Heater, m: Meter, w: number | null, at: number) {
  if (w == null || !Number.isFinite(w) || w < 0 || !Number.isFinite(at)) return interrupt(m);
  if (at <= m.at) return;
  if (m.low == null && at - m.at > lifetime(h, w)) interrupt(m);
  m.at = at;
  if (m.relay !== 'on') return;
  if (w > threshold(h)) m.high ??= at;
  else {
    if (m.high != null && at - m.high >= MINUTE) m.last = at;
    m.high = undefined;
  }
  if (isIdle(h, w)) {
    m.active = undefined;
    m.low ??= at;
    if (h.no_load_watts != null && at - m.low >= NO_DRAW) m.check = true;
  } else {
    m.low = undefined;
    m.active ??= at;
    if (at - m.active >= 2 * MINUTE) m.check = false;
  }
}

export function restoreHeater(h: Heater, switches: Sample[], watts: Sample[]) {
  const m: Meter = { at: 0 };
  let i = 0;
  for (const sample of watts) {
    while (switches[i] && switches[i]!.at <= sample.at) {
      const s = switches[i++]!;
      relay(m, s.state, s.at);
    }
    measure(h, m, sample.state.trim() ? Number(sample.state) : null, sample.at);
  }
  for (const s of switches.slice(i)) relay(m, s.state, s.at);
  meters.set(h, m);
}

/** Since when it has drawn above the threshold without a break, or undefined when that began before these readings. */
export function highSince(h: Heater, watts: readonly Sample[]) {
  let since: number | undefined;
  for (let i = watts.length - 1; i >= 0; i--) {
    const { at, state } = watts[i]!, next = watts[i + 1];
    if (!(Number(state) > threshold(h)) || next && next.at - at > lifetime(h, Number(state))) return since;
    since = at;
  }
  return undefined;
}

export function readHeater(hass: HassStates | undefined, h: Heater, now = Date.now()) {
  const state = stateOf(hass, h.entity);
  const on = !['off', 'unavailable', 'unknown'].includes(state);
  const w = powerSample(hass, h.power, stateOf(hass, h.power));
  // The automation goes by the power. Without a reading it has nothing to go by, and may not have noticed yet.
  const phase = on && !(h.power && w == null) ? phaseNow(hass, h) : undefined;
  // Between two bursts of heat a tub that is kept warm is still warm.
  const says = phase && { heating: phase.is === 'heating', phase, word: phaseText(h, phase), short: phaseText(h, phase, true),
    hot: phase.is === 'heating' || phase.is === 'in-use' || phase.is === 'keeping' && phase.level === 'use' };
  if (!h.manual_reset) {
    const heating = on && (w ?? 0) > threshold(h);
    return { on, heating, hot: on, ...says };
  }
  const m = meters.get(h) ?? { at: 0 } as Meter;
  meters.set(h, m);
  const s = stateObj(hass, h.power);
  const at = Date.parse(s?.last_reported || s?.last_updated || s?.last_changed || '');
  const changed = Date.parse(stateObj(hass, h.entity)?.last_changed ?? '');
  relay(m, state, changed);
  const idle = w != null && w >= 0 && isIdle(h, w);
  const fresh = idle || w != null && w >= 0 && now - at <= lifetime(h, w) && !(at < changed);
  const conflict = state === 'off' && fresh && w > (h.no_load_watts ?? 0);
  measure(h, m, fresh ? w : null, at);
  // The same number from before the plug came on is still no draw, since then.
  if (idle && on) {
    const from = Math.max(at || 0, changed || 0) || now;
    m.low = Math.max(Math.min(m.low ?? from, from), changed || 0);
  }
  // Nothing at all between two bursts is only news where the home says so.
  const known = fresh && !(idle && h.no_load_watts != null) ? says : undefined;
  const heating = known?.heating ?? (on && fresh && m.high != null && m.at - m.high >= MINUTE);
  const attention = h.no_load_watts != null && on && idle && m.low != null && now - m.low >= NO_DRAW;
  if (attention) m.check = true;
  const check = on && (m.check || attention);
  const word = conflict ? say('Conflicting readings') : state === 'off' ? say('Plug off')
    : !on || (h.power && !fresh) ? say('No readings') : !h.power ? say('Plug on')
    : attention ? say('Check {name}', { name: h.name }) : known ? known.word : heating ? say('Likely heating')
    : m.low != null ? say('No draw') : say('Drawing power');
  const power = fresh && !conflict ? powerText(w) : '';
  return { on, heating, hot: known?.hot ?? heating, phase: known?.phase, attention, check, word, short: known?.short ?? word,
    power, at, last: m.last, low: m.low,
    hint: conflict ? '' : check ? say('Check the reset at the device') : state === 'off' ? say('Reset manually after power returns') : '' };
}
