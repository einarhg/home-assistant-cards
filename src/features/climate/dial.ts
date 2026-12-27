// Thermostat dials: drawing the ring, and dragging its target. Angles are in degrees, clockwise from 12 o'clock.

import { clamp, oneDecimal } from '../../core/num.ts';
import { say } from '../../core/say.ts';
import { sameTarget, targetEnds, targetOf, targetTemperature, targetText } from '../../devices/climate/thermostat.ts';
import type { DialScale, Target, ThermostatTargets, readThermostat } from '../../devices/climate/thermostat.ts';
import { BLUE } from '../../ui/colors.ts';
import { attributes, html, live, svg } from '../../ui/html.ts';

type Reading = ReturnType<typeof readThermostat>;
type Angle = number;

/** The ring is a circle round this point of the drawing, open at the bottom: it spans ARC degrees to both sides of the top. */
const MIDDLE = 100;
const RADIUS = 96;
const ARC = 130;
/** At least a dot of the ring shows, also on the coldest day. */
const LEAST = 1 - ARC;

/** A point at angle `deg`, `r` from the middle. */
const polar = (r: number, deg: Angle, digits = 1): [x: string, y: string] => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [(MIDDLE + r * Math.cos(a)).toFixed(digits), (MIDDLE + r * Math.sin(a)).toFixed(digits)];
};

/** SVG path data for a piece of the ring. */
const arcPath = (from: Angle, to: Angle) =>
  `M${polar(RADIUS, from, 2).join(' ')} A${RADIUS} ${RADIUS} 0 ${to - from > 180 ? 1 : 0} 1 ${polar(RADIUS, to, 2).join(' ')}`;

/** Where a temperature is on the ring. */
export const dialAngle = (t: number, { low, high }: DialScale): Angle => ARC * clamp((2 * t - low - high) / (high - low), -1, 1);
/** Lines at every few degrees: their angle, and whether it is a longer one. */
export const dialTicks = (scale: DialScale) => {
  const ticks: { angle: Angle; major: boolean }[] = [];
  for (let t = scale.low; t <= scale.high; t += scale.tick) ticks.push({ angle: dialAngle(t, scale), major: (t - scale.low) % scale.major === 0 });
  return ticks;
};

/** The line under the temperature. */
const caption = (target: Target | null) =>
  (target == null ? '' : typeof target === 'number' ? say('target {target}', { target: targetText(target) }) : targetText(target));

/** Drags the target along the ring until it is let go. Of a range, the end nearest to the finger moves. `lock` holds redraws back. */
export function dragDial(ev: PointerEvent, ring: SVGElement, targets: ThermostatTargets, id: string, lock: (active: boolean) => void) {
  const svg = ring.ownerSVGElement;
  const attrs = targets.attrs(id);
  const { scale } = targets;
  const matrix = svg?.getScreenCTM();
  const from = targets.get(id) ?? targetOf(attrs);
  if (!svg || !attrs || !matrix || from == null || ev.isPrimary === false || ev.button !== 0) return;
  const inverse = matrix.inverse();
  const cell = svg.closest('.dc,.cell');
  let target = from;
  let end: 0 | 1 | undefined;
  const show = (e: PointerEvent) => {
    if (e.pointerId !== ev.pointerId) return;
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(inverse);
    const angle = Math.atan2(x - MIDDLE, MIDDLE - y) * 180 / Math.PI;
    const t = targetTemperature(attrs, (scale.low + scale.high + angle * (scale.high - scale.low) / ARC) / 2, scale, true);
    if (t == null) return;
    if (typeof from === 'number') target = t;
    else {
      const [low, high] = from;
      end ??= Math.abs(t - low) <= Math.abs(t - high) ? 0 : 1;
      target = end ? [low, Math.max(low, t)] : [Math.min(high, t), high];
    }
    const [cx, cy] = polar(RADIUS, dialAngle(targetEnds(target)[end ?? 0]!, scale));
    const dot = svg.querySelectorAll('.mk')[end ?? 0];
    dot?.setAttribute('cx', cx);
    dot?.setAttribute('cy', cy);
    dot?.setAttribute('r', '10');
    const label = svg.querySelector('.tg');
    if (label) label.textContent = caption(target);
  };
  const ends = ['pointerup', 'pointercancel', 'lostpointercapture'] as const;
  const release = (e: PointerEvent) => {
    if (e.pointerId !== ev.pointerId) return;
    ring.removeEventListener('pointermove', show);
    for (const type of ends) ring.removeEventListener(type, release);
    cell?.classList.remove('drag');
    lock(false);
    if (!ring.isConnected) return;
    if (e.type === 'pointerup') show(e);
    if (e.type === 'pointerup' && !sameTarget(target, from)) targets.set(id, target);
    else targets.card.redraw();
  };
  ev.preventDefault();
  try {
    ring.setPointerCapture(ev.pointerId);
  } catch { /* synthetic event */ }
  lock(true);
  cell?.classList.add('drag');
  ring.addEventListener('pointermove', show);
  for (const type of ends) ring.addEventListener(type, release);
  show(ev);
}

