// The level bar: the one control for setting a light's brightness, warmth or colour, in every card (the
// Home Map's Lights rows and room sheets, the room panel's light, the Lights panel). A round row, filled from the left up to
// the level in the light's colour. Its fine lower edge turns up at the exact level, clear of the words and visible even at 1%.
// Press or drag along the row to set it. Warmth and colour bars (.grad) show their whole scale in the row, with a white ring
// at the level. Without .on nobody knows the level, and there is no ring.
//
// The card sets on the row: --lc (the light's colour as "r,g,b"), --lp (where the level is, e.g. 40%), .on
// when lit; dragLevel() adds .drag while dragged. The fill is an empty <b> first in the row; the rest sits
// over it. The icon (the `icon` selector) has the light's colour when it is on.

import { attributes, html, live, nothing } from './html.ts';
import type { Attributes, Html } from './html.ts';
import { haIcon } from './icon.ts';
import { INK, px, RAIL, round, SOFT, TYPE } from './styles.ts';

/** A short rise at the end keeps small values visible inside the rounded rail. */
const fill = (degrees: number, left: number, right: number, line: number, opacity: number) =>
  `border-radius:0;box-shadow:inset 0 -${line}px 0 rgba(var(--lc),${opacity});
    background:linear-gradient(0deg,rgba(var(--lc),.95),rgba(var(--lc),0)) 100% 100%/2px 42% no-repeat,
      linear-gradient(${degrees}deg,rgba(var(--lc),${left}),rgba(var(--lc),${right}))`;

/** The bar's look for the rows matching `sel` and their `icon`; the card gives the row its layout. */
export const levelBarCss = (sel: string, icon: string) =>
  [
    `${sel}{position:relative;box-sizing:border-box;${round(RAIL)};overflow:hidden;cursor:pointer;
      touch-action:pan-y;user-select:none;-webkit-user-select:none;transition:border-color .4s}`,
    `${sel}:focus-visible,${sel} .lvb-n:focus-visible{outline:3px solid currentColor;outline-offset:-3px}`,
    `${sel}>b{position:absolute;left:0;top:0;bottom:0;width:var(--lp,0%);${fill(110, .18, .28, 2, .88)};
      transition:width .35s;pointer-events:none}`,
    `${sel}:not(.on)>b{opacity:0}${sel}.drag>b{transition:none}${sel}>:not(b){position:relative}`,
    `${icon}{display:flex;align-items:center;justify-content:center;transition:color .4s}:where(${icon}){color:${SOFT}}`,
    `${icon} ha-icon{--mdc-icon-size:${px(20)}}`,
    `${sel}.on ${icon}{color:rgb(var(--lc))}`,
  ].join('');

/**
 * A card that is a level itself, with corners like any card: a room's tile, and the light on a wall panel. Its fill ends straight, and has a
 * line below it. The line turns up where the fill ends: 1% is in the round corner, and still shows. Goes after levelBarCss.
 */
export const cardLevelCss = (sel: string) => `
  ${sel}>b{${fill(90, .12, .24, 3, .95)}}`;

/** What a .grad bar shows. It begins and ends below the middle of the ring at either end, so what is in the ring is what is picked. */
const scaleOf = (first: string, ...rest: string[]) =>
  `linear-gradient(90deg,${first} var(--end),${rest.join()} calc(100% - var(--end)))`;
/** Warmth from candle orange to daylight blue, the colour wheel, and a hue from white to full strength. */
export const WARMTH_SCALE = scaleOf('#ffa657', '#ffe3c2', '#d6e6ff');
export const HUE_SCALE = scaleOf('hsl(0,90%,55%)', ...[60, 120, 180, 240, 300, 360].map((hue) => `hsl(${hue},90%,${hue === 240 ? 60 : 55}%)`));
export const strengthScale = (hue: number) => scaleOf('#fff', `hsl(${hue},90%,55%)`);
/** For a drag along such a bar (`ends`). */
export const scaleEnds = (bar: HTMLElement) => bar.offsetHeight / 2;

/** The standard bar (.lvb): icon, name (with an optional <small> line), value on the right. Includes the .grad bars for warmth and colour. */
export const levelBarRowCss = [
  levelBarCss('.lvb', '.lvb-i'),
  `.lvb{display:grid;grid-template-columns:${px(44)} minmax(0,1fr) auto;align-items:center;gap:${px(4)};min-height:var(--lvb-h,${px(46)});
      padding:0 ${px(14)} 0 ${px(2)}}`,
  `.lvb-i{width:${px(44)};height:${px(44)}}`,
  `.lvb-n{font-size:${TYPE.words};font-weight:550;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.15}`,
  `.lvb-n small{display:block;font-size:${TYPE.small};font-weight:400;color:${SOFT};font-variant-numeric:tabular-nums}`,
  `.lvb-v{font-size:${TYPE.words};font-weight:600;font-variant-numeric:tabular-nums;text-align:right;color:${SOFT}}.lvb.on .lvb-v{color:inherit}`,
  `.lvb.grad{--end:calc(var(--lvb-h,${px(46)})/2);background:var(--scale);
      border-color:rgba(255,255,255,.2);color:${INK};text-shadow:0 0 4px rgba(255,255,255,.6)}`,
  // The ring stays within the row: at 0% its left edge is there, at 100% its right one.
  `.lvb.grad>b{left:var(--lp,0%);translate:calc(var(--lp,0%)*-1);width:auto;height:100%;aspect-ratio:1;background:none;box-shadow:none;
      transition:left .35s,translate .35s,opacity .2s}.lvb.grad.drag>b{transition:none}`,
  `.lvb.grad>b::after{content:'';position:absolute;inset:${px(4)};border-radius:50%;border:${px(3)} solid #fff;
      box-shadow:0 1px 5px #0008,inset 0 0 0 1px #0003}`,
  '.lvb.grad :is(.lvb-i,.lvb-v,small){color:inherit}',
].join('');

