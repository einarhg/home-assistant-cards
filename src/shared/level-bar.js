// The light level bar (the Home Map's Lights rows, the Living Room light): a glass row filled from the left
// up to the light's level, in the light's colour, with a bright edge at the level. Drag it sideways to set
// the level. The card sets on the row: --lc (the colour as "r,g,b"), --lp (the level, e.g. 40%), .on when
// lit and .drag while dragged; the fill is an empty <b> first in the row, the rest sits over it in <span>s.
// An icon in a round well (`icon`, a span in the row) glows in the light's colour when it is on.

import { u } from './styles.js';

/** The bar's look for the rows matching `sel` and their `icon`; the card adds the row's own layout (grid, padding, height). */
export const levelBarCss = (sel, icon) =>
  [
    `${sel}{position:relative;box-sizing:border-box;border-radius:${u(2)};background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07);overflow:hidden;cursor:pointer;touch-action:pan-y;user-select:none;-webkit-user-select:none;transition:border-color .4s}`,
    `${sel}.on{border-color:rgba(var(--lc),.38)}`,
    `${sel}>b{position:absolute;left:0;top:0;bottom:0;width:var(--lp,0%);background:linear-gradient(90deg,rgba(var(--lc),.12),rgba(var(--lc),.34));box-shadow:inset -2px 0 0 rgba(var(--lc),.8);transition:width .35s;pointer-events:none}`,
    `${sel}:not(.on)>b{box-shadow:none}${sel}.drag>b{transition:none}${sel}>span{position:relative}`,
    `${icon}{width:${u(4.4)};height:${u(4.4)};border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.08);transition:background .4s,box-shadow .4s}`,
    `${icon} ha-icon{--mdc-icon-size:${u(2.3)};opacity:.6}`,
    `${sel}.on ${icon}{background:rgba(var(--lc),.28);box-shadow:0 0 ${u(1.8)} rgba(var(--lc),.35)}${sel}.on ${icon} ha-icon{opacity:1;color:rgb(var(--lc))}`,
  ].join('');

/** The level (0–100) at `clientX` on the bar `el`. */
export function levelAt(el, clientX) {
  const r = el.getBoundingClientRect();
  return r.width > 0 ? Math.max(0, Math.min(100, Math.round(((clientX - r.left) / r.width) * 100))) : 0;
}
