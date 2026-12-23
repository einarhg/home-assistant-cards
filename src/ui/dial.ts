// Thermostat dials: what a thermostat reports, the colour of a room temperature, and drawing the ring.
// Angles are in degrees, clockwise from 12 o'clock.

import { clamp, oneDecimal } from '../core/num.ts';
import { esc } from '../core/text.ts';
import { stateObj } from '../core/ha.ts';
import type { HassStates, ServiceData } from '../core/ha.ts';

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

/** A point on a circle (centre cx, cy and radius r) at angle `deg`, as [x, y]. */
export const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
};

/** SVG path data for an arc from angle `from` to angle `to`. */
export const arcPath = (cx: number, cy: number, r: number, from: number, to: number) => {
  const [x0, y0] = polar(cx, cy, r, from);
  const [x1, y1] = polar(cx, cy, r, to);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};

// Colour scale: blue up to 14°, green at 19°, yellow at 22°, orange at 25°, red from 29°.
const SCALE = [
  [14, '#4da3ff'],
  [19, '#4de0c0'],
  [22, '#ffd166'],
  [25, '#ff8a4c'],
  [29, '#ff4d4d'],
] as const;
const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/** Colour for a room temperature (°C), blended between the steps of the scale; grey when there is none. */
export function tempColor(t?: number | null) {
  if (t == null) return '#8892a6';
  if (t <= SCALE[0][0]) return SCALE[0][1];
  for (let i = 1; i < SCALE.length; i++) {
    if (t <= SCALE[i]![0]) {
      const [t0, c0] = SCALE[i - 1]!;
      const [t1, c1] = SCALE[i]!;
      const f = (t - t0) / (t1 - t0);
      const a = rgb(c0);
      const b = rgb(c1);
      const mix = (k: 0 | 1 | 2) => Math.round(a[k] + (b[k] - a[k]) * f);
      return `rgb(${mix(0)},${mix(1)},${mix(2)})`;
    }
  }
  return SCALE[SCALE.length - 1]![1];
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

export const dialAngle = (t: number, arc = 130) => arc * clamp((t - 20) / 10, -1, 1);

/** All dials use a centre of (100,100) in SVG coordinates, including the cropped Fancy dial. */
interface DialDrag {
  dot: Element | null;
  lock(active: boolean): void;
  arc?: number;
  radius?: number;
}

export function dragDial(
  ev: PointerEvent, ring: SVGElement, targets: ThermostatTargets, id: string,
  { dot, lock, arc = 130, radius = 96 }: DialDrag,
) {
  const svg = ring.ownerSVGElement;
  const attrs = targets.attrs(id);
  const matrix = svg?.getScreenCTM();
  if (!svg || !attrs || !dot || !matrix || ev.isPrimary === false || ev.button !== 0) return;
  const inverse = matrix.inverse();
  const point = (e: PointerEvent) => new DOMPoint(e.clientX, e.clientY).matrixTransform(inverse);
  const label = svg.querySelector('.tg') || svg.querySelectorAll('text')[1];
  const cell = svg.closest('.dc,.cell');
  let target: number | null | undefined;
  const show = (e: PointerEvent) => {
    if (e.pointerId !== ev.pointerId) return;
    const { x, y } = point(e);
    const angle = Math.atan2(x - 100, 100 - y) * 180 / Math.PI;
    target = targetTemperature(attrs, 20 + angle * 10 / arc, true);
    if (target == null) return;
    const [cx, cy] = polar(100, 100, radius, dialAngle(target, arc));
    dot.setAttribute('cx', cx.toFixed(1));
    dot.setAttribute('cy', cy.toFixed(1));
    dot.setAttribute('r', radius === 96 ? '10' : '9');
    if (label) label.textContent = 'target ' + oneDecimal(target) + '°';
  };
  const end = (e: PointerEvent) => {
    if (e.pointerId !== ev.pointerId) return;
    ring.removeEventListener('pointermove', show);
    ring.removeEventListener('pointerup', end);
    ring.removeEventListener('pointercancel', end);
    ring.removeEventListener('lostpointercapture', end);
    cell?.classList.remove('drag');
    lock(false);
    if (!ring.isConnected) return;
    if (e.type === 'pointerup') show(e);
    const from = targets.get(id) ?? parseFloat(String(attrs.temperature));
    if (e.type === 'pointerup' && target != null && target !== from) targets.set(id, target);
    else targets.card.redraw();
  };
  ev.preventDefault();
  try {
    ring.setPointerCapture(ev.pointerId);
  } catch { /* synthetic event */ }
  lock(true);
  cell?.classList.add('drag');
  ring.addEventListener('pointermove', show);
  ring.addEventListener('pointerup', end);
  ring.addEventListener('pointercancel', end);
  ring.addEventListener('lostpointercapture', end);
  show(ev);
}


/** Shared room dial. The wall panel crops the space below the ring. */
export function dialSvg(t: ReturnType<typeof readThermostat>, entity?: string, large = false) {
  const DIAL_FROM = -130;
  const DIAL_TO = 130;
  let ticks = '';
  for (let deg = 10; deg <= 30; deg += 2) {
    const a = dialAngle(deg);
    const p1 = polar(100, 100, 86, a);
    const p2 = polar(100, 100, deg % 10 == 0 ? 74 : 79, a);
    ticks += `<line x1="${p1[0].toFixed(1)}" y1="${p1[1].toFixed(1)}" x2="${p2[0].toFixed(1)}" y2="${p2[1].toFixed(1)}" stroke="#fff" stroke-width="${deg % 10 == 0 ? 2.2 : 1.3}" opacity=".35"/>`;
  }
  const dot = polar(100, 100, 96, dialAngle(t.target ?? 10));
  const end = t.current != null ? Math.max(dialAngle(t.current), -129) : -129;
  const ring = arcPath(100, 100, 96, DIAL_FROM, DIAL_TO);
  return `<svg viewBox="${large ? '-12 -12 224 204' : '0 0 200 200'}">
    ${t.heating ? `<circle class="halo${large ? ' th' : ''}" cx="100" cy="100" r="92" fill="${t.color}" opacity=".2"/>` : ''}
    <path d="${ring}" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity=".14"/>
    ${t.current != null ? `<path d="${arcPath(100, 100, 96, DIAL_FROM, end)}" fill="none" stroke="${t.color}" stroke-width="13" stroke-linecap="round" style="filter:drop-shadow(0 0 6px ${t.color})"/>` : ''}
    ${ticks}${t.target != null ? `<circle class="mk" cx="${dot[0].toFixed(1)}" cy="${dot[1].toFixed(1)}" r="8" fill="#fff" stroke="${t.color}" stroke-width="4"/>` : ''}
    <text x="100" y="112" text-anchor="middle" font-size="${large ? 50 : 46}" font-weight="200" fill="#fff">${t.current == null ? '–' : oneDecimal(t.current)}<tspan font-size="20" dy="-17">°</tspan></text>
    <text class="tg" x="100" y="136" text-anchor="middle" font-size="15" fill="#fff" opacity=".75">${t.off ? 'OFF' : t.target != null ? 'target ' + oneDecimal(t.target) + '°' : ''}</text>
    <path class="hit" data-e="${esc(entity)}" d="${ring}" fill="none" stroke="transparent" stroke-width="36" stroke-linecap="round" pointer-events="stroke"/>
    </svg>`;
}
