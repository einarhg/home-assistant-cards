// The Lights panel as HTML: the list of rooms, the head of the open one, and the buttons for every light. The open room's
// lamps and scenes are room.ts. Taps are data-a attributes (panel.ts handles them).

import type { HassStates } from '../../core/ha.ts';
import { esc } from '../../core/text.ts';
import { lampState } from '../../devices/light/lamps.ts';
import { haIcon } from '../../ui/icon.ts';
import { levelBarHtml } from '../../ui/level-bar.ts';
import { lampsShown, together } from './model.ts';
import type { LightRow } from './model.ts';

/** A button that switches one lamp of a room. */
function lampButton(lamp: LightRow['lamps'][number], { on, na, rgb }: ReturnType<typeof lampState>, row: number, n: number) {
  const name = esc(lamp.name);
  return [
    `<button class="fx${on ? ' on' : ''}${na ? ' na' : ''}"${on ? ` style="--fc:${rgb.join(',')}"` : ''} data-a="lamp" data-i="${row}" data-n="${n}"`,
    ` title="${name}" aria-label="${name} ${on ? 'off' : 'on'}">${haIcon(lamp.icon || 'mdi:lightbulb')}</button>`,
  ].join('');
}

/** A room as a level bar: what its lit lamps are at together, with a button for each lamp. */
function rowHtml(row: LightRow, i: number, states: ReturnType<typeof lampState>[], shown: boolean) {
  const { level, rgb } = together(states);
  const lamps = row.lamps.map((lamp, n) => (states[n]!.na && lamp.hideOffline ? '' : lampButton(lamp, states[n]!, i, n))).join('');
  return levelBarHtml({
    level, on: level > 0, name: row.name, label: `${row.name} brightness`, note: lamps, value: level ? `${level}%` : 'Off',
    ...(rgb && { rgb }), cls: shown ? 'sel' : '', attrs: `data-a="pick" data-i="${i}"`,
    iconHtml: [
      `<button class="lvb-i" data-a="switch" data-i="${i}" aria-label="${esc(row.name)} lights ${level ? 'off' : 'on'}">`,
      haIcon(row.icon || 'mdi:lightbulb'), '</button>',
    ].join(''),
  });
}

/**
 * The rooms, a level bar each: tap to open the room beside the list, drag sideways to dim it, its icon switches it,
 * and a small button per lamp switches the lamp.
 */
export function listHtml(hass: HassStates, rows: LightRow[], shown: string) {
  const states = rows.map((row) => row.lamps.map((lamp) => lampState(hass, lamp)));
  const on = states.flat().filter((lamp) => lamp.on).length;
  const offline = states.flat().filter((lamp) => lamp.na).length;
  return [
    `<div class="ttl"><span>Lights<small>${on ? `${on} on` : offline ? `${offline} offline` : 'All off'}</small></span>`,
    '<button class="pill" data-a="alloff">All off</button></div>',
    `<div class="rows">${rows.map((row, i) => rowHtml(row, i, states[i]!, row.id === shown)).join('')}</div>`,
  ].join('');
}

/** The buttons for every light that is on. */
export const everyHtml = `<div class="ttl"><span>Every light that is on</span></div><div class="every">${[
  ['dim', 'brightness-4', 'Dim to 30%'],
  ['warm', 'white-balance-incandescent', 'Warm white'],
  ['bright', 'brightness-7', 'Bright &amp; cool'],
  ['alloff', 'power', 'All off'],
].map(([action, icon, name]) => `<button class="pill" data-a="${action}">${haIcon('mdi:' + icon)}<span>${name}</span></button>`).join('')}</div>`;

/** The open room's name, what its lamps are at, and its switch. */
export function roomHeadHtml(hass: HassStates, { name, icon, lamps: all }: LightRow) {
  const lamps = lampsShown(hass, all);
  const { lit, level, rgb } = together(lamps.map((lamp) => lampState(hass, lamp)));
  const count = lit ? `${lit} of ${lamps.length} on · ${level}%` : `${lamps.length} light${lamps.length === 1 ? '' : 's'} · off`;
  return [
    `<div class="rh"${rgb ? ` style="--g:rgb(${rgb.join(',')})"` : ''}><div class="ri${lit ? ' on' : ''}">${haIcon(icon || 'mdi:home')}</div>`,
    `<div class="rt"><b>${esc(name)}</b><span>${count}</span></div>`,
    `<button class="pw${lit ? ' on' : ''}" data-light="switch" data-n="all" aria-label="Toggle ${esc(name)} lights">${haIcon('mdi:power')}</button></div>`,
  ].join('');
}
