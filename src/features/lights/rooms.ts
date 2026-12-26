// Every room's light as a bar: what its lit lamps are at together, its switch, and a button for each lamp. The Lights page
// lists them, and the Home Map lays them over its plan. What they do is rooms-controls.ts.

import type { HassStates } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { lampState } from '../../devices/light/lamps.ts';
import { lampsIn } from '../../devices/light/room-lights.ts';
import type { LightRow } from '../../devices/light/room-lights.ts';
import { html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { levelBarHtml } from '../../ui/level-bar.ts';
import { SKY } from '../../ui/styles.ts';
import { together } from './model.ts';

/** A button that switches one lamp of a room, in the lamp's colour. */
function lampButton(lamp: LightRow['lamps'][number], { on, na, rgb }: ReturnType<typeof lampState>, row: number, n: number) {
  const { name } = lamp;
  return html`<button class="lamp${on ? ' on' : ''}${na ? ' na' : ''}" style="--lc:${rgb.join(',')}" data-rooms="lamp" data-i=${row} data-n=${n}
    title=${name} aria-label=${say(on ? '{name} off [tap]' : '{name} on [tap]', { name })}>${haIcon(lamp.icon || 'mdi:lightbulb')}</button>`;
}

/** A room's bar. `i` is its place in the list of rooms, `shown` whether it is the open one. */
export function roomBarHtml(hass: HassStates | undefined, row: LightRow, i: number, shown: boolean) {
  const all = lampsIn(row);
  const states = all.map((lamp) => lampState(hass, lamp));
  const { level, rgb } = together(hass, row.lamps);
  const { name } = row;
  const tap = say(level ? '{name} lights off [tap]' : '{name} lights on [tap]', { name });
  const lamps = all.flatMap((lamp, n) => (states[n]!.na && lamp.hideOffline ? [] : [lampButton(lamp, states[n]!, i, n)]));
  // The home has taken every lamp out of the room's button: each has only its own.
  if (!row.lamps.length && all.length) {
    return levelBarHtml({
      disabled: true, level: 0, name, value: say('On its own'), belowHtml: html`${lamps}`, cls: shown ? 'sel' : '',
      attrs: { 'data-rooms': 'bar', 'data-i': i },
      iconHtml: html`<span class="lvb-i">${haIcon(row.icon || 'mdi:lightbulb')}</span>`,
    });
  }
  return levelBarHtml({
    level, on: level > 0, name, label: say('{name} brightness', { name }), value: level ? `${level}%` : say('Off'),
    ...(lamps.length && { belowHtml: html`${lamps}` }), ...(rgb && { rgb }), cls: shown ? 'sel' : '', attrs: { 'data-rooms': 'bar', 'data-i': i },
    iconHtml: html`<button class="lvb-i" data-rooms="switch" data-i=${i} aria-label=${tap}>${haIcon(row.icon || 'mdi:lightbulb')}</button>`,
  });
}

/** The buttons for every light that is on. */
export const everyLightHtml = (names: Readonly<Record<'dim' | 'warm' | 'bright' | 'alloff', string>>, only?: readonly string[]) => html`${([
  ['dim', 'brightness-4'], ['warm', 'white-balance-incandescent'], ['bright', 'brightness-7'], ['alloff', 'power'],
] as const).filter(([action]) => !only || only.includes(action))
  .map(([action, icon]) => html`<button class="pill" data-rooms=${action}>${haIcon('mdi:' + icon)}<span>${names[action]}</span></button>`)}`;

/** How a lamp's button looks, on the plan and in a bar: a dark disc, and one of the lamp's colour (--lc) when it is on. */
export const lampLookCss = (sel: string) => `
  ${sel}{border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;background:rgba(10,16,36,.55);
    border:1px solid rgba(255,255,255,.18);color:rgba(255,255,255,.55);
    transition:opacity .65s,background .5s,color .5s,box-shadow .5s,border-color .5s}
  ${sel}.on{background:rgba(var(--lc),.9);color:#1a1208;border-color:rgba(255,255,255,.7)}
  ${sel}.na{opacity:.35}`;

/** Goes after levelBarRowCss. The card gives .rooms its columns and its bars their height. */
export const roomBarsCss = `
  .rooms{display:grid;gap:10px}
  .rooms .lvb{grid-template:"i n v" auto "i b b" auto/auto minmax(0,1fr) auto;align-content:center;gap:6px 12px;padding:8px 16px 8px 12px;border-radius:20px}
  .rooms .lvb.sel{outline:2px solid ${SKY};outline-offset:-1px}
  .rooms :is(.lvb,button):focus-visible{outline:2px solid ${SKY};outline-offset:2px}
  .rooms .lvb-i{grid-area:i;width:var(--room-icon,48px);height:var(--room-icon,48px);--mdc-icon-size:calc(var(--room-icon,48px)*.48)}
  .rooms .lvb-i ha-icon{--mdc-icon-size:inherit}
  .rooms .lvb-n{grid-area:n;font-size:17px;opacity:1}
  .rooms .lvb-v{grid-area:v;font-size:18px}
  .rooms .lvb-b{grid-area:b;display:flex;gap:6px;min-height:var(--room-lamp,36px)}
  ${lampLookCss('.lamp')}
  .lamp{flex:0 1 var(--room-lamp,36px);min-width:0;aspect-ratio:1;align-self:center;--mdc-icon-size:calc(var(--room-lamp,36px)*.52)}
  .lamp.on{box-shadow:0 0 10px rgba(var(--lc),.5)}
  .lamp:active{scale:.9}
`;
