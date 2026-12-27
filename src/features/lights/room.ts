// A room's lights as HTML, the same wherever a room is open: its name with a switch, a bar for all of them, one for each lamp,
// and its scenes. Taps are data-light attributes with the number of the lamp, or "all" (controls.ts).

import type { HassStates } from '../../core/ha.ts';
import { say, sayCount } from '../../core/say.ts';
import { lampState } from '../../devices/light/lamps.ts';
import { brightnessTargets, effectsOf, hasColor, hasColorTemp } from '../../devices/light/lights.ts';
import { lampsIn } from '../../devices/light/room-lights.ts';
import type { LightRow } from '../../devices/light/room-lights.ts';
import type { RoomScene } from '../../devices/light/scenes.ts';
import type { HomeLamp } from '../../home/home.ts';
import { attributes, html, nothing } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { levelBarHtml, levelBarRowCss } from '../../ui/level-bar.ts';
import { PICKED, SOFT } from '../../ui/styles.ts';
import { lampsShown, together } from './model.ts';

/** Has more to set than on, off and brightness. */
const canAdjust = (hass: HassStates | undefined, { lights }: HomeLamp) =>
  lights.some((id) => hasColorTemp(hass, id) || hasColor(hass, id) || effectsOf(hass, id).length > 0);

const attrs = (what: string, n: number | 'all', label: string) => attributes({ 'data-light': what, 'data-n': n, 'aria-label': label });
const adjust = (n: number | 'all', name: string) =>
  html`<button class="lvb-t" ${attrs('adjust', n, say('Colour of {name}', { name }))}>${haIcon('mdi:tune-variant')}</button>`;
const well = (n: number | 'all', name: string, icon = 'mdi:lightbulb') =>
  html`<button class="lvb-i" ${attrs('switch', n, say('Toggle {name}', { name }))}>${haIcon(icon)}</button>`;

/** `apart`: the room's power button leaves it alone. */
function lampRow(hass: HassStates | undefined, lamp: HomeLamp, n: number, apart = false) {
  const { on, na, pct, rgb, ...bulbs } = lampState(hass, lamp);
  if (na && lamp.hideOffline) return '';
  const { name } = lamp;
  const iconHtml = well(n, name, lamp.icon);
  const own = apart ? say('On its own') : '';
  const some = 'n' in bulbs && lamp.lights.length > 1 && bulbs.n < bulbs.of ? say('{n} of {all} on', { n: bulbs.n, all: bulbs.of }) : own;
  const bar = { rgb, on, name, iconHtml, label: say('{name} brightness', { name }) };
  if (na) return levelBarHtml({ ...bar, note: own, level: 0, value: say('Offline'), attrs: { inert: '' } });
  // One that can't be dimmed is a switch that looks like the others.
  if (!brightnessTargets(hass, lamp.lights).length) {
    const look = on ? ' on' : '';
    return html`<div class="lvb plain${look}" style="--lc:${rgb.join(',')};--lp:${on ? 100 : 0}%"><b></b>${iconHtml}
      <span class="lvb-n">${name}${own && html`<small>${own}</small>`}</span>
      <button class="pill${look}" ${attrs('switch', n, say('Toggle {name}', { name }))}>${say(on ? 'On' : 'Off')}</button></div>`;
  }
  return levelBarHtml({
    ...bar, level: pct, note: some, value: on ? `${pct}%` : say('Off'), attrs: { 'data-light': 'bar', 'data-n': n },
    ...(canAdjust(hass, lamp) && { endHtml: adjust(n, name) }),
  });
}

/** Everything that is on in the room, or all of it when nothing is. Only for a room with several lamps. */
function wholeRow(hass: HassStates | undefined, { name, lamps: all }: LightRow) {
  const lamps = lampsShown(hass, all);
  if (lamps.length < 2 || !brightnessTargets(hass, lamps.flatMap(({ lights }) => lights)).length) return '';
  const { lit, level, rgb } = together(hass, lamps);
  return levelBarHtml({
    level, on: lit > 0, name: say('All lights'), label: say('{name} brightness', { name }), value: lit ? `${level}%` : say('Off'), cls: 'all',
    attrs: { 'data-light': 'bar', 'data-n': 'all' }, ...(rgb && { rgb }), iconHtml: well('all', say('{name} lights', { name }), 'mdi:lightbulb-group'),
    ...(lamps.some((lamp) => canAdjust(hass, lamp)) && { endHtml: adjust('all', say('{name} lights', { name })) }),
  });
}

/** The scenes. With `first`, only so many, and the rest behind a count. */
function scenesHtml(scenes: readonly RoomScene[], first = scenes.length) {
  if (!scenes.length) return '';
  const [shown, more] = scenes.length <= first + 1 ? [scenes, []] : [scenes.slice(0, first), scenes.slice(first)];
  const buttons = (list: readonly RoomScene[]) => list.map(({ id, name }) => html`<button class="pill" data-light="scene" data-e=${id}>${name}</button>`);
  const rest = () => html`<details><summary class="pill" aria-label=${say('More scenes')}>+${more.length}</summary>
    <div class="scn">${buttons(more)}</div></details>`;
  return html`<div class="scn" role="group" aria-label=${say('Scenes')}>${buttons(shown)}${more.length ? rest() : ''}</div>`;
}

