// A room's lights as HTML, the same wherever a room is open: its name with a switch, a bar for all of them with the room's scenes
// below it, and a bar for each lamp. Taps are data-light attributes with the number of the lamp, or "all" (controls.ts).

import type { HassStates } from '../../core/ha.ts';
import { say, sayCount } from '../../core/say.ts';
import { lampState } from '../../devices/light/lamps.ts';
import { brightnessTargets, effectsOf, hasColor, hasColorTemp } from '../../devices/light/lights.ts';
import { lampsIn } from '../../devices/light/room-lights.ts';
import type { LightRow } from '../../devices/light/room-lights.ts';
import type { RoomScene } from '../../devices/light/scenes.ts';
import type { HomeLamp } from '../../home/home.ts';
import { attributes, html, nothing } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { levelBarHtml, levelBarRowCss } from '../../ui/level-bar.ts';
import { sectionHtml } from '../../ui/section.ts';
import { px, SOFT, TINT, TITLE, TYPE } from '../../ui/styles.ts';
import { lampsShown, together } from './model.ts';

/** Has more to set than on, off and brightness. */
const canAdjust = (hass: HassStates | undefined, { lights }: HomeLamp) =>
  lights.some((id) => hasColorTemp(hass, id) || hasColor(hass, id) || effectsOf(hass, id).length > 0);

const attrs = (what: string, n: number | 'all', label: string) => attributes({ 'data-light': what, 'data-n': n, 'aria-label': label });
const adjust = (n: number | 'all', name: string) =>
  html`<button class="btn round quiet lvb-t" ${attrs('adjust', n, say('Colour of {name}', { name }))}>${haIcon('mdi:tune-variant')}</button>`;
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
    const look = on ? ' on' : '', state = say(on ? 'On' : 'Off');
    return html`<div class="lvb plain${look}" style="--lc:${rgb.join(',')};--lp:${on ? 100 : 0}%"><b></b>${iconHtml}
      <span class="lvb-n">${name}${own && html`<small>${own}</small>`}</span>
      <button class="btn quiet" ${attrs('switch', n, `${say('Toggle {name}', { name })} · ${state}`)}>${state}</button></div>`;
  }
  return levelBarHtml({
    ...bar, level: pct, note: some, value: on ? `${pct}%` : say('Off'), attrs: { 'data-light': 'bar', 'data-n': n },
    ...(canAdjust(hass, lamp) && { endHtml: adjust(n, name) }),
  });
}

/** Everything that is on in the room, or all of it when nothing is. Only for a room with several lamps. It also says when none of them answers. */
function wholeRow(hass: HassStates | undefined, { name, lamps: all }: LightRow) {
  const lamps = lampsShown(hass, all);
  if (lamps.length < 2) return '';
  const bar = {
    name: say('All lights'), label: `${say('All lights')} · ${say('{name} brightness', { name })}`, cls: 'all',
    iconHtml: well('all', say('{name} lights', { name }), 'mdi:lightbulb-group'),
  };
  if (lamps.every((lamp) => lampState(hass, lamp).na)) return levelBarHtml({ ...bar, level: 0, on: false, value: say('Offline'), attrs: { inert: '' } });
  if (!brightnessTargets(hass, lamps.flatMap(({ lights }) => lights)).length) return '';
  const { lit, level, rgb } = together(hass, lamps);
  return levelBarHtml({
    ...bar, level, on: lit > 0, value: lit ? `${level}%` : say('Off'), attrs: { 'data-light': 'bar', 'data-n': 'all' }, ...(rgb && { rgb }),
    ...(lamps.some((lamp) => canAdjust(hass, lamp)) && { endHtml: adjust('all', say('{name} lights', { name })) }),
  });
}

/** So many scenes show at once. The rest are behind More, unless that is only one. */
const FIRST_SCENES = 3;

/** The scenes, those that are used most first (devices/light/scenes.ts). */
function scenesHtml(scenes: readonly RoomScene[]) {
  if (!scenes.length) return '';
  const [shown, more] = scenes.length <= FIRST_SCENES + 1 ? [scenes, []] : [scenes.slice(0, FIRST_SCENES), scenes.slice(FIRST_SCENES)];
  const buttons = (list: readonly RoomScene[]) => list.map(({ id, name }) => html`<button class="btn" data-light="scene" data-e=${id}>${name}</button>`);
  const rest = () => html`<details><summary class="btn" aria-label=${say('More scenes')}>${say('More')}</summary>
    <div class="scn">${buttons(more)}</div></details>`;
  return html`<div class="scn" role="group" aria-label=${say('Scenes')}>${buttons(shown)}${more.length ? rest() : ''}</div>`;
}

