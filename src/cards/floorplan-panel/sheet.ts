// The room sheet as HTML: its head (name, temperature, someone here), and its sections above the room's lights: films, the
// thermostat, whatever devices the room has, and the robot.

import { canLock, isMissing, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { oneDecimal } from '../../core/num.ts';
import { say, sayCount } from '../../core/say.ts';
import { cap, esc } from '../../core/text.ts';
import { wordsOf } from '../../devices/appliance/index.ts';
import { modeName, targetText } from '../../devices/climate/thermostat.ts';
import type { Target } from '../../devices/climate/thermostat.ts';
import { coverLook, coverName, coverPosition, coversName } from '../../devices/cover.ts';
import { isDetector, readDetector, wordsOf as detectorWords } from '../../devices/detector.ts';
import type { Detector } from '../../devices/detector.ts';
import { heaterIcon, readHeater } from '../../devices/heater.ts';
import { readLock } from '../../devices/lock.ts';
import { buttonsOf, readOther } from '../../devices/other/index.ts';
import type { Other } from '../../devices/other/index.ts';
import { readPlayer } from '../../devices/player/player.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import { readVacuum, roomZones } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { devicesIn, devicesOf } from '../../home/home.ts';
import type { Device, MapRoom } from '../../home/home.ts';
import { closeButton } from '../../ui/close.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { nameHtml } from '../../ui/room-name.ts';
import { u } from '../../ui/styles.ts';
import type { PlanModel } from './model.ts';
import { tabsOf } from './tabs-part.ts';

/** A row: an icon, `label` and what is on the right, both HTML. */
const kv = (icon: string, label: string, right = '') => `<div class="kv"><div class="k">${haIcon(icon)}${label}</div>${right}</div>`;

const section = (title: string, body: string) => `<div class="sec"><div class="h">${title}</div>${body}</div>`;

export function sheetHeadHtml(model: PlanModel, room: MapRoom, lights: { anyOn: boolean; ids: string[] }) {
  const { temp, humidity } = model.readings(room);
  const [appliance] = model.appliances(room);
  const count = room.lamps.length;
  const sub = temp != null ? `${oneDecimal(temp)}°${humidity != null ? ` · ${Math.round(humidity)}%` : ''}`
    : appliance && !count ? esc(model.applianceText(appliance)) : sayCount(count, '{n} light|{n} lights');
  const tap = `data-light="switch" data-n="all" aria-label="${esc(say('Toggle {name} lights', { name: room.name }))}" aria-pressed="${lights.anyOn}"`;
  return [
    `<div class="ttl">${nameHtml(room.name, model.home.rooms)}<div class="sub">${sub}${model.isOccupied(room) ? ` · ${say('Occupied')}` : ''}</div></div>`,
    lights.ids.length ? `<button class="rb room-power" ${tap}>${haIcon('mdi:power')}</button>` : '', closeButton({ 'data-act': 'close' }),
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
    const [look, act, text] = here ? [' on', 'vacreturn', say('Send vacuum home')] : ['', 'cleanroom', say('Vacuum this room')];
    return [
      `<button class="pill clean${look}" data-act="${act}" data-id="${esc(zone)}" data-robot="${esc(vacuum.id)}">`,
      `${haIcon('mdi:robot-vacuum')}${text}${which}</button>`,
    ].join('');
  }).join('');
}

/** What is above the lights. `target`: a target temperature just set, or null. `at`: the room each robot is in.
 *  `armed`: a button that waits for a second tap. */
