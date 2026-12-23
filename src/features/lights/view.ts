// The panel's parts as HTML: the list of rooms, the open room's card, the buttons for every light, and the adjust
// sheet for one light or group.
// Taps are data-a attributes (panel.ts handles them).

import { attrOf, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { haIcon } from '../../ui/icon.ts';
import { HUE_SCALE, WARMTH_SCALE, levelBarHtml } from '../../ui/level-bar.ts';
import { lampState } from '../../devices/light/lamps.ts';
import {
  WARM_RGB, WARM_WHITE, brightnessPct, hasColor, hasColorTemp, isDimmable, lightColor, lightRgb,
} from '../../devices/light/lights.ts';
import { clamp } from '../../core/num.ts';
import { cap, esc } from '../../core/text.ts';
import type { RoomScene } from '../../devices/light/scenes.ts';
import { SWATCHES, WHITES } from './choices.ts';
import { isOn } from './model.ts';
import type { LightItem, LightRoom, LightRow } from './model.ts';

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
  const lit = states.filter(({ on }) => on);
  const level = lit.length ? Math.round(lit.reduce((sum, { pct }) => sum + pct, 0) / lit.length) : 0;
  const lamps = row.lamps.map((lamp, n) => (states[n]!.na && lamp.hideOffline ? '' : lampButton(lamp, states[n]!, i, n))).join('');
  return levelBarHtml({
    level, on: level > 0, name: row.name, label: `${row.name} brightness`, note: lamps, value: level ? `${level}%` : 'Off',
    ...(lit[0] && { rgb: lit[0].rgb }), cls: shown ? 'sel' : '', attrs: `data-a="pick" data-i="${i}"`,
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

/** One light tile: tap = on/off, hold = adjust sheet, the tune button = adjust sheet. */
function tileHtml(hass: HassStates, item: LightItem) {
  const id = item.id;
  const state = stateOf(hass, id);
  const on = state === 'on';
  const na = state === 'unavailable';
  const dimmable = isDimmable(hass, id);
  const status = na ? 'Unavailable' : on ? (dimmable ? `${brightnessPct(hass, id)}%` : 'On') : 'Off';
  return [
    `<div class="lt ${on ? 'on' : ''} ${na ? 'na' : ''}" style="--g:${lightColor(hass, id)}" data-a="lt" data-e="${esc(id)}">`,
    `<div class="dot">${haIcon(on ? 'mdi:lightbulb-on' : 'mdi:lightbulb-outline')}</div>`,
    `<div class="lx"><div class="ln">${esc(item.name)}</div><div class="lp">${item.n > 1 ? `${item.n} bulbs · ` : ''}${status}</div></div>`,
    dimmable && !na ? `<button class="rb tb" data-a="sheet" data-e="${esc(id)}" aria-label="Adjust">${haIcon('mdi:tune-variant')}</button>` : '',
    '</div>',
  ].join('');
}

interface RoomView {
  members: string[];
  items: LightItem[];
  scenes: RoomScene[];
  allScenes: boolean;
}

/** The bar for the brightness of a light or group. */
const brightnessBar = (id: string, pct: number, on: boolean, rgb: number[], label?: string) => levelBarHtml({
  level: pct, rgb, on, icon: 'mdi:brightness-6', name: 'Brightness', ...(label && { label }), value: on ? `${pct}%` : 'Off',
  attrs: `data-lv="bri" data-e="${esc(id)}"`,
});

/** The room's scenes, and a button for the rest when there are many. */
function scenesHtml(scenes: RoomScene[], all: boolean) {
  if (!scenes.length) return '';
  const many = scenes.length > 6;
  const buttons = (many && !all ? scenes.slice(0, 5) : scenes).map(({ id, name, icon }) => [
    `<button class="pill sc" data-a="scene" data-e="${esc(id)}" data-n="${esc(name)}" title="${esc(name)}">`,
    `${haIcon(icon)}<span>${esc(name)}</span></button>`,
  ].join('')).join('');
  const rest = `${haIcon(all ? 'mdi:chevron-up' : 'mdi:dots-horizontal')}<span>${all ? 'Less' : `+${scenes.length - 5} more`}</span>`;
  return `<div class="scn">${buttons}${many ? `<button class="pill sc dash" data-a="smore">${rest}</button>` : ''}</div>`;
}

/** A room card: name and how many lights are on, power, brightness, scenes, a tile per light. */
export function roomHtml(hass: HassStates, room: LightRoom, { members, items, scenes, allScenes }: RoomView) {
  const lit = members.filter((id) => isOn(hass, id));
  const groupOn = isOn(hass, room.light);
  const on = lit.length > 0 || groupOn;
  const leading = groupOn ? room.light : lit[0];
  const average = () => Math.round(lit.reduce((sum, id) => sum + brightnessPct(hass, id), 0) / lit.length);
  const pct = groupOn ? brightnessPct(hass, room.light) : lit.length ? average() : 0;
  const count = lit.length ? `${items.filter(({ id }) => isOn(hass, id)).length} of ${items.length} on · ${pct}%`
    : `${items.length} light${items.length === 1 ? '' : 's'} · off`;
  const sheet = `data-a="sheet" data-e="${esc(room.light)}"`;
  return [
    `<div class="card room ${on ? 'on' : ''}" style="--g:${on ? lightColor(hass, leading) : WARM_WHITE}">`,
    `<div class="rh"><div class="ri">${haIcon(room.icon || 'mdi:home')}</div>`,
    `<div class="rt" ${sheet}><b>${esc(room.name)}</b><span>${count}</span></div>`,
    `<button class="rb" ${sheet} aria-label="Adjust room">${haIcon('mdi:tune-variant')}</button>`,
    `<button class="pw ${on ? 'on' : ''}" data-a="room" aria-label="Toggle room">${haIcon('mdi:power')}</button></div>`,
    isDimmable(hass, room.light) ? brightnessBar(room.light, pct, on, on ? lightRgb(hass, leading) : WARM_RGB, `${room.name} brightness`) : '',
    scenesHtml(scenes, allScenes),
    `<div class="lts">${items.map((it) => tileHtml(hass, it)).join('')}</div></div>`,
  ].join('');
}

/** A white button's colour: from candle orange to daylight blue. */
const whiteColor = (kelvin: number) => {
  const f = clamp((kelvin - 2e3) / 4500, 0, 1);
  const cool = [214, 230, 255];
  return `rgb(${[255, 166, 87].map((v, k) => Math.round(v + ((cool[k] ?? v) - v) * f)).join(',')})`;
};

/** Warmth: a bar, and a button for each white the light can make. */
function warmthHtml(hass: HassStates, id: string) {
  const lo = Number(attrOf(hass, id, 'min_color_temp_kelvin') || 2e3);
  const hi = Number(attrOf(hass, id, 'max_color_temp_kelvin') || 6500);
  const kelvin = clamp(Number(attrOf(hass, id, 'color_temp_kelvin') || Math.round((lo + hi) / 2)), lo, hi);
  const bar = levelBarHtml({
    level: ((kelvin - lo) / (hi - lo || 1)) * 100, scale: WARMTH_SCALE, icon: 'mdi:thermometer', name: 'Warmth', label: 'Colour temperature',
    note: `${lo}K – ${hi}K`, value: `${kelvin}K`, attrs: `data-lv="ctk" data-lo="${lo}" data-hi="${hi}" data-step="50" data-e="${esc(id)}"`,
  });
  const whites = WHITES.filter(([white]) => white >= lo - 50 && white <= hi + 50)
    .map(([white, name]) => `<button style="background:${whiteColor(white)}" data-a="kel" data-e="${esc(id)}" data-k="${white}">${name}</button>`);
  return `${bar}<div class="wb">${whites.join('')}</div>`;
}

/** Colour: a bar with the whole wheel, and a button for each colour that is ready to pick. */
function colourHtml(hass: HassStates, id: string) {
  const hs = attrOf(hass, id, 'hs_color');
  const hue = Array.isArray(hs) ? Math.round(hs[0]) : 30;
  const bar = levelBarHtml({
    level: (hue / 360) * 100, scale: HUE_SCALE, icon: 'mdi:palette', name: 'Colour', label: 'Colour', value: '',
    attrs: `data-lv="colour" data-lo="0" data-hi="360" data-e="${esc(id)}"`,
  });
  const swatches = SWATCHES.map(([h, s]) => [
    `<button class="swb" style="background:hsl(${h},${s}%,58%)" data-a="hs" data-e="${esc(id)}" data-h="${h}" data-s="${s}"`,
    ' aria-label="Colour"></button>',
  ].join(''));
  return `${bar}<div class="sw">${swatches.join('')}</div>`;
}

/** The light's effects, if it can turn them off again. */
function effectsHtml(hass: HassStates, id: string) {
  const reported = attrOf(hass, id, 'effect_list');
  const effects = Array.isArray(reported) ? reported.filter((value: unknown): value is string => typeof value === 'string') : [];
  if (!effects.includes('off')) return '';
  const now = attrOf(hass, id, 'effect') || 'off';
  const options = effects.map((effect) =>
    `<option value="${esc(effect)}" ${effect === now ? 'selected' : ''}>${esc(effect === 'off' ? 'None' : cap(effect).replace(/_/g, ' '))}</option>`);
  return [
    `<div class="lbl"><span>Effect</span></div><div class="selw"><select data-fx="${esc(id)}">${options.join('')}</select>`,
    haIcon('mdi:chevron-down'), '</div>',
  ].join('');
}

/** The adjust sheet for a light or group: power, brightness, warmth, colour, effect. Tap outside to close. */
export function sheetHtml(hass: HassStates, id: string) {
  const st = stateObj(hass, id);
  if (!st) return '';
  const on = st.state === 'on';
  const pct = brightnessPct(hass, id);
  const dimmable = isDimmable(hass, id);
  const members = attrOf(hass, id, 'entity_id');
  const count = Array.isArray(members) ? `${members.length} lights · ` : '';
  return [
    `<div class="ov" data-a="close"><div class="sheet" style="--g:${lightColor(hass, id)}" data-a="noop">`,
    `<button class="x" data-a="close" aria-label="Close">${haIcon('mdi:close')}</button>`,
    `<div class="sh"><button class="pw ${on ? 'on' : ''}" data-a="lt" data-e="${esc(id)}" aria-label="Toggle">${haIcon('mdi:power')}</button>`,
    `<div class="rt" data-a="info" data-e="${esc(id)}"><b>${esc(st.attributes?.friendly_name || id)}</b>`,
    `<span>${count}${!on ? 'Off' : dimmable ? `${pct}%` : 'On'}</span></div></div>`,
    dimmable ? brightnessBar(id, on ? pct : 0, on, lightRgb(hass, id)) : '',
    hasColorTemp(hass, id) ? warmthHtml(hass, id) : '',
    hasColor(hass, id) ? colourHtml(hass, id) : '',
    effectsHtml(hass, id),
    '</div></div>',
  ].join('');
}
