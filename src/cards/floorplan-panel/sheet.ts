// The room sheet as HTML: its head (name, temperature, someone here), and its sections (cleaning, scenes, lights,
// thermostat, and whatever devices the room has).

import { canLock, stateObj, stateOf, stateText } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { oneDecimal } from '../../core/num.ts';
import { cap, esc } from '../../core/text.ts';
import { wordsOf } from '../../devices/appliance/index.ts';
import { modeName, targetText } from '../../devices/climate/thermostat.ts';
import type { Target } from '../../devices/climate/thermostat.ts';
import { coverPosition } from '../../devices/cover.ts';
import { readHeater } from '../../devices/heater.ts';
import { brightnessTargets } from '../../devices/light/lights.ts';
import { sceneIds } from '../../devices/light/scenes.ts';
import { readVacuum, roomZones } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { devicesIn, devicesOf } from '../../home/home.ts';
import type { Device, MapRoom } from '../../home/home.ts';
import { levelBarHtml } from '../../ui/level-bar.ts';
import { haIcon } from '../../ui/icon.ts';
import { u } from '../../ui/styles.ts';
import type { PlanModel } from './model.ts';
import { tabsOf } from './tabs-part.ts';

/** A row: an icon, `label` and what is on the right, both HTML. */
const kv = (icon: string, label: string, right = '') => `<div class="kv"><div class="k">${haIcon(icon)}${label}</div>${right}</div>`;

const section = (title: string, body: string) => `<div class="sec"><div class="h">${title}</div>${body}</div>`;

export function sheetHeadHtml(model: PlanModel, room: MapRoom, ri: number, lights: { anyOn: boolean; ids: string[] }) {
  const { temp, humidity } = model.readings(room);
  const [appliance] = model.appliances(room);
  const count = room.lamps.length;
  const sub = temp != null ? `${oneDecimal(temp)}°${humidity != null ? ` · ${Math.round(humidity)}%` : ''}`
    : appliance && !count ? esc(model.applianceText(appliance)) : `${count} light${count === 1 ? '' : 's'}`;
  const tap = lights.anyOn ? `data-roff="${ri}"` : 'data-act="roompower"';
  const label = `aria-label="Toggle ${esc(room.name)} lights" aria-pressed="${lights.anyOn}"`;
  const power = `<button class="rb room-power" ${label} ${tap}>${haIcon('mdi:power')}</button>`;
  return [
    `<div class="ttl">${esc(room.name)}<div class="sub">${sub}${model.isOccupied(room) ? ' · Occupied' : ''}</div></div>`,
    lights.ids.length ? power : '',
    `<button class="x" data-act="close" aria-label="Close">${haIcon('mdi:close')}</button>`,
  ].join('');
}

