// The level bar: the one control for setting a light's brightness, warmth or colour, in every card (the
// Home Map's Lights rows and room sheets, the Living Room light, the Lights panel). A glass row filled from
// the left up to the level, in the light's colour, with a bright edge at the level; press or drag along it
// to set the level. Warmth and colour bars (.grad) show their whole scale in the row, with a white mark
// at the level.
//
// The card sets on the row: --lc (the light's colour as "r,g,b"), --lp (where the level is, e.g. 40%), .on
// when lit; dragLevel() adds .drag while dragged. The fill is an empty <b> first in the row; the rest sits
// over it. An icon in a round well (the `icon` selector) glows in the light's colour when it is on.

import { esc } from './text.ts';
import { INK, u } from './styles.ts';
import type { HassStates, ServiceData } from './ha.ts';
import { brightnessTargets, lightMembers } from './lights.ts';

/** The bar's look for the rows matching `sel` and their `icon` well; the card gives the row its layout. */
export const levelBarCss = (sel: string, icon: string) =>
  [
    `${sel}{position:relative;box-sizing:border-box;border-radius:${u(2)};background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07);overflow:hidden;cursor:pointer;touch-action:pan-y;user-select:none;-webkit-user-select:none;transition:border-color .4s}`,
    `${sel}.on{border-color:rgba(var(--lc),.38)}`,
    `${sel}>b{position:absolute;left:0;top:0;bottom:0;width:var(--lp,0%);background:linear-gradient(90deg,rgba(var(--lc),.12),rgba(var(--lc),.34));box-shadow:inset -2px 0 0 rgba(var(--lc),.8);transition:width .35s;pointer-events:none}`,
    `${sel}:not(.on)>b{box-shadow:none}${sel}.drag>b{transition:none}${sel}>:not(b){position:relative}`,
    `${icon}{width:${u(4.4)};height:${u(4.4)};border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.08);transition:background .4s,box-shadow .4s}`,
    `${icon} ha-icon{--mdc-icon-size:${u(2.3)};opacity:.6}`,
    `${sel}.on ${icon}{background:rgba(var(--lc),.28);box-shadow:0 0 ${u(1.8)} rgba(var(--lc),.35)}${sel}.on ${icon} ha-icon{opacity:1;color:rgb(var(--lc))}`,
  ].join('');

/** Warmth from candle orange to daylight blue, and the colour wheel: the scales a .grad bar shows. */
export const WARMTH_SCALE = 'linear-gradient(90deg,#ffa657,#ffe3c2 45%,#d6e6ff)';
export const HUE_SCALE =
  'linear-gradient(90deg,hsl(0,90%,55%),hsl(60,90%,55%),hsl(120,90%,55%),hsl(180,90%,55%),hsl(240,90%,60%),hsl(300,90%,55%),hsl(360,90%,55%))';

/**
 * The standard bar (.lvb): icon well, name (with an optional <small> line), value on the right. The card
 * sizes it with --lvb-h (its height, default 6.2 units). Includes the .grad bars for warmth and colour.
 */
export const levelBarRowCss = [
  levelBarCss('.lvb', '.lvb-i'),
  `.lvb{display:grid;grid-template-columns:${u(4.4)} minmax(0,1fr) auto;align-items:center;gap:${u(1.2)};min-height:var(--lvb-h,${u(6.2)});padding:${u(0.6)} ${u(1.5)} ${u(0.6)} ${u(1.1)}}`,
  `.lvb-n{font-size:${u(1.9)};font-weight:600;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.15}`,
  `.lvb-n small{display:block;font-size:${u(1.6)};font-weight:400;opacity:.65;font-variant-numeric:tabular-nums}`,
  `.lvb-v{font-size:${u(1.9)};font-weight:600;font-variant-numeric:tabular-nums;min-width:${u(4.8)};text-align:right;opacity:.5}.lvb.on .lvb-v{opacity:1}`,
  `.lvb.grad{background:var(--scale);border-color:rgba(255,255,255,.2);color:${INK};text-shadow:0 0 ${u(0.6)} rgba(255,255,255,.6)}`,
  `.lvb.grad>b{background:none;box-shadow:inset -3px 0 0 #fff,${u(0.4)} 0 ${u(1.2)} rgba(0,0,0,.35)}`,
  '.lvb.grad .lvb-i{background:rgba(255,255,255,.5)}.lvb.grad .lvb-i ha-icon{opacity:.9}.lvb.grad .lvb-n,.lvb.grad .lvb-v{opacity:1}',
].join('');

