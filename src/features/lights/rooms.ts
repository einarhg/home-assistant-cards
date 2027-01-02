// Every room's light as a bar: what its lit lamps are at together, its switch, and a button for each lamp. The Lights page
// lists them, and the Home Map lays them over its plan. What they do is rooms-controls.ts.

import type { HassStates } from '../../core/ha.ts';
import { say, sayCount } from '../../core/say.ts';
import { lampState } from '../../devices/light/lamps.ts';
import { lampsIn } from '../../devices/light/room-lights.ts';
import type { LightRow } from '../../devices/light/room-lights.ts';
import { html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { levelBarHtml } from '../../ui/level-bar.ts';
import { NAVY, px, SKY, SOFT, TYPE } from '../../ui/styles.ts';
import { together } from './model.ts';

/** A button that switches one lamp of a room, in the lamp's colour. */
function lampButton(lamp: LightRow['lamps'][number], { on, na, rgb }: ReturnType<typeof lampState>, row: number, n: number) {
  const { name } = lamp;
  return html`<button class="btn round lamp${on ? ' on' : ''}${na ? ' dis' : ''}" style="--c:rgb(${rgb.join(',')})"
    ?disabled=${na} data-rooms="lamp" data-i=${row} data-n=${n}
    title=${name} aria-label=${na ? say('{name} is offline', { name }) : say(on ? '{name} off [tap]' : '{name} on [tap]', { name })}
    >${haIcon(lamp.icon || 'mdi:lightbulb')}</button>`;
}

/** A room's bar. `i` is its place in the list of rooms, `shown` whether it is the open one. */
export function roomBarHtml(hass: HassStates | undefined, row: LightRow, i: number, shown: boolean) {
  const all = lampsIn(row);
  const states = all.map((lamp) => lampState(hass, lamp));
  const { level, rgb } = together(hass, row.lamps);
  const { name } = row;
  const away = row.lamps.length > 0 && row.lamps.every(lamp => lampState(hass, lamp).na);
  // Not in its name or its level: those fly into the label on the plan (cards/floorplan-panel/room-tiles.ts).
  const missing = away ? 0 : row.lamps.filter((lamp) => !lamp.hideOffline && lampState(hass, lamp).na).length;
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
    level, on: level > 0, disabled: away, name, label: say('{name} brightness', { name }),
    value: away ? say('Offline') : level ? `${level}%` : say('Off'),
    ...(lamps.length && { belowHtml: html`${lamps}${missing ? html`<small>${sayCount(missing, '{n} unavailable|{n} unavailable')}</small>` : ''}` }),
    ...(rgb && { rgb }), cls: shown ? 'sel' : '', attrs: { 'data-rooms': 'bar', 'data-i': i },
    iconHtml: html`<button class="btn round lvb-i${level ? ' on' : ''}" style="--c:rgb(var(--lc))" data-rooms="switch" data-i=${i}
        ?disabled=${away} aria-label=${away ? say('{name} is offline', { name }) : tap}>${haIcon(row.icon || 'mdi:lightbulb')}</button>`,
  });
}

/** The buttons for every light that is on. */
export const everyLightHtml = (names: Readonly<Record<'dim' | 'warm' | 'bright' | 'alloff', string>>, only?: readonly string[]) => html`${([
  ['dim', 'brightness-4'], ['warm', 'white-balance-incandescent'], ['bright', 'brightness-7'], ['alloff', 'power'],
] as const).filter(([action]) => !only || only.includes(action))
  .map(([action, icon]) => html`<button class="btn" data-rooms=${action}>${haIcon('mdi:' + icon)}<span>${names[action]}</span></button>`)}`;

/** How a lamp's button looks on the plan: a dark disc, and one of the lamp's colour (--lc) when it is on, because there it is the lamp. */
export const lampLookCss = (sel: string) => `
  ${sel}{border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;background:${NAVY}e0;
    border:1px solid #daecff30;color:${SOFT};
    transition:opacity .65s,background .5s,color .5s,box-shadow .5s,border-color .5s}
  ${sel}.on{background:rgba(var(--lc),.9);color:#1a1208;border-color:rgba(255,255,255,.7)}
  ${sel}.na{opacity:.35}`;

/** Goes after levelBarRowCss. The card gives .rooms its columns and its bars their height. */
export const roomBarsCss = `
  .rooms{display:grid;gap:${px(10)}}
  .rooms .lvb{grid-template:"i n v" auto "i b b" auto/auto minmax(0,1fr) auto;align-content:center;gap:${px(6)} ${px(12)};
      padding:${px(8)} ${px(16)} ${px(8)} ${px(12)}}
  .rooms .lvb.sel{outline:2px solid ${SKY};outline-offset:-2px}
  .rooms .lvb-i{grid-area:i;width:${px(44)};height:${px(44)}}
  .rooms .lvb-n{grid-area:n;font-weight:600}
  .rooms .lvb-v{grid-area:v}
  .rooms .lvb-b{grid-area:b;display:flex;flex-wrap:wrap;align-items:center;gap:${px(6)}}
  .rooms .lvb-b small{color:${SOFT};font-size:${TYPE.small}}
  .rooms .lamp{flex:none;width:${px(42)};height:${px(42)}}
  .rooms .lamp ha-icon{--mdc-icon-size:${px(21)}}
`;