export function sheetBodyHtml(model: PlanModel, room: MapRoom, x: {
  target: Target | null;
  at(vacuum: Vacuum): string | undefined;
  armed: string | null;
}) {
  const { films } = model.home;
  const menu = `<button class="sec movie-link" data-media="film">${haIcon('mdi:movie-open-outline')}${esc(films?.name ?? say('Movie night'))}</button>`;
  return [
    films && room.id === films.room ? menu : '', climateSection(model, room, x.target), deviceSections(model, room, x.armed), cleanSection(model, room, x.at),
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
    ? ['<div class="sec" data-shortcut="climate">',
      `<button class="h" aria-label="${say('Open Climate')}">${say('Climate')} ${haIcon('mdi:arrow-top-right')}</button>`]
    : [`<div class="sec"><div class="h">${say('Climate')}</div>`];
  return [
    ...heading,
    `<div class="clim ${t.heating ? 'heat' : t.cooling ? 'cool' : ''}">`,
    `<div><div class="big">${oneDecimal(t.current)}<small>${model.home.units.temperature}</small></div>`,
    `<div class="st"><ha-icon icon="mdi:${t.cooling ? 'snowflake' : 'radiator'}"></ha-icon>${esc(t.word)}</div></div>`,
    `<div class="tgt">${step(-1, say('Lower'), 'minus')}<div class="val" id="tgt-v">${targetText(t.target)}</div>${step(1, say('Higher'), 'plus')}</div></div>`,
    t.modes.length > 1 ? `<div class="btns" style="margin-top:${u(1.2)}">${t.modes.map(mode).join('')}</div>` : '',
    '</div>',
  ].join('');
}

/** Buttons on the right of a row, each with a look and its attributes. */
const buttons = (...list: (readonly [look: string, attrs: string, html: Html | string] | false)[]) =>
  `<div class="btns">${list.map((b) => b && `<button class="pill${b[0]}" ${b[1]}>${b[2]}</button>`).filter(Boolean).join('')}</div>`;
const more = (entity: string, html: string, look = '') => [look, `data-act="more" data-e="${esc(entity)}"`, html] as const;

function lockRow(hass: HassStates | undefined, lock: Device<'lock'>) {
  const { entity } = lock;
  const { state, icon, word } = readLock(hass, lock);
  return kv(icon, `${esc(lock.name)} · ${esc(cap(word))}`,
    buttons(canLock(state) && ['', `data-act="lock" data-e="${esc(entity)}"`, say('Lock [button]')], more(entity, say('More'))));
}

function doorRow(hass: HassStates | undefined, { entity, name }: Device<'door'>, named: boolean) {
  const door = stateOf(hass, entity);
  const icon = door === 'on' ? 'mdi:door-open' : door === 'off' ? 'mdi:door-closed' : 'mdi:help-circle';
  const text = door === 'on' ? '{name} is open' : door === 'off' ? '{name} is closed' : '{name} sensor offline';
  return kv(icon, esc(say(text, { name: named ? name : say('Door') })));
}

const coverButtons = (entities: string, { open, close }: ReturnType<typeof coverLook>['arrows']) => buttons(...([
  ['open_cover', open, say('Open [button]')], ['stop_cover', 'mdi:pause', say('Stop')], ['close_cover', close, say('Close')],
] as const).map(([service, icon, label]) =>
  ['', `data-act="svc" data-s="cover.${service}" data-e="${esc(entities)}" aria-label="${label}"`, haIcon(icon)] as const));

/** One row moves every curtain or blind of the room. With several, each on its own is a tap away. */
function coverRows(hass: HassStates | undefined, covers: Device<'cover'>[]) {
  const mini = ({ entity }: Device<'cover'>) => `<span class="mini" style="--p:${coverPosition(hass, entity)}%"><i></i></span>`;
  const row = (name: string, some: Device<'cover'>[]) => {
    const { icon, arrows } = coverLook(hass, some[0]!.entity);
    const label = `<span class="how-open"><span>${esc(name)}</span><span class="minis">${some.map(mini).join('')}</span></span>`;
    return kv(icon, label, coverButtons(some.map(({ entity }) => entity).join(','), arrows));
  };
  const [first, ...others] = covers;
  if (!first) return '';
  if (!others.length) return row(coverName(hass, first), covers);
  const each = covers.map((cover) => row(coverName(hass, cover), [cover])).join('');
  const all = row(say(others.length > 1 ? 'All [covers]' : 'Both [covers]'), covers);
  return `${all}<details class="each"><summary>${say('One at a time')}</summary>${each}</details>`;
}

function heaterRow(hass: HassStates | undefined, heater: Device<'heater'>) {
  const { on, heating } = readHeater(hass, heater);
  return kv(heaterIcon(heater), esc(heater.name), buttons(more(heater.entity, say(heating ? 'Heating' : on ? 'On' : 'Off'), on ? ' warn' : ' ')));
}

/** What a button of a device is called while it waits for its second tap. */
export const pressKey = (device: string, button: string) => `press ${device} ${button}`;

function otherSection(hass: HassStates | undefined, device: Other, armed: string | null) {
  const { says, icon, facts } = readOther(hass, device);
  const pressed = buttonsOf(hass, device).map(({ id, name }) => {
    const waits = armed === pressKey(device.id, id);
    return [waits ? ' warn' : '', `data-act="press" data-id="${esc(device.id)}" data-button="${esc(id)}"`, waits ? say('Tap again') : esc(name)] as const;
  });
  return section(esc(device.name), [
    kv(icon, esc(says), buttons(more(device.entity, say('More')))),
    facts.length ? `<div class="facts">${facts.map(esc).join(' · ')}</div>` : '', pressed.length ? buttons(...pressed) : '',
  ].join(''));
}

/** A speaker goes on with what it played last, as on the plan. */
function speakerRow(hass: PlayerHass | undefined, { entity, name }: Device<'player'>) {
  const { state, playing, paused, title } = readPlayer(hass, entity);
  const says = playing || paused ? title : isMissing(state) ? cap(say('offline')) : say('Nothing playing');
  const play = [
    playing ? ' on' : '', `data-act="spk" data-e="${esc(entity)}" aria-label="${say('Play or pause')}"`, haIcon(playing ? 'mdi:pause' : 'mdi:play'),
  ] as const;
  return kv(playing ? 'mdi:speaker-play' : 'mdi:speaker', `${esc(name)} · ${esc(says)}`, buttons(!isMissing(state) && play, more(entity, say('More'))));
}

function detectorRow(hass: HassStates | undefined, detector: Detector) {
  const words = detectorWords(detector), says = readDetector(hass, detector);
  return kv(says === 'danger' ? words.alert : detector.icon ?? words.icon, words[says], buttons(more(detector.entity, say('More'))));
}

/** The room's own devices: locks and doors, curtains, heaters, appliances, whatever else there is, speakers and detectors. */
function deviceSections(model: PlanModel, room: MapRoom, armed: string | null) {
  const { hass, home } = model;
  const own = <K extends Parameters<typeof devicesIn>[2]>(kind: K) => devicesIn(home, room.id, kind);
  const doors = [
    ...own('lock').map((lock) => lockRow(hass, lock)), ...own('door').map((door, _, all) => doorRow(hass, door, all.length > 1)),
  ].join('');
  const covers = coverRows(hass, own('cover'));
  const heaters = own('heater').map((heater) => heaterRow(hass, heater)).join('');
  const machines = own('appliance').map((machine) => section(esc(machine.name),
    kv(wordsOf(machine).icon, esc(model.applianceText(machine)), buttons(['', `data-wash="${esc(machine.id)}"`, say('Details')]))));
  const speakers = own('player').map((player) => speakerRow(hass, player)).join('');
  const detectors = home.devices.filter(isDetector).filter((one) => one.room?.id === room.id).map((one) => detectorRow(hass, one)).join('');
  const coverTitle = coversName(hass, own('cover').map(({ entity }) => entity));
  return [doors && section(say('Door'), doors), covers && section(coverTitle, covers), heaters && section(say('Heating [title]'), heaters), ...machines,
    ...own('other').map((device) => otherSection(hass, device, armed)),
    speakers && section(say('Music'), speakers), detectors && section(say('Detectors'), detectors)].join('');
}
