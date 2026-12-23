// The room sheet as HTML: its head (name, temperature, someone here), and its sections (cleaning, scenes, lights,
// thermostat, and whatever devices the room has).

import { attrOf, canLock, stateObj, stateOf, stateText } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { oneDecimal } from '../../core/num.ts';
import { cap, esc } from '../../core/text.ts';
import { wordsOf } from '../../devices/appliance/index.ts';
import { modeName } from '../../devices/climate/thermostat.ts';
import { coverPosition } from '../../devices/cover.ts';
import { readHeater } from '../../devices/heater.ts';
import { brightnessTargets } from '../../devices/light/lights.ts';
import { sceneIds } from '../../devices/light/scenes.ts';
import { readVacuum, roomZones } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { devicesIn, devicesOf } from '../../home/home.ts';
import type { MapRoom } from '../../home/home.ts';
import { levelBarHtml } from '../../ui/level-bar.ts';
import { u } from '../../ui/styles.ts';
import type { PlanModel } from './model.ts';

const kv = (icon: string, label: string, right: string) => `<div class="kv"><div class="k"><ha-icon icon="${icon}"></ha-icon>${label}</div>${right}</div>`;

const section = (title: string, body: string) => `<div class="sec"><div class="h">${title}</div>${body}</div>`;

export function sheetHeadHtml(model: PlanModel, room: MapRoom, ri: number, lights: { anyOn: boolean; ids: string[] }) {
  const { temp, humidity } = model.readings(room);
  const [appliance] = model.appliances(room);
  const count = room.lamps.length;
  const sub = temp != null ? `${oneDecimal(temp)}°${humidity != null ? ` · ${Math.round(humidity)}%` : ''}`
    : appliance && !count ? esc(model.applianceText(appliance)) : `${count} light${count === 1 ? '' : 's'}`;
  const power = lights.ids.length
    ? `<button class="rb room-power" aria-label="Toggle ${esc(room.name)} lights" aria-pressed="${lights.anyOn}" ${lights.anyOn ? `data-roff="${ri}"` : 'data-act="roompower"'}><ha-icon icon="mdi:power"></ha-icon></button>`
    : '';
  return `<div class="ttl">${esc(room.name)}<div class="sub">${sub}${model.occupancy(room) === 'occupied' ? ' · Occupied' : ''}</div></div>${power}<button class="x" data-act="close" aria-label="Close"><ha-icon icon="mdi:close"></ha-icon></button>`;
}

/** "Vacuum this room", or send the robot home when it is cleaning there. `at`: the room each robot is in. */
function cleanSection({ hass, home }: PlanModel, room: MapRoom, at: (vacuum: Vacuum) => string | undefined) {
  const vacuums = devicesOf(home, 'vacuum');
  return vacuums.map((vacuum) => {
    const zone = roomZones(hass, home, vacuum)[room.id];
    if (zone == null) return '';
    const here = readVacuum(hass, vacuum).cleaning && at(vacuum) === room.id;
    const which = vacuums.length > 1 ? ` · ${esc(vacuum.name)}` : '';
    return `<button class="pill clean ${here ? 'on' : 'go'}" data-act="${here ? 'vacreturn' : 'cleanroom'}" data-id="${esc(zone)}" data-robot="${esc(vacuum.id)}"><ha-icon icon="mdi:robot-vacuum"></ha-icon>${here ? 'Send vacuum home' : 'Vacuum this room'}${which}</button>`;
  }).join('');
}

