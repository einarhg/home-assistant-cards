// Lights, a row per room: tap to switch the room, drag sideways to dim it, and a small button per lamp.

import type { HassStates } from './ha.ts';
import { levelBarCss } from './level-bar.ts';
import { fixtureState as readFixture, fixtureTarget } from './lights.ts';
import type { PlanFixture, PlanRoom } from './plan-rooms.ts';
import { esc } from './text.ts';

/** What a room's switch and dimmer act on: the lamps that are on, else every lamp that answers. */
export function roomLights(hass: HassStates | undefined, room?: PlanRoom) {
  const lamps = (room?.fixtures || []).filter((f) => !readFixture(hass, f).na);
  const on = lamps.filter((f) => readFixture(hass, f).on);
  return { anyOn: on.length > 0, ids: (on.length ? on : lamps).flatMap((f) => fixtureTarget(hass, f)) };
}

/**
 * Lights: a row per room (drag sideways = dim, tap = on/off, hold = open the room) with a small icon
 * per fixture. `fixtureState(f)` reads a fixture; `level` { ri, p } shows a level just set for a moment.
 */
export function lightRowsHtml(rooms: PlanRoom[], fixtureState: (fixture: PlanFixture) => ReturnType<typeof readFixture>, level?: { ri: number; p: number } | null) {
  let total = 0;
  let offline = 0;
  const rows = rooms
    .map((r, ri) => {
      const fx = (r.fixtures || []).filter((f) => !(f.hide_na && fixtureState(f).na));
      if (!fx.length) return '';
      let n = 0;
      let pct = 0;
      let rgb: number[] | undefined;
      const icons = fx
        .map((f) => {
          const q = fixtureState(f);
          if (q.na) offline++;
          if (q.on) {
            n++;
            pct += q.pct;
            if (!rgb) rgb = q.rgb;
          }
          const fc = q.on && q.rgb ? ` style="--fc:${q.rgb.join(',')}"` : '';
          return `<button class="rc-fx${q.on ? ' on' : ''}${q.na ? ' na' : ''}" data-rfx="${ri}:${r.fixtures.indexOf(f)}"${fc} title="${esc(f.name)}" aria-label="${esc(f.name)} ${q.on ? 'off' : 'on'}"><ha-icon icon="${esc(f.icon || 'mdi:lightbulb')}"></ha-icon></button>`;
        })
        .join('');
      total += n;
      let p = n ? Math.round(pct / n) : 0;
      if (level && level.ri === ri) p = level.p;
      const col = rgb?.join(',') || '255,200,140';
      return `<div class="rc-lr${p ? ' on' : ''}" data-rl="${ri}" style="--lc:${col};--lp:${p}%" role="button" aria-label="${esc(r.name)} lights"><b></b><span class="rc-li"><ha-icon icon="${esc(r.icon || 'mdi:lightbulb')}"></ha-icon></span><span class="rc-lm"><span class="rc-ln">${esc(r.name)}</span><span class="rc-lf">${icons}</span></span><span class="rc-lp">${p ? `${p}%` : 'Off'}</span></div>`;
    })
    .join('');
  return `<div class="rc-hd"><div class="rc-h">Lights <span class="rc-s">· ${total ? `${total} on` : offline ? offline + ' offline' : 'all off'}</span></div><button class="pill sm" data-aoff>All off</button></div><div class="rc-lg">${rows}</div>`;
}

export const lightRowsCss = [
  '.rc-lg{display:flex;flex-direction:column;gap:calc(var(--u)*.7)}',
  levelBarCss('.rc-lr', '.rc-li'),
  '.rc-lr{flex:0 0 auto;display:grid;grid-template-columns:calc(var(--u)*4.4) minmax(0,1fr) auto;align-items:center;gap:calc(var(--u)*1.2);min-height:calc(var(--u)*6.2);padding:calc(var(--u)*.6) calc(var(--u)*1.5) calc(var(--u)*.6) calc(var(--u)*1.1)}',
  '.rc-lm{display:flex;flex-direction:column;gap:calc(var(--u)*.3);min-width:0}',
  '.rc-lr .rc-ln{font-size:calc(var(--u)*1.65);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.rc-lf{display:flex;flex-wrap:wrap;gap:calc(var(--u)*.35);margin-left:calc(var(--u)*-.45)}',
  '.rc .rc-fx{width:calc(var(--u)*2.8);height:calc(var(--u)*2.8);border-radius:50%;display:flex;align-items:center;justify-content:center;opacity:.42;transition:background .3s,opacity .3s}',
  '.rc-fx ha-icon{--mdc-icon-size:calc(var(--u)*1.7)}',
  '.rc .rc-fx.on{opacity:1;color:rgb(var(--fc,255,200,140));background:rgba(var(--fc,255,200,140),.2)}.rc .rc-fx.na{opacity:.15}',
  '.rc-lp{font-size:calc(var(--u)*1.75);font-weight:600;font-variant-numeric:tabular-nums;min-width:calc(var(--u)*4.8);text-align:right;opacity:.5}.rc-lr.on .rc-lp{opacity:1}',
].join('');
