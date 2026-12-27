// The level bar: the one control for setting a light's brightness, warmth or colour, in every card (the
// Home Map's Lights rows and room sheets, the room panel's light, the Lights panel). A quiet row filled from
// the left up to the level, in the light's colour, with a bright line along the bottom of the fill. Where it ends, at the
// level, it turns up a little: a level of 1% is in the round corner, and the text above stays clear. Press or drag along the
// row to set it. Warmth and colour bars (.grad) show their whole scale in the row, with a white mark
// at the level.
//
// The card sets on the row: --lc (the light's colour as "r,g,b"), --lp (where the level is, e.g. 40%), .on
// when lit; dragLevel() adds .drag while dragged. The fill is an empty <b> first in the row; the rest sits
// over it. An icon in a round well (the `icon` selector) glows in the light's colour when it is on.

import { attributes, html, live, nothing } from './html.ts';
import type { Attributes, Html } from './html.ts';
import { haIcon } from './icon.ts';
import { EDGE, INK, u } from './styles.ts';

/** The bar's look for the rows matching `sel` and their `icon` well; the card gives the row its layout. */
export const levelBarCss = (sel: string, icon: string) =>
  [
    `${sel}{position:relative;box-sizing:border-box;border-radius:${u(2)};background:#d3e6ff0d;
      border:1px solid ${EDGE};overflow:hidden;cursor:pointer;touch-action:pan-y;user-select:none;
      -webkit-user-select:none;transition:border-color .4s}`,
    `${sel}:focus-visible,${sel} .lvb-n:focus-visible{outline:3px solid currentColor;outline-offset:-3px}`,
    `${sel}.on{border-color:rgba(var(--lc),.25)}`,
    `${sel}>b{position:absolute;left:0;top:0;bottom:0;width:var(--lp,0%);
      background:linear-gradient(0deg,rgba(var(--lc),.95),rgba(var(--lc),0)) 100% 100%/2px 42% no-repeat,
        linear-gradient(90deg,rgba(var(--lc),.09),rgba(var(--lc),.2));
      box-shadow:inset 0 -3px 0 rgba(var(--lc),.95);transition:width .35s;pointer-events:none}`,
    `${sel}:not(.on)>b{box-shadow:none}${sel}.drag>b{transition:none}${sel}>:not(b){position:relative}`,
    `${icon}{width:${u(4.4)};height:${u(4.4)};border-radius:50%;display:flex;align-items:center;justify-content:center;
      background:rgba(255,255,255,.08);transition:background .4s}`,
    `${icon} ha-icon{--mdc-icon-size:${u(2.3)};opacity:.7}`,
    `${sel}.on ${icon}{background:rgba(var(--lc),.28)}${sel}.on ${icon} ha-icon{opacity:1;color:rgb(var(--lc))}`,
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
  `.lvb{display:grid;grid-template-columns:${u(4.4)} minmax(0,1fr) auto;align-items:center;gap:${u(1.2)};
    min-height:var(--lvb-h,${u(6.2)});padding:${u(0.6)} ${u(1.5)} ${u(0.6)} ${u(1.1)}}`,
  `.lvb-n{font-size:${u(1.9)};font-weight:600;opacity:.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.15}`,
  `.lvb-n small{display:block;font-size:${u(1.6)};font-weight:400;opacity:.85;font-variant-numeric:tabular-nums}`,
  `.lvb-v{font-size:${u(1.9)};font-weight:600;font-variant-numeric:tabular-nums;min-width:${u(4.8)};
    text-align:right;opacity:.75}.lvb.on .lvb-v{opacity:1}`,
  `.lvb.grad{background:var(--scale);border-color:rgba(255,255,255,.2);color:${INK};text-shadow:0 0 ${u(0.6)} rgba(255,255,255,.6)}`,
  `.lvb.grad>b{background:none;box-shadow:inset -3px 0 0 #fff,${u(0.4)} 0 ${u(1.2)} rgba(0,0,0,.35)}`,
  '.lvb.grad .lvb-i{background:rgba(255,255,255,.5)}.lvb.grad .lvb-i ha-icon{opacity:.9}.lvb.grad .lvb-n,.lvb.grad .lvb-v{opacity:1}',
].join('');

/**
 * A tall bar (.lvb.tall), a tile to drag anywhere on: a big icon (usually a button, .lvb-i, --lvb-i its size)
 * with the name over the value beside it. Its fill and the line below are heavier: it is seen from across the room. Goes after
 * levelBarRowCss. The card sizes the text.
 */
export const levelBarTallCss = [
  `.lvb.tall{grid-template-columns:auto minmax(0,1fr);
    grid-template-rows:minmax(0,1fr) min-content min-content minmax(0,1fr);gap:0 ${u(1.4)};min-height:0;
    touch-action:none}`,
  `.lvb.tall>b{background:rgba(var(--lc),.3);box-shadow:inset 0 ${u(-0.8)} 0 rgb(var(--lc))}`,
  `.lvb.tall .lvb-i{grid-row:1/-1;align-self:center;width:var(--lvb-i,${u(12.8)});height:var(--lvb-i,${u(12.8)})}`,
  '.lvb.tall .lvb-n{grid-area:2/2;opacity:1}.lvb.tall .lvb-v{grid-area:3/2;text-align:left;min-width:0}',
].join('');