/** "Vacuum this room", or send the robot home when it is cleaning there. `at`: the room each robot is in. */
function cleanSection({ hass, home }: PlanModel, room: MapRoom, at: (vacuum: Vacuum) => string | undefined) {
  const vacuums = devicesOf(home, 'vacuum');
  return vacuums.map((vacuum) => {
    const zone = roomZones(hass, home, vacuum)[room.id];
    if (zone == null) return '';
    const here = readVacuum(hass, vacuum).cleaning && at(vacuum) === room.id;
    const which = vacuums.length > 1 ? ` · ${esc(vacuum.name)}` : '';
    const [look, act, text] = here ? ['on', 'vacreturn', 'Send vacuum home'] : ['go', 'cleanroom', 'Vacuum this room'];
    return [
      `<button class="pill clean ${look}" data-act="${act}" data-id="${esc(zone)}" data-robot="${esc(vacuum.id)}">`,
      `${haIcon('mdi:robot-vacuum')}${text}${which}</button>`,
    ].join('');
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
  target: Target | null;
  at(vacuum: Vacuum): string | undefined;
}) {
  const { hass, home: { films } } = model;
  const menu = `<button class="sec movie-link" data-shortcut="movie">${haIcon('mdi:movie-open-outline')}${esc(films?.name ?? 'Movie night')}</button>`;
  return [
    cleanSection(model, room, x.at), sceneButtons(hass, room), films && room.id === films.room ? menu : '',
    lampRows(model, room, ri), climateSection(model, room, x.target), deviceSections(model, room),
  ].join('');
}

function climateSection(model: PlanModel, room: MapRoom, pending: Target | null) {
  if (!room.climate || !stateObj(model.hass, room.climate)) return '';
  const t = model.thermostat(room, pending);
  const step = (by: number, label: string, icon: string) =>
    `<button class="rb${t.target == null ? ' dis' : ''}" data-act="temp" data-d="${by}" aria-label="${label}">${haIcon(`mdi:${icon}`)}</button>`;
  const mode = (m: string) =>
    `<button class="pill ${m === t.mode ? (m === 'heat' ? 'warn' : 'on') : ''}" data-act="mode" data-m="${esc(m)}">${esc(modeName(m))}</button>`;
  const heading = tabsOf(model.home).includes('climate')
    ? ['<div class="sec" data-shortcut="climate">', `<button class="h" aria-label="Open Climate">Climate ${haIcon('mdi:arrow-top-right')}</button>`]
    : ['<div class="sec"><div class="h">Climate</div>'];
  return [
    ...heading,
    `<div class="clim ${t.heating ? 'heat' : t.cooling ? 'cool' : ''}">`,
    `<div><div class="big">${oneDecimal(t.current)}<small>${model.home.units.temperature}</small></div>`,
    `<div class="st"><ha-icon icon="mdi:${t.cooling ? 'snowflake' : 'radiator'}"></ha-icon>${esc(t.word)}</div></div>`,
    `<div class="tgt">${step(-1, 'Lower', 'minus')}<div class="val" id="tgt-v">${targetText(t.target)}</div>${step(1, 'Higher', 'plus')}</div></div>`,
    t.modes.length > 1 ? `<div class="btns" style="margin-top:${u(1.2)}">${t.modes.map(mode).join('')}</div>` : '',
    '</div>',
  ].join('');
}

/** A level bar per lamp; one that can't be dimmed gets a switch. */
function lampRows(model: PlanModel, room: MapRoom, ri: number) {
  const { hass } = model;
  const rows = room.lamps.map((lamp, li) => {
    const key = `${ri}-${li}`;
    const q = model.lampState(lamp);
    const icon = lamp.icon || 'mdi:lightbulb';
    const name = esc(lamp.name);
    const toggle = `data-act="tg" data-k="${key}" aria-label="Toggle ${name}"`;
    const note = q.na ? 'Offline' : q.on ? (lamp.lights.length > 1 && q.n < q.of ? `${q.n} of ${q.of} on` : '') : 'Off';
    if (lamp.hideOffline && q.na) return '';
    if (!q.na && !brightnessTargets(hass, lamp.lights).length) {
      return kv(icon, name, `<button class="pill${q.on ? ' on' : ''}" ${toggle}>${q.on ? 'On' : 'Off'}</button>`);
    }
    // the shared level bar; its icon well is the lamp's on/off button
    return levelBarHtml({
      level: q.on ? q.pct : 0, rgb: q.rgb, on: q.on, name: lamp.name, label: `${lamp.name} brightness`,
      note: q.on && note ? esc(note) : '', value: q.on ? `${q.pct}%` : note,
      attrs: q.na ? 'inert' : `data-bar="${key}"`,
      iconHtml: `<button class="lvb-i tg" ${toggle}>${haIcon(icon)}</button>`,
    });
  }).join('');
  return rows && `<div class="sec fixtures">${rows}</div>`;
}

/** Buttons on the right of a row, each with a look and its attributes. */
const buttons = (...list: (readonly [look: string, attrs: string, html: string] | false)[]) =>
  `<div class="btns">${list.map((b) => b && `<button class="pill${b[0]}" ${b[1]}>${b[2]}</button>`).filter(Boolean).join('')}</div>`;
const more = (entity: string, html: string, look = '') => [look, `data-act="more" data-e="${esc(entity)}"`, html] as const;

function lockRow(hass: HassStates | undefined, { entity, name }: Device<'lock'>) {
  const lock = stateOf(hass, entity);
  return kv(lock === 'locked' ? 'mdi:lock' : 'mdi:lock-open-variant', `${esc(name)} · ${esc(stateText(lock))}`,
    buttons(canLock(lock) && ['', `data-act="lock" data-e="${esc(entity)}"`, 'Lock'], more(entity, 'More')));
}

function doorRow(hass: HassStates | undefined, { entity, name }: Device<'door'>, named: boolean) {
  const door = stateOf(hass, entity);
  const [icon, text] = door === 'on' ? ['mdi:door-open', 'is open'] : door === 'off' ? ['mdi:door-closed', 'is closed'] : ['mdi:help-circle', 'sensor offline'];
  return kv(icon, `${named ? esc(name) : 'Door'} ${text}`);
}

function curtainRow(hass: HassStates | undefined, { entity, name }: Device<'cover'>) {
  const button = (service: string, icon: string) =>
    ['', `data-act="svc" data-s="cover.${service}" data-e="${esc(entity)}"`, haIcon(`mdi:${icon}`)] as const;
  return kv('mdi:curtains', `${esc(name)} <span class="mini" style="--p:${coverPosition(hass, entity)}%"><i></i></span>`,
    buttons(button('open_cover', 'arrow-expand-horizontal'), button('stop_cover', 'pause'), button('close_cover', 'arrow-collapse-horizontal')));
}

function heaterRow(hass: HassStates | undefined, heater: Device<'heater'>) {
  const { on, heating } = readHeater(hass, heater);
  return kv(heater.icon ?? 'mdi:hot-tub', esc(heater.name), buttons(more(heater.entity, heating ? 'Heating' : on ? 'On' : 'Off', on ? ' warn' : ' ')));
}

/** The room's own devices: locks and doors, curtains, heaters and appliances. */
function deviceSections(model: PlanModel, room: MapRoom) {
  const { hass, home } = model;
  const own = <K extends Parameters<typeof devicesIn>[2]>(kind: K) => devicesIn(home, room.id, kind);
  const doors = [
    ...own('lock').map((lock) => lockRow(hass, lock)), ...own('door').map((door, _, all) => doorRow(hass, door, all.length > 1)),
  ].join('');
  const curtains = own('cover').map((cover) => curtainRow(hass, cover)).join('');
  const heaters = own('heater').map((heater) => heaterRow(hass, heater)).join('');
  const machines = own('appliance').map((machine) => section(esc(machine.name),
    kv(wordsOf(machine).icon, esc(model.applianceText(machine)), buttons(['', `data-wash="${esc(machine.id)}"`, 'Details']))));
  return [doors && section('Door', doors), curtains && section('Curtains', curtains), heaters && section('Heating', heaters), ...machines].join('');
}
