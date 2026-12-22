// The panel's parts as HTML: the header, a room card, and the adjust sheet for one light or group.
// Taps are data-a attributes (index.ts handles them).

import { attrOf, stateObj, stateOf } from '../../shared/ha.ts';
import type { HassStates } from '../../shared/ha.ts';
import { HUE_SCALE, WARMTH_SCALE, levelBarHtml } from '../../shared/level-bar.ts';
import { WARM_RGB, WARM_WHITE, brightnessPct, hasColor, hasColorTemp, isDimmable, lightColor, lightRgb } from '../../shared/lights.ts';
import { clamp } from '../../shared/num.ts';
import { esc } from '../../shared/text.ts';
import { SCENE_ICONS } from '../../shared/scenes.ts';
import type { RoomScene } from '../../shared/scenes.ts';
import { SWATCHES, WHITES } from './config.ts';
import type { LightRoom } from './config.ts';
import { isOn } from './model.ts';
import type { LightItem } from './model.ts';

/** Header: how many lights are on, and the buttons for all lights. */
export function headHtml(hass: HassStates, rooms: LightRoom[], lights: string[]) {
  const on = lights.filter((id) => isOn(hass, id)).length;
  const offline = lights.filter(id => ['unknown','unavailable'].includes(stateOf(hass,id))).length;
  const litRooms = rooms.filter((r) => [r.group].concat(r.extra || []).some((id) => isOn(hass, id))).length;
  return [
    `<div><div class="h1 name">Lights</div><div class="h2">${on ? `${on} of ${lights.length} lights on in ${litRooms} room${litRooms === 1 ? '' : 's'}` : offline ? offline + ' offline' : 'Everything is off'}</div></div>`,
    '<div class="chips">',
    '<button class="chip" data-a="dim"><ha-icon icon="mdi:brightness-4"></ha-icon>Dim to 30%</button>',
    '<button class="chip" data-a="warm"><ha-icon icon="mdi:white-balance-incandescent"></ha-icon>Warm white</button>',
    '<button class="chip" data-a="bright"><ha-icon icon="mdi:brightness-7"></ha-icon>Bright &amp; cool</button>',
    '<button class="chip" data-a="alloff"><ha-icon icon="mdi:power"></ha-icon>All lights off</button>',
    '</div>',
  ].join('');
}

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
    `<div class="dot"><ha-icon icon="${on ? 'mdi:lightbulb-on' : 'mdi:lightbulb-outline'}"></ha-icon></div>`,
    `<div class="lx"><div class="ln">${esc(item.name)}</div><div class="lp">${item.n > 1 ? `${item.n} bulbs · ` : ''}${status}</div></div>`,
    dimmable && !na ? `<button class="rb tb" data-a="sheet" data-e="${esc(id)}" aria-label="Adjust"><ha-icon icon="mdi:tune-variant"></ha-icon></button>` : '',
    '</div>',
  ].join('');
}

/** A room card: name and how many lights are on, power, brightness, scenes, a tile per light. */
interface RoomView {
  members: string[];
  items: LightItem[];
  scenes: RoomScene[];
  allScenes: boolean;
}

export function roomHtml(hass: HassStates, room: LightRoom, i: number, x: RoomView) {
  const lit = x.members.filter((id) => isOn(hass, id));
  const groupOn = isOn(hass, room.group);
  const on = lit.length > 0 || groupOn;
  const color = on ? lightColor(hass, groupOn ? room.group : lit[0]) : WARM_WHITE;
  const rgb = on ? lightRgb(hass, groupOn ? room.group : lit[0]) : WARM_RGB;
  const pct = groupOn ? brightnessPct(hass, room.group) : lit.length ? Math.round(lit.reduce((sum, id) => sum + brightnessPct(hass, id), 0) / lit.length) : 0;
  const items = x.items;
  const scenes = x.scenes;
  const sceneList = x.allScenes || scenes.length <= 6 ? scenes : scenes.slice(0, 5);
  const more =
    scenes.length > 6
      ? `<button class="pill sc dash" data-a="smore" data-i="${i}"><ha-icon icon="${x.allScenes ? 'mdi:chevron-up' : 'mdi:dots-horizontal'}"></ha-icon><span>${x.allScenes ? 'Less' : `+${scenes.length - 5} more`}</span></button>`
      : '';
  return [
    `<div class="card room ${on ? 'on' : ''}" id="r-${i}" style="--g:${color}">`,
    `<div class="rh"><div class="ri"><ha-icon icon="${esc(room.icon || 'mdi:home')}"></ha-icon></div>`,
    `<div class="rt" data-a="sheet" data-e="${esc(room.group)}"><b>${esc(room.name)}</b><span>${lit.length ? `${items.filter((it) => isOn(hass, it.id)).length} of ${items.length} on · ${pct}%` : `${items.length} light${items.length === 1 ? '' : 's'} · off`}</span></div>`,
    `<button class="rb" data-a="sheet" data-e="${esc(room.group)}" aria-label="Adjust room"><ha-icon icon="mdi:tune-variant"></ha-icon></button>`,
    `<button class="pw ${on ? 'on' : ''}" data-a="room" data-i="${i}" aria-label="Toggle room"><ha-icon icon="mdi:power"></ha-icon></button></div>`,
    isDimmable(hass, room.group)
      ? levelBarHtml({ level: pct, rgb, on, icon: 'mdi:brightness-6', name: 'Brightness', label: `${room.name} brightness`, value: on ? `${pct}%` : 'Off', attrs: `data-lv="bri" data-e="${esc(room.group)}"` })
      : '',
    scenes.length
      ? `<div class="scn">${sceneList.map((s) => `<button class="pill sc" data-a="scene" data-e="${esc(s.id)}" data-n="${esc(s.nm)}" title="${esc(s.nm)}"><ha-icon icon="${SCENE_ICONS[s.k] || 'mdi:palette'}"></ha-icon><span>${esc(s.nm)}</span></button>`).join('')}${more}</div>`
      : '',
    `<div class="lts">${items.map((it) => tileHtml(hass, it)).join('')}</div></div>`,
  ].join('');
}