/** The open room's name, what its lamps are at, and its switch. */
export function roomHeadHtml(hass: HassStates | undefined, row: LightRow) {
  const { name, icon, lamps: all } = row;
  const lamps = lampsShown(hass, all);
  const { lit, level, rgb } = together(hass, lamps);
  const count = !all.length && row.apart.length ? say('Each light on its own')
    : lit ? `${say('{n} of {all} on', { n: lit, all: lamps.length })} · ${level}%` : sayCount(lamps.length, '{n} light · off|{n} lights · off');
  const power = () => html`<button class="pw${lit ? ' on' : ''}" ${attrs('switch', 'all', say('Toggle {name} lights', { name }))}>
    ${haIcon('mdi:power')}</button>`;
  return html`<div class="rh" style=${rgb ? `--g:rgb(${rgb.join(',')})` : nothing}><div class="ri${lit ? ' on' : ''}">${haIcon(icon || 'mdi:home')}</div>
    <div class="rt"><b>${name}</b><span>${count}</span></div>
    ${all.length ? power() : ''}</div>`;
}

/** Its switch looks like the one in the panel for a lamp (adjustCss). */
export const roomHeadCss = `
  .rh{display:flex;align-items:center;gap:12px;margin-bottom:14px}
  .ri{flex:none;width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.08);
    --mdc-icon-size:24px;transition:background .4s}
  .ri ha-icon{opacity:.7}
  .ri.on{background:color-mix(in srgb,var(--g) 28%,transparent);color:var(--g)}
  .ri.on ha-icon{opacity:1}
  .rt{flex:1;min-width:0}
  .rt b{display:block;font-size:20px;font-weight:600;letter-spacing:-.015em}
  .rt span{font-size:14px;color:${SOFT}}
`;

/** The bar for the whole room, or for the only lamp in it: what somebody most likely wants of its lights. */
const mainRow = (hass: HassStates | undefined, row: LightRow) =>
  wholeRow(hass, row) || (lampsIn(row).length === 1 ? lampRow(hass, lampsIn(row)[0]!, 0, !!row.apart.length) : '');
/** The same on its own, for the top of a panel that has more than lights. Nothing for a room without one. */
export function roomLevelHtml(hass: HassStates | undefined, row: LightRow) {
  const main = mainRow(hass, row);
  return main && html`<div class="lamps">${main}</div>`;
}

/**
 * All of a room's lights, or the `rest` below its main bar. No space between the tags: without lamps it is empty, and leaves no gap.
 * `first`: so many scenes show at once.
 */
export function roomLightsHtml(hass: HassStates | undefined, row: LightRow, scenes: readonly RoomScene[], { first, rest = false }: {
  first?: number; rest?: boolean;
} = {}) {
  const lamps = lampsIn(row);
  const each = rest && lamps.length === 1 && mainRow(hass, row) ? '' : lamps.map((lamp, n) => lampRow(hass, lamp, n, n >= row.lamps.length));
  return html`<div class="lamps">${rest ? '' : wholeRow(hass, row)}${each}</div>${scenesHtml(scenes, first)}`;
}

/** The card gives the box its place. */
export const roomLightsCss = `
  ${levelBarRowCss}
  .lamps{display:grid;gap:7px}
  .lamps:empty{display:none}
  .lamps .lvb{--lvb-h:50px;grid-template-columns:44px minmax(0,1fr) auto;gap:6px;padding:2px 14px 2px 2px;border-radius:12px}
  .lamps .lvb:has(.lvb-t){grid-template-columns:44px minmax(0,1fr) auto 44px;padding-right:2px}
  .lamps .lvb.plain{padding-right:6px;cursor:default}
  .lamps .lvb.plain>b{background:rgba(var(--lc),.14);box-shadow:none}
  .lamps .lvb.all{background:#d3e6ff17}
  .lamps :is(.lvb-i,.lvb-t){width:44px;height:44px;border-radius:50%;display:grid;place-items:center;--mdc-icon-size:20px}
  .lamps .lvb-i{background:none}
  .lamps .lvb-i ha-icon{--mdc-icon-size:21px}
  .lamps .lvb-t{opacity:.8}
  .lamps :is(.lvb-n,.lvb-v){font-size:15px;font-weight:500;opacity:1}
  .lamps .lvb-n small{font-size:12px}
  .lamps .lvb.all :is(.lvb-n,.lvb-v){font-weight:600}
  .lamps .lvb:not(.on) .lvb-v{opacity:.8}
  .lamps .plain .pill{height:38px;min-width:56px;font-size:14px}
  .scn{display:flex;flex-wrap:wrap;gap:7px}
  .scn .pill{flex:1 1 auto;max-width:100%;height:auto;min-height:44px;padding:4px 14px;font-size:14px;white-space:normal;overflow-wrap:anywhere}
  .scn details{display:contents}
  .scn details:not([open]) .scn{display:none}
  .scn details::details-content,.scn .scn{flex-basis:100%}
  .scn summary{cursor:pointer;list-style:none}
  .scn summary::-webkit-details-marker{display:none}
  .scn details[open] summary{${PICKED}}
`;