/**
 * A standard bar. `level` where it is (0–100 along the row), `rgb` the light's colour ([r,g,b]), `on`, `icon`, `name` (and `note`, a small
 * line under it), `value` (the text on the right), `attrs` (the card's own attributes, e.g. what it sets), `cls` more classes, `scale` a
 * CSS gradient for a .grad bar, `iconHtml` instead of the icon well (e.g. a toggle button with class lvb-i), `belowHtml` for a second
 * line (.lvb-b, which the card places), `endHtml` after the value.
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
  attrs?: Attributes;
  range?: { lo: number; hi: number; value: number } | undefined;
  disabled?: boolean;
  cls?: string;
  scale?: string;
  iconHtml?: Html;
  belowHtml?: Html;
  endHtml?: Html;
}

/** A drag moves it before anybody else knows (dragLevel), so what that changes is compared with the page. */
export function levelBarHtml(o: LevelBarOptions) {
  const level = Math.round(o.level);
  const look = `--lc:${(o.rgb || [255, 200, 140]).join(',')};--lp:${level}%${o.scale ? `;--scale:${o.scale}` : ''}`;
  // Keep switch and adjustment buttons outside the slider in the accessibility tree.
  const child = !!(o.iconHtml || o.belowHtml || o.endHtml);
  const enabled = !o.disabled && o.attrs?.inert == null;
  const slider = {
    role: 'slider', tabindex: 0, 'aria-label': o.label || o.name,
    'aria-valuemin': o.range?.lo, 'aria-valuemax': o.range?.hi,
  };
  const now = o.range?.value ?? level;
  const classes = `lvb${o.on ? ' on' : ''}${o.scale ? ' grad' : ''}${o.cls ? ' ' + o.cls : ''}`;
  return html`<div class=${live(classes)} style=${live(look)} aria-valuenow=${!child && enabled ? live(now) : nothing}
    ${attributes({ ...o.attrs, ...(!child && enabled && slider) })}>
    <b></b>${o.iconHtml ?? html`<span class="lvb-i">${haIcon(o.icon)}</span>`}
    <span class="lvb-n"
      aria-valuenow=${child && enabled ? live(now) : nothing}
      ${attributes(child && enabled ? slider : {})}>${o.name}${o.note ? html`<small>${o.note}</small>` : ''}</span>
    <span class="lvb-v" .textContent=${live(o.value ?? '')}></span>
    ${o.belowHtml ? html`<span class="lvb-b">${o.belowHtml}</span>` : ''}${o.endHtml ?? ''}</div>`;
}

/** Where `clientX` is along the bar `el`, 0–1. */
interface LevelBounds {
  getBoundingClientRect(): { left: number; width: number };
}
const fraction = (el: LevelBounds, clientX: number) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 ? Math.max(0, Math.min(1, (clientX - r.left) / r.width)) : 0;
};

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

export interface LevelBar extends LevelBounds, Pick<EventTarget, 'addEventListener' | 'removeEventListener'> {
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
export interface LevelPointer extends Pick<PointerEvent, 'type' | 'pointerId' | 'clientX' | 'preventDefault'> {}

function isLevelPointer(event: Event): event is Event & LevelPointer {
  return 'pointerId' in event && typeof event.pointerId === 'number' &&
    'clientX' in event && typeof event.clientX === 'number';
}

const steps: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 };
export function levelKey(key: string) {
  return key === 'Home' || key === 'End' || Object.prototype.hasOwnProperty.call(steps, key);
}

export function bindLevelKeys(root: ShadowRoot, selector: string, apply: (bar: HTMLElement, ev: KeyboardEvent) => void) {
  root.addEventListener('keydown', (ev) => {
    if (!(ev instanceof KeyboardEvent) || !(ev.target instanceof HTMLElement) || !ev.target.matches('[role=slider]')) return;
    const bar = ev.target.closest<HTMLElement>(selector);
    if (!bar) return;
    if (levelKey(ev.key)) apply(bar, ev);
  });
}

export function dragLevel(bar: LevelBar, ev: LevelPointer | KeyboardEvent, { lo = 0, hi = 100, step = 1, onMove, onEnd }: DragOptions = {}) {
  let value: number | null = null;
  const slider = typeof HTMLElement !== 'undefined' && bar instanceof HTMLElement ? bar.querySelector('[role=slider]') ?? bar : bar;
  const set = (v: number) => {
    if (v === value) return;
    value = v;
    const at = hi > lo ? Math.round(((v - lo) / (hi - lo)) * 100) : 0;
    bar.style.setProperty('--lp', `${at}%`);
    slider.setAttribute('aria-valuenow', String(v));
    onMove?.(v);
  };
  if ('key' in ev) {
    if (!levelKey(ev.key) || !(ev.target instanceof HTMLElement)) return;
    ev.preventDefault();
    const current = Number(ev.target.getAttribute('aria-valuenow'));
    const next = current + steps[ev.key]! * step;
    set(ev.key === 'Home' ? lo : ev.key === 'End' ? hi : Math.min(hi, Math.max(lo, next)));
    onEnd?.(value);
    return;
  }
  const id = ev.pointerId;
  const show = (e: LevelPointer) => set(Math.min(hi, lo + Math.round((fraction(bar, e.clientX) * (hi - lo)) / step) * step));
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
    // A finger belongs to the part of the bar that it touched, until the bar takes it over. That is no end.
    if (e.type === 'lostpointercapture' && e.target !== e.currentTarget) return;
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