function sceneButtons(hass: HassStates | undefined, room: MapRoom) {
  const scenes = sceneIds(hass, room.scenes).sort();
  if (!scenes.length) return '';
  const start = `scene.${room.scenes}_`;
  const preferred = room.favourites.filter((s) => scenes.includes(s.entity));
  const buttons = [...new Set([...preferred.map((s) => s.entity), ...scenes])].map((id) => {
    const label = preferred.find((s) => s.entity === id)?.name ?? cap(id.slice(start.length).replace(/_[0-9]+$/, '').replace(/_/g, ' '));
    return `<button class="pill" data-act="scene" data-e="${esc(id)}">${esc(label)}</button>`;
  });
  const more = buttons.length > 2
    ? `<details><summary class="pill" aria-label="More scenes">+${buttons.length - 2}</summary><div class="scn">${buttons.slice(2).join('')}</div></details>`
    : '';
  return `<div class="scn" role="group" aria-label="Scenes">${buttons.slice(0, 2).join('')}${more}</div>`;
}

/** The sections. `target`: a target temperature just set, or null. `at`: the room each robot is in. */
export function sheetBodyHtml(model: PlanModel, room: MapRoom, ri: number, x: {
  target: number | null;
  at(vacuum: Vacuum): string | undefined;
}) {
  const { hass, home } = model;
  return cleanSection(model, room, x.at) + sceneButtons(hass, room)
    + (home.films && room.id === home.films.room ? `<button class="sec movie-link" data-shortcut="movie"><ha-icon icon="mdi:movie-open-outline"></ha-icon>${esc(home.films.name ?? 'Movie night')}</button>` : '')
    + lampRows(model, room, ri) + climateSection(model, room, x.target) + deviceSections(model, room);
}

function climateSection({ hass, home }: PlanModel, room: MapRoom, pending: number | null) {
  if (!room.climate || !stateObj(hass, room.climate)) return '';
    const heating = attrOf(hass, room.climate, 'hvac_action') === 'heating';
    const current = parseFloat(String(attrOf(hass, room.climate, 'current_temperature')));
    const target = pending ?? parseFloat(String(attrOf(hass, room.climate, 'temperature')));
    const mode = stateOf(hass, room.climate);
    const rawModes = attrOf(hass, room.climate, 'hvac_modes');
    const modes = Array.isArray(rawModes) ? rawModes.filter((mode: unknown): mode is string => typeof mode === 'string' && home.climateModes.includes(mode)) : [];
    const modeButtons = modes.map((m) => `<button class="pill ${m === mode ? (m === 'heat' ? 'warn' : 'on') : ''}" data-act="mode" data-m="${esc(m)}">${esc(modeName(m))}</button>`).join('');
    const climate = '<div class="sec" data-shortcut="climate"><button class="h" aria-label="Open heating by room">Climate <ha-icon icon="mdi:arrow-top-right"></ha-icon></button>';
    return `${climate}<div class="clim ${heating ? 'heat' : ''}"><div><div class="big">${Number.isFinite(current) ? oneDecimal(current) : '–'}<small>${home.units.temperature}</small></div><div class="st"><ha-icon icon="mdi:radiator"></ha-icon>${heating ? 'Heating' : mode === 'off' ? 'Off' : ['unknown', 'unavailable'].includes(mode) ? 'Offline' : 'Idle'}</div></div><div class="tgt"><button class="rb" data-act="temp" data-d="-1" aria-label="Lower"><ha-icon icon="mdi:minus"></ha-icon></button><div class="val" id="tgt-v">${Number.isFinite(target) ? `${oneDecimal(target)}°` : '–'}</div><button class="rb" data-act="temp" data-d="1" aria-label="Higher"><ha-icon icon="mdi:plus"></ha-icon></button></div></div>${modes.length > 1 ? `<div class="btns" style="margin-top:${u(1.2)}">${modeButtons}</div>` : ''}</div>`;
  }