/** The open room's name, what its lamps are at, and its switch. */
export function roomHeadHtml(hass: HassStates | undefined, row: LightRow) {
  const { name, icon, lamps: all } = row;
  const lamps = lampsShown(hass, all);
  const { lit, level, rgb } = together(hass, lamps);
  // Off is what those say that answer. The others are counted beside them. A lamp with one bulb that is out answers.
  const missing = lamps.filter((lamp) => lampState(hass, lamp).na).length, away = missing > 0 && missing === lamps.length;
  const some = missing ? ` · ${sayCount(missing, '{n} unavailable|{n} unavailable')}` : '';
  const count = away ? sayCount(missing, '{n} light unavailable|{n} lights unavailable')
    : !all.length && row.apart.length ? say('Each light on its own')
    : lit ? `${say('{n} of {all} on', { n: lit, all: lamps.length })} · ${level}%${some}`
    : `${sayCount(lamps.length, '{n} light · off|{n} lights · off')}${some}`;
  const power = () => html`<button class="btn round${lit ? ' on' : ''}" style="--c:var(--g)" ?disabled=${away}
    ${attrs('switch', 'all', say('Toggle {name} lights', { name }))}>
    ${haIcon('mdi:power')}</button>`;
  return html`<div class="rh" style=${rgb ? `--g:rgb(${rgb.join(',')})` : nothing}><div class="ri${lit ? ' on' : ''}">${haIcon(icon || 'mdi:home')}</div>
    <div class="rt"><b>${name}</b><span>${count}</span></div>
    ${all.length ? power() : ''}</div>`;
}

export const roomHeadCss = `
  .rh{display:flex;align-items:center;gap:${px(12)};margin-bottom:${px(12)}}
  .ri{flex:none;display:grid;place-items:center;--mdc-icon-size:${px(28)};color:${SOFT};transition:color .4s}
  .ri.on{color:var(--g)}
  .rt{flex:1;min-width:0}
  .rt b{display:block;${TITLE};line-height:1.2}
  .rt span{font-size:${TYPE.small};color:${SOFT}}
`;

/** The lamp whose bar has the place of the one for all of them: the only one that goes with the room, or else the only one there. */
function onlyLamp(hass: HassStates | undefined, { lamps, apart }: LightRow) {
  const together = lampsShown(hass, lamps), some = together.length ? together : lampsShown(hass, apart);
  return some.length === 1 ? some[0] : undefined;
}
const numbered = (hass: HassStates | undefined, row: LightRow, lamp: HomeLamp) =>
  lampRow(hass, lamp, lampsIn(row).indexOf(lamp), row.apart.includes(lamp));

/** The bar for the whole room, or for that lamp: what somebody most likely wants of its lights. */
function mainRow(hass: HassStates | undefined, row: LightRow) {
  const only = onlyLamp(hass, row);
  return only ? numbered(hass, row, only) : wholeRow(hass, row);
}

/** That bar with the room's scenes right below it: a section for the top of a card. Nothing for a room without either, or a title. */
export function roomMainHtml(hass: HassStates | undefined, row: LightRow, scenes: readonly RoomScene[], title: Html | string = '') {
  const main = mainRow(hass, row);
  return title || main || scenes.length ? sectionHtml(title, main && html`<div class="lamps">${main}</div>`, scenesHtml(scenes)) : '';
}

/** A section with a bar for each lamp, without the one that has it above. */
export function eachLampHtml(hass: HassStates | undefined, row: LightRow) {
  const only = onlyLamp(hass, row);
  const bars = lampsIn(row).map((lamp) => (lamp === only ? '' : numbered(hass, row, lamp)));
  return bars.some(Boolean) ? sectionHtml(say('Each lamp'), html`<div class="lamps">${bars}</div>`) : '';
}

/** The card gives the box its place. */
export const roomLightsCss = `
  ${levelBarRowCss}
  .lamps{display:grid;gap:${px(8)}}
  .lamps .lvb:has(.lvb-t){grid-template-columns:${px(44)} minmax(0,1fr) auto ${px(44)};padding-right:0}
  .lamps .lvb.plain{padding-right:0;cursor:default}
  .lamps .lvb.plain>b{background:rgba(var(--lc),.14);box-shadow:none}
  .lamps .lvb-t{background:none;border-color:transparent;color:#c9dbee}
  .lamps .lvb.all :is(.lvb-n,.lvb-v){font-weight:600}
  .lamps+.scn{margin-top:${px(12)}}
  .scn{display:flex;flex-wrap:wrap;gap:${px(8)}}
  /* As wide as each other, and as many beside each other as have room for their longest word. */
  .scn .btn{flex:1 1 0;min-width:min-content;padding-inline:${px(8)}}
  .scn details{display:contents}
  .scn details:not([open]) .scn{display:none}
  .scn details:not([open])::details-content{display:none}
  .scn details::details-content,.scn .scn{flex-basis:100%}
  .scn summary{list-style:none}
  .scn summary::-webkit-details-marker{display:none}
  .scn details[open] summary{${TINT}}
`;
