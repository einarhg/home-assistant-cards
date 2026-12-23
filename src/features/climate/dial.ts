// Thermostat dials: drawing the ring, and dragging its target. Angles are in degrees, clockwise from 12 o'clock.

import { clamp, oneDecimal } from '../../core/num.ts';
import { esc } from '../../core/text.ts';
import { targetTemperature } from '../../devices/climate/thermostat.ts';
import type { DialScale, ThermostatTargets, readThermostat } from '../../devices/climate/thermostat.ts';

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

/** Where a temperature is on a ring that spans `arc` degrees to both sides of the top. */
export const dialAngle = (t: number, { low, high }: DialScale, arc = 130) => arc * clamp((2 * t - low - high) / (high - low), -1, 1);
/** Lines at every few degrees: their angle, and whether it is a longer one. */
export const dialTicks = (scale: DialScale, arc = 130) => {
  const ticks: { angle: number; major: boolean }[] = [];
  for (let t = scale.low; t <= scale.high; t += scale.tick) ticks.push({ angle: dialAngle(t, scale, arc), major: (t - scale.low) % scale.major === 0 });
  return ticks;
};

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
  const { scale } = targets;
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
    target = targetTemperature(attrs, (scale.low + scale.high) / 2 + angle * (scale.high - scale.low) / 2 / arc, scale, true);
    if (target == null) return;
    const [cx, cy] = polar(100, 100, radius, dialAngle(target, scale, arc));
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
  const { scale } = t;
  for (const { angle, major } of dialTicks(scale)) {
    const p1 = polar(100, 100, 86, angle);
    const p2 = polar(100, 100, major ? 74 : 79, angle);
    ticks += `<line x1="${p1[0].toFixed(1)}" y1="${p1[1].toFixed(1)}" x2="${p2[0].toFixed(1)}" y2="${p2[1].toFixed(1)}" stroke="#fff" stroke-width="${major ? 2.2 : 1.3}" opacity=".35"/>`;
  }
  const dot = polar(100, 100, 96, dialAngle(t.target ?? scale.low, scale));
  const end = t.current != null ? Math.max(dialAngle(t.current, scale), -129) : -129;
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