/** A level bar per lamp; one that can't be dimmed gets a switch. */
function lampRows(model: PlanModel, room: MapRoom, ri: number) {
  const { hass } = model;
  const rows = room.lamps.map((lamp, li) => {
    const key = `${ri}-${li}`;
    const q = model.lampState(lamp);
    const icon = esc(lamp.icon || 'mdi:lightbulb');
    const name = esc(lamp.name);
    const note = q.na ? 'Offline' : q.on ? (lamp.lights.length > 1 && q.n < q.of ? `${q.n} of ${q.of} on` : '') : 'Off';
    if (lamp.hideOffline && q.na) return '';
    if (!q.na && !brightnessTargets(hass, lamp.lights).length) {
      return kv(icon, name, `<button class="pill${q.on ? ' on' : ''}" data-act="tg" data-k="${key}" aria-label="Toggle ${name}">${q.on ? 'On' : 'Off'}</button>`);
    }
    // the shared level bar; its icon well is the lamp's on/off button
    return levelBarHtml({
      level: q.on ? q.pct : 0, rgb: q.rgb, on: q.on, name: lamp.name, label: `${lamp.name} brightness`,
      note: q.on && note ? esc(note) : '', value: q.on ? `${q.pct}%` : note,
      attrs: q.na ? 'inert' : `data-bar="${key}"`,
      iconHtml: `<button class="lvb-i tg" data-act="tg" data-k="${key}" aria-label="Toggle ${name}"><ha-icon icon="${icon}"></ha-icon></button>`,
    });
  }).join('');
  return rows && `<div class="sec fixtures">${rows}</div>`;
}

/** The room's own devices: locks and doors, curtains, heaters and appliances. */
function deviceSections(model: PlanModel, room: MapRoom) {
  const { hass, home } = model;
  const own = <K extends Parameters<typeof devicesIn>[2]>(kind: K) => devicesIn(home, room.id, kind);
  const more = (entity: string, label: string, cls = '') => `<div class="btns"><button class="pill ${cls}" data-act="more" data-e="${esc(entity)}">${label}</button></div>`;

  const doors = own('door');
  const locks = own('lock').map(({ entity, name }) => {
    const lock = stateOf(hass, entity);
    const button = canLock(lock) ? `<button class="pill" data-act="lock" data-e="${esc(entity)}">Lock</button>` : '';
    return kv(lock === 'locked' ? 'mdi:lock' : 'mdi:lock-open-variant', `${esc(name)} · ${esc(stateText(lock))}`,
      `<div class="btns">${button}<button class="pill" data-act="more" data-e="${esc(entity)}">More</button></div>`);
  });
  const contacts = doors.map(({ entity, name }) => {
    const door = stateOf(hass, entity);
    const who = doors.length > 1 ? esc(name) : 'Door';
    return kv(door === 'on' ? 'mdi:door-open' : door === 'off' ? 'mdi:door-closed' : 'mdi:help-circle', door === 'on' ? who + ' is open' : door === 'off' ? who + ' is closed' : who + ' sensor offline', '');
  });
  const curtains = own('cover').map(({ entity, name }) => {
    const button = (service: string, icon: string) => `<button class="pill" data-act="svc" data-s="cover.${service}" data-e="${esc(entity)}"><ha-icon icon="mdi:${icon}"></ha-icon></button>`;
    return kv('mdi:curtains', `${esc(name)} <span class="mini" style="--p:${coverPosition(hass, entity)}%"><i></i></span>`,
      `<div class="btns">${button('open_cover', 'arrow-expand-horizontal')}${button('stop_cover', 'pause')}${button('close_cover', 'arrow-collapse-horizontal')}</div>`);
  });
  const heaters = own('heater').map((heater) => {
    const { on, heating } = readHeater(hass, heater);
    return kv(esc(heater.icon ?? 'mdi:hot-tub'), esc(heater.name), more(heater.entity, heating ? 'Heating' : on ? 'On' : 'Off', on ? 'warn' : ''));
  });
  const appliances = own('appliance').map((appliance) =>
    section(esc(appliance.name), kv(wordsOf(appliance).icon, esc(model.applianceText(appliance)), `<div class="btns"><button class="pill" data-wash="${esc(appliance.id)}">Details</button></div>`)));
  return (locks.length || contacts.length ? section('Door', locks.join('') + contacts.join('')) : '')
    + (curtains.length ? section('Curtains', curtains.join('')) : '')
    + (heaters.length ? section('Heating', heaters.join('')) : '') + appliances.join('');
}