/** A white button's colour: from candle orange to daylight blue. */
const whiteColor = (kelvin: number) => {
  const f = clamp((kelvin - 2e3) / 4500, 0, 1);
  const cool = [214, 230, 255];
  return `rgb(${[255, 166, 87].map((v, k) => Math.round(v + ((cool[k] ?? v) - v) * f)).join(',')})`;
};

/** The adjust sheet for a light or group: power, brightness, warmth, colour, effect. Tap outside to close. */
export function sheetHtml(hass: HassStates, id: string) {
  const st = stateObj(hass, id);
  if (!st) return '';
  const on = st.state === 'on';
  const pct = brightnessPct(hass, id);
  const lo = Number(attrOf(hass, id, 'min_color_temp_kelvin') || 2e3);
  const hi = Number(attrOf(hass, id, 'max_color_temp_kelvin') || 6500);
  const kelvin = clamp(Number(attrOf(hass, id, 'color_temp_kelvin') || Math.round((lo + hi) / 2)), lo, hi);
  const hs = attrOf(hass, id, 'hs_color');
  const hue = Array.isArray(hs) ? Math.round(hs[0]) : 30;
  const reportedEffects = attrOf(hass, id, 'effect_list');
  const allEffects = Array.isArray(reportedEffects) ? reportedEffects.filter((value: unknown): value is string => typeof value === 'string') : [];
  const effects = allEffects.indexOf('off') > -1 ? allEffects : []; // only lights whose effects can be turned off
  const effect = attrOf(hass, id, 'effect') || 'off';
  const groupIds = attrOf(hass, id, 'entity_id');
  const whites = WHITES.filter((w) => w[0] >= lo - 50 && w[0] <= hi + 50);
  return [
    `<div class="ov" data-a="close"><div class="sheet" style="--g:${lightColor(hass, id)}" data-a="noop">`,
    '<button class="x" data-a="close" aria-label="Close"><ha-icon icon="mdi:close"></ha-icon></button>',
    `<div class="sh"><button class="pw ${on ? 'on' : ''}" data-a="lt" data-e="${esc(id)}" aria-label="Toggle"><ha-icon icon="mdi:power"></ha-icon></button>`,
    `<div class="rt" data-a="info" data-e="${esc(id)}"><b>${esc(st.attributes?.friendly_name || id)}</b><span>${Array.isArray(groupIds) ? `${groupIds.length} lights · ` : ''}${on ? (isDimmable(hass, id) ? `${pct}%` : 'On') : 'Off'}</span></div></div>`,
    isDimmable(hass, id)
      ? levelBarHtml({ level: on ? pct : 0, rgb: lightRgb(hass, id), on, icon: 'mdi:brightness-6', name: 'Brightness', value: on ? `${pct}%` : 'Off', attrs: `data-lv="bri" data-e="${esc(id)}"` })
      : '',
    hasColorTemp(hass, id)
      ? `${levelBarHtml({ level: ((kelvin - lo) / (hi - lo || 1)) * 100, scale: WARMTH_SCALE, icon: 'mdi:thermometer', name: 'Warmth', label: 'Colour temperature', note: `${lo}K – ${hi}K`, value: `${kelvin}K`, attrs: `data-lv="ctk" data-lo="${lo}" data-hi="${hi}" data-step="50" data-e="${esc(id)}"` })}<div class="wb">${whites.map((w) => `<button style="background:${whiteColor(w[0])}" data-a="kel" data-e="${esc(id)}" data-k="${w[0]}">${w[1]}</button>`).join('')}</div>`
      : '',
    hasColor(hass, id)
      ? `${levelBarHtml({ level: (hue / 360) * 100, scale: HUE_SCALE, icon: 'mdi:palette', name: 'Colour', label: 'Hue', value: '', attrs: `data-lv="hue" data-lo="0" data-hi="360" data-e="${esc(id)}"` })}<div class="sw">${SWATCHES.map((c) => `<button class="swb" style="background:hsl(${c[0]},${c[1]}%,58%)" data-a="hs" data-e="${esc(id)}" data-h="${c[0]}" data-s="${c[1]}" aria-label="Colour"></button>`).join('')}</div>`
      : '',
    effects.length
      ? `<div class="lbl"><span>Effect</span></div><div class="selw"><select data-fx="${esc(id)}">${effects.map((e) => `<option value="${esc(e)}" ${e === effect ? 'selected' : ''}>${esc(e === 'off' ? 'None' : e.charAt(0).toUpperCase() + e.slice(1).replace(/_/g, ' '))}</option>`).join('')}</select><ha-icon icon="mdi:chevron-down"></ha-icon></div>`
      : '',
    '</div></div>',
  ].join('');
}