/**
 * A tall bar (.lvb.tall), a tile to drag anywhere on: a big icon (usually a button, .lvb-i, --lvb-i its size)
 * with the name over the value beside it. The level shows as a soft fill with a line along the bottom, not an
 * edge, which would cross the text. Goes after levelBarRowCss. The card sizes the text.
 */
export const levelBarTallCss = [
  `.lvb.tall{grid-template-columns:auto minmax(0,1fr);grid-template-rows:minmax(0,1fr) min-content min-content minmax(0,1fr);gap:0 ${u(1.4)};min-height:0;touch-action:none}`,
  `.lvb.tall>b{background:rgba(var(--lc),.3);box-shadow:inset 0 ${u(-0.8)} 0 rgb(var(--lc))}`,
  `.lvb.tall .lvb-i{grid-row:1/-1;align-self:center;width:var(--lvb-i,${u(12.8)});height:var(--lvb-i,${u(12.8)})}`,
  '.lvb.tall .lvb-n{grid-area:2/2;opacity:1}.lvb.tall .lvb-v{grid-area:3/2;text-align:left;min-width:0}',
].join('');

/**
 * A standard bar's HTML. `level` where it is (0–100 along the row), `rgb` the light's colour ([r,g,b]),
 * `on`, `icon`, `name` (and `note`, a small line under it), `value` (the text on the right), `attrs` (the
 * card's own attributes, e.g. what it sets), `cls` more classes, `scale` a CSS gradient for a .grad bar,
 * `iconHtml` instead of the icon well (e.g. a toggle button with class lvb-i).
 */
interface LevelBarOptions {
  level: number;
  rgb?: readonly number[];
  on?: boolean;
  icon?: string;
  name: string;
  note?: string;
  value?: string;
  label?: string;
  attrs?: string;
  cls?: string;
  scale?: string;
  iconHtml?: string;
}

export function levelBarHtml(o: LevelBarOptions) {
  const rgb = (o.rgb || [255, 200, 140]).join(',');
  const cls = `lvb${o.on ? ' on' : ''}${o.scale ? ' grad' : ''}${o.cls ? ` ${o.cls}` : ''}`;
  const style = `--lc:${rgb};--lp:${Math.round(o.level)}%${o.scale ? `;--scale:${o.scale}` : ''}`;
  const icon = o.iconHtml || `<span class="lvb-i"><ha-icon icon="${esc(o.icon)}"></ha-icon></span>`;
  const note = o.note ? `<small>${o.note}</small>` : '';
  return `<div class="${cls}" style="${style}" role="slider" aria-label="${esc(o.label || o.name)}" aria-valuenow="${Math.round(o.level)}" ${o.attrs || ''}><b></b>${icon}<span class="lvb-n">${esc(o.name)}${note}</span><span class="lvb-v">${esc(o.value)}</span></div>`;
}

/** Where `clientX` is along the bar `el`, 0–1. */
interface LevelBounds {
  getBoundingClientRect(): { left: number; width: number };
}
const fraction = (el: LevelBounds, clientX: number) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 ? Math.max(0, Math.min(1, (clientX - r.left) / r.width)) : 0;
};

/** The level (0–100) at `clientX` on the bar `el`. */
export const levelAt = (el: Element, clientX: number) => Math.round(fraction(el, clientX) * 100);

/**
 * Drags the bar `bar` from the pointer event `ev` (a press, or a move that turned into a drag) until it is
 * let go. The value runs from `lo` to `hi` in `step`s along the bar (0–100 by default). The bar shows where
 * it is; `onMove(value)` is told each new value (also the first), `onEnd(value)` the last when let go, or
 * `onEnd(null)` when the drag was cancelled.
 */
interface DragOptions {
  lo?: number;
  hi?: number;
  step?: number;
  onMove?(value: number): void;
  onEnd?(value: number | null): void;
}