/**
 * A tall bar (.lvb.tall), a tile to drag anywhere on: a big icon (usually a button, .lvb-i, --lvb-i its size) with the name over the value
 * beside it. Its fill and the line below are heavier: it is seen from across the room. Goes after levelBarRowCss. The card sizes the text.
 */
export const levelBarTallCss = [
  `.lvb.tall{grid-template-columns:auto minmax(0,1fr);
    grid-template-rows:minmax(0,1fr) min-content min-content minmax(0,1fr);gap:0 ${px(6)};min-height:0;
    touch-action:none}`,
  `.lvb.tall .lvb-i{grid-row:1/-1;align-self:center;width:var(--lvb-i,${px(48)});height:var(--lvb-i,${px(48)})}`,
  '.lvb.tall .lvb-n{grid-area:2/2}.lvb.tall .lvb-v{grid-area:3/2;text-align:left}',
].join('');

/**
 * A standard bar. `level` where it is (0–100 along the row), `rgb` the light's colour ([r,g,b]), `on`, `icon`, `name` (and `note`, a small
 * line under it), `value` (the text on the right), `attrs` (the card's own attributes, e.g. what it sets), `cls` more classes, `scale` a
 * CSS gradient for a .grad bar, `iconHtml` instead of the icon well (e.g. a toggle button with class lvb-i), `belowHtml` for a second
 * line (.lvb-b, which the card places), `endHtml` after the value. `bare`: nothing is written in it, because its name stands beside it.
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
  bare?: boolean;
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
    <b></b>${o.bare ? '' : barWords(o, child && enabled ? { slider, now } : undefined)}</div>`;
}

function barWords(o: LevelBarOptions, own?: { slider: Attributes; now: number }) {
  return html`${o.iconHtml ?? html`<span class="lvb-i">${haIcon(o.icon)}</span>`}
    <span class="lvb-n"
      aria-valuenow=${own ? live(own.now) : nothing}
      ${attributes(own?.slider ?? {})}>${o.name}${o.note ? html`<small>${o.note}</small>` : ''}</span>
    <span class="lvb-v" .textContent=${live(o.value ?? '')}></span>
    ${o.belowHtml ? html`<span class="lvb-b">${o.belowHtml}</span>` : ''}${o.endHtml ?? ''}`;
}

/** Where `clientX` is along a bar with these bounds, 0–1. `ends`: so far in from both of its ends it is 0 and 1. */
interface LevelBounds {
  getBoundingClientRect(): { left: number; width: number };
}
const fraction = (bounds: ReturnType<LevelBounds['getBoundingClientRect']>, clientX: number, ends: number) => {
  const width = bounds.width - 2 * ends;
  return width > 0 ? Math.max(0, Math.min(1, (clientX - bounds.left - ends) / width)) : 0;
};

/**
 * Drags the bar `bar` from the pointer event `ev` (a press, or a move that turned into a drag) until it is
 * let go. The value runs from `lo` to `hi` in `step`s along the bar (0–100 by default), or between its `ends`. The bar shows where
 * it is; `onMove(value)` is told each new value (also the first), `onEnd(value)` the last when let go, or
 * `onEnd(null)` when the drag was cancelled.
 */
interface DragOptions {
  lo?: number;
  hi?: number;
  step?: number;
  ends?: number;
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

export function dragLevel(bar: LevelBar, ev: LevelPointer | KeyboardEvent, { lo = 0, hi = 100, step = 1, ends = 0, onMove, onEnd }: DragOptions = {}) {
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
  // Once: measured at each move, the browser would have to lay out the page before it knows, for what the move before has changed.
  const id = ev.pointerId, bounds = bar.getBoundingClientRect();
  const show = (e: LevelPointer) => set(Math.min(hi, lo + Math.round((fraction(bounds, e.clientX, ends) * (hi - lo)) / step) * step));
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
  let active = true;
  // A view can retire a drag without committing a value or scheduling release feedback.
  const dispose = () => {
    if (!active) return;
    active = false;
    bar.removeEventListener('pointermove', move);
    bar.removeEventListener('pointerup', end);
    bar.removeEventListener('pointercancel', end);
    bar.removeEventListener('lostpointercapture', end);
    bar.classList.remove('drag');
  };
  const end = (e: Event) => {
    if (!active || !isLevelPointer(e) || e.pointerId !== id) return;
    // A finger belongs to the part of the bar that it touched, until the bar takes it over. That is no end.
    if (e.type === 'lostpointercapture' && e.target !== e.currentTarget) return;
    dispose();
    if (e.type === 'pointerup') show(e);
    if (onEnd) onEnd(e.type === 'pointerup' ? value : null);
  };
  bar.addEventListener('pointermove', move);
  bar.addEventListener('pointerup', end);
  bar.addEventListener('pointercancel', end);
  bar.addEventListener('lostpointercapture', end);
  show(ev);
  return dispose;
}