/** The glow of a dial whose room is being heated or cooled comes and goes slowly. Goes with dialSvg. */
export const dialGlowCss = `.halo{animation:thpulse 8s linear infinite}
  .drag .tg{opacity:1;font-weight:700;font-size:18px}
  .drag .reading{opacity:.55}
  @keyframes thpulse{0%{opacity:.12}10%{opacity:.133}20%{opacity:.168}30%{opacity:.212}40%{opacity:.247}50%{opacity:.26}
    60%{opacity:.247}70%{opacity:.212}80%{opacity:.168}90%{opacity:.133}100%{opacity:.12}}`;

/**
 * The dial of a room: its temperature on the ring and in the middle, a dot at the target (at both ends of a range), and a
 * glow while it heats or cools. `large` leaves out the space below the ring, for the wall panel. `ink` is the colour of the
 * text and lines: a card on a dashboard of any theme takes the theme's.
 */
export function dialSvg(t: Reading, entity?: string, { large = false, ink = '#fff' } = {}) {
  const line = (d: string, colour: string, look: { opacity?: string; style?: string }) =>
    svg`<path d=${d} fill="none" stroke=${colour} stroke-width="13" stroke-linecap="round" ${attributes(look)}></path>`;
  const ring = arcPath(-ARC, ARC);
  const glow = t.heating ? t.color : t.cooling ? BLUE : '';
  const ticks = dialTicks(t.scale).map(({ angle, major }) => {
    const [[x1, y1], [x2, y2]] = [polar(86, angle), polar(major ? 74 : 79, angle)];
    return svg`<line x1=${x1} y1=${y1} x2=${x2} y2=${y2} stroke=${ink} stroke-width=${major ? 2.2 : 1.3} opacity=".35"></line>`;
  });
  const dots = targetEnds(t.target).map((target) => {
    const [cx, cy] = polar(RADIUS, dialAngle(target, t.scale));
    return svg`<circle class="mk" cx=${live(cx)} cy=${live(cy)} r=${live(8)} fill="#fff" stroke=${t.color} stroke-width="4"></circle>`;
  });
  const warmth = t.current == null ? ''
    : line(arcPath(-ARC, Math.max(dialAngle(t.current, t.scale), LEAST)), t.color, { style: `filter:drop-shadow(0 0 6px ${t.color})` });
  return html`<svg viewBox=${large ? '-12 -12 224 204' : '0 0 200 200'}>
    ${glow ? svg`<circle class="halo" cx=${MIDDLE} cy=${MIDDLE} r="92" fill=${glow} opacity=".2"></circle>` : ''}
    ${line(ring, ink, { opacity: '.14' })}
    ${warmth}
    ${ticks}${dots}
    <text x=${MIDDLE} y="59" text-anchor="middle" font-size="14" fill=${ink}>${say('Now')}</text>
    <text class="reading" x=${MIDDLE} y="112" text-anchor="middle" font-size=${large ? 50 : 46} font-weight="200" fill=${ink}
      >${t.current == null ? '–' : oneDecimal(t.current)}<tspan font-size="20" dy="-17">°</tspan></text>
    <text class="tg" x=${MIDDLE} y="136" text-anchor="middle" font-size="16" fill=${ink} opacity=".92"
      .textContent=${live(t.off ? t.word.toUpperCase() : caption(t.target))}></text>
    <path class="hit" data-e=${entity ?? ''} d=${ring} fill="none" stroke="transparent" stroke-width="36" stroke-linecap="round" pointer-events="stroke"></path>
  </svg>`;
}