interface LevelBar extends LevelBounds, Pick<EventTarget, 'addEventListener' | 'removeEventListener'> {
  readonly isConnected?: boolean;
  style: Pick<CSSStyleDeclaration, 'setProperty'>;
  classList: {
    add(name: string): void;
    remove(name: string): void;
    toggle(name: string, force: boolean): void;
  };
  setPointerCapture?(id: number): void;
  setAttribute(name: string, value: string): void;
  querySelector(selector: string): Pick<Element, 'textContent'> | null;
}
interface LevelPointer extends Pick<PointerEvent, 'type' | 'pointerId' | 'clientX' | 'preventDefault'> {}

function isLevelPointer(event: Event): event is Event & LevelPointer {
  return 'pointerId' in event && typeof event.pointerId === 'number' &&
    'clientX' in event && typeof event.clientX === 'number';
}

export function dragLevel(bar: LevelBar, ev: LevelPointer, { lo = 0, hi = 100, step = 1, onMove, onEnd }: DragOptions = {}) {
  const id = ev.pointerId;
  const valueAt = (e: LevelPointer) => Math.min(hi, lo + Math.round((fraction(bar, e.clientX) * (hi - lo)) / step) * step);
  let value: number | null = null;
  const show = (e: LevelPointer) => {
    const v = valueAt(e);
    if (v === value) return;
    value = v;
    const at = hi > lo ? Math.round(((v - lo) / (hi - lo)) * 100) : 0;
    bar.style.setProperty('--lp', `${at}%`);
    bar.setAttribute('aria-valuenow', String(at));
    if (onMove) onMove(v);
  };
  bar.classList.add('drag');
  try {
    bar.setPointerCapture?.(id);
  } catch (err) {
    /* the pointer is gone already */
  }
  const move = (e: Event) => {
    if (!isLevelPointer(e) || e.pointerId !== id) return;
    show(e);
    e.preventDefault();
  };
  const end = (e: Event) => {
    if (!isLevelPointer(e) || e.pointerId !== id) return;
    bar.removeEventListener('pointermove', move);
    bar.removeEventListener('pointerup', end);
    bar.removeEventListener('pointercancel', end);
    bar.removeEventListener('lostpointercapture', end);
    bar.classList.remove('drag');
    if (e.type === 'pointerup') show(e);
    if (onEnd) onEnd(e.type === 'pointerup' ? value : null);
  };
  bar.addEventListener('pointermove', move);
  bar.addEventListener('pointerup', end);
  bar.addEventListener('pointercancel', end);
  bar.addEventListener('lostpointercapture', end);
  show(ev);
}

/** A brightness gesture previews locally, then sends one command on release. */
interface BrightnessHost {
  hass?: HassStates | undefined;
  call(domain: string, service: string, data: ServiceData): unknown;
}
type LightTarget = string | readonly string[];

/** Snapshot the addressed bulbs on press, including groups whose ID stays the same. */
export function sameLightTargets(card: BrightnessHost, target: LightTarget) {
  const ids = typeof target === 'string' ? [target] : target;
  const key = () => lightMembers(card.hass, ids).sort().join(',');
  const initial = key();
  return () => !!initial && key() === initial;
}

export function setBrightness(card: BrightnessHost, entity_id: LightTarget, pct: number) {
  if (pct < 2) return card.call('light', 'turn_off', { entity_id });
  return card.call('light', 'turn_on', { entity_id, brightness_pct: pct });
}

interface BrightnessOptions {
  preview?(value: number): void;
  finish?(value: number | null): void;
}

export function dragBrightness(
  bar: LevelBar, ev: LevelPointer, card: BrightnessHost, target: LightTarget | undefined,
  { preview, finish }: BrightnessOptions = {},
) {
  ev.preventDefault();
  const ids = typeof target === 'string' ? [target] : target ?? [];
  const unchanged = sameLightTargets(card, ids);
  const value = bar.querySelector('.lvb-v,.rc-lp');
  dragLevel(bar, ev, {
    onMove: (v) => {
      const pct = v < 2 ? 0 : v;
      bar.classList.toggle('on', pct > 0);
      if (value) value.textContent = pct ? pct + '%' : 'Off';
      if (preview) preview(pct);
    },
    onEnd: (v) => {
      const valid = v != null && bar.isConnected !== false && unchanged();
      const lights = valid ? brightnessTargets(card.hass, ids) : [];
      const pct = v == null || !lights.length ? null : v < 2 ? 0 : v;
      if (pct != null) setBrightness(card, typeof target === 'string' && lights.length === 1 ? lights[0]! : lights, pct);
      if (finish) finish(pct);
    },
  });
}
