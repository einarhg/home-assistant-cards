// The room sheet: its head (name, temperature, someone here), and its sections: the lights with their scenes, films, the thermostat,
// whatever devices the room has, and the robot.

import { canLock, isMissing, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { oneDecimal } from '../../core/num.ts';
import { say, sayCount } from '../../core/say.ts';
import { cap } from '../../core/text.ts';
import { wordsOf } from '../../devices/appliance/index.ts';
import { modeName, targetText } from '../../devices/climate/thermostat.ts';
import type { Target } from '../../devices/climate/thermostat.ts';
import { coverCommands, coverLook, coverName, coverPosition, coversName } from '../../devices/cover.ts';
import { isDetector, readDetector, wordsOf as detectorWords } from '../../devices/detector.ts';
import type { Detector } from '../../devices/detector.ts';
import { heaterIcon, readHeater } from '../../devices/heater.ts';
import { roomLights } from '../../devices/light/lamps.ts';
import { lampsIn } from '../../devices/light/room-lights.ts';
import type { LightRow } from '../../devices/light/room-lights.ts';
import { readLock } from '../../devices/lock.ts';
import { buttonsOf, readOther } from '../../devices/other/index.ts';
import type { Other } from '../../devices/other/index.ts';
import { readPlayer } from '../../devices/player/player.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import { cleanRoomText, readVacuum, roomsBehind, roomZones } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import type { RoomScene } from '../../devices/light/scenes.ts';
import { openBarHtml } from '../../features/covers/open-bar.ts';
import { eachLampHtml, roomMainHtml } from '../../features/lights/room.ts';
import { devicesIn, devicesOf } from '../../home/home.ts';
import type { Device, Home, MapRoom } from '../../home/home.ts';
import type { Tab } from '../../home/settings.ts';
import { closeButton } from '../../ui/close.ts';
import { armedAttributes, twoTapName } from '../../ui/confirm-tap.ts';
import { attributes, html, nothing } from '../../ui/html.ts';
import type { Attributes, Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { nameHtml } from '../../ui/room-name.ts';
import { sectionHtml, titleHtml } from '../../ui/section.ts';
import { HEAT } from '../../ui/styles.ts';
import { LIT } from './lights-styles.ts';
import type { PlanModel } from './model.ts';
import type { HeaterMeters } from './heater-meters.ts';
import { tabsOf } from './tabs-part.ts';

type Part = Html | string;
/** A row: an icon, `label` and what is on the right. */
const kv = (icon: string, label: Part, right: Part = '') => html`<div class="kv"><div class="k">${haIcon(icon)}${label}</div>${right}</div>`;

/** Several rows under one title, or nothing without any. */
const rows = (title: string, list: Html[]) => (list.length ? sectionHtml(title, ...list) : '');

export function sheetHeadHtml(model: PlanModel, room: MapRoom, row: LightRow) {
  const { temp, humidity } = model.readings(room);
  const [appliance] = model.appliances(room);
  const { anyOn, ids } = roomLights(model.hass, row);
  const count = lampsIn(row).length;
  const sub = temp != null ? `${oneDecimal(temp)}°${humidity != null ? ` · ${Math.round(humidity)}%` : ''}`
    : appliance && !count ? model.applianceText(appliance) : sayCount(count, '{n} light|{n} lights');
  const power = () => html`<button class="btn round${anyOn ? ' on' : ''}" style="--c:${LIT}" data-light="switch" data-n="all"
    aria-label=${say('Toggle {name} lights', { name: room.name })} aria-pressed=${anyOn}>${haIcon('mdi:power')}</button>`;
  const here = model.isOccupied(room) ? ` · ${say('Occupied')}` : '';
  return html`<div class="ttl">${nameHtml(room.name, model.home.rooms)}<div class="sub">${sub}${here}</div></div>
    ${ids.length ? power() : ''}${closeButton({ 'data-act': 'close' })}`;
}

/** "Vacuum this room", or every room that the robot knows as one with it. While it is cleaning there: send it home. `at`: the room each robot is in. */
function cleanSection({ hass, home }: PlanModel, room: MapRoom, at: (vacuum: Vacuum) => string | undefined) {
  const vacuums = devicesOf(home, 'vacuum');
  const buttons = vacuums.map((vacuum) => {
    const zone = roomZones(hass, home, vacuum)[room.id];
    if (zone == null) return '';
    const { cleaning, offline } = readVacuum(hass, vacuum);
    const here = cleaning && roomsBehind(hass, home, vacuum, new Set([zone])).some(({ id }) => id === at(vacuum));
    const which = vacuums.length > 1 ? ` · ${vacuum.name}` : '';
    const [look, act, text] = here ? [' on', 'vacreturn', say('Send vacuum home')] : ['', 'cleanroom', cleanRoomText(hass, home, vacuum, zone)];
    return html`<button class="btn${look}" data-act=${act} data-id=${zone} data-robot=${vacuum.id} ?disabled=${offline}>${
      haIcon('mdi:robot-vacuum')}${text}${which}</button>`;
  });
  return buttons.some(Boolean) ? sectionHtml('', ...buttons) : '';
}

const hasTab = (home: Home, tab: Tab) => tabsOf(home).includes(tab);
/** The title of a section. Where the map has a tab about it, a tap on it opens that tab with this room. */
const tabTitle = (home: Home, tab: Tab, title: string, label: string) => (hasTab(home, tab)
  ? html`<button class="h" data-shortcut=${tab} aria-label=${label}>${title} ${haIcon('mdi:arrow-top-right')}</button>` : title);

/** Its sections. `row`: its lights. `target`: a target temperature just set, or null. `at`: the room each robot is in.
 *  `armed`: a button that waits for a second tap. */
export function sheetBodyHtml(model: PlanModel, room: MapRoom, x: {
  row: LightRow;
  scenes: readonly RoomScene[];
  target: Target | null;
  at(vacuum: Vacuum): string | undefined;
  meters: HeaterMeters;
  armed: string | null;
}) {
  const { hass, home, home: { films } } = model;
  const { row } = x;
  const menu = () => html`<button class="btn" data-media="film">${haIcon('mdi:movie-open-outline')}${films?.name ?? say('Movie night')}</button>`;
  const lights = lampsIn(row).length ? tabTitle(home, 'lights', say('Lights'), say('Open Lights')) : '';
  // Each lamp is on the Lights tab. Only a home without it has them here.
  return html`${roomMainHtml(hass, row, x.scenes, lights)}${films && room.id === films.room ? sectionHtml('', menu()) : ''}
    ${climateSection(model, room, x.target)}${deviceSections(model, room, x.armed, x.meters)}${cleanSection(model, room, x.at)}
    ${hasTab(home, 'lights') ? '' : eachLampHtml(hass, row)}`;
}

function climateSection(model: PlanModel, room: MapRoom, pending: Target | null) {
  if (!room.climate || !stateObj(model.hass, room.climate)) return '';
  const t = model.thermostat(room, pending);
  const step = (by: number, label: string, icon: string) =>
    html`<button class="btn round${t.target == null ? ' dis' : ''}" data-act="temp" data-d=${by} aria-label=${label}>${haIcon(`mdi:${icon}`)}</button>`;
  const mode = (m: string) =>
    html`<button style=${m === 'heat' ? `--c:${HEAT}` : nothing} data-act="mode" data-m=${m} aria-pressed=${m === t.mode}>${modeName(m)}</button>`;
  return html`<div class="sec" data-shortcut=${hasTab(model.home, 'climate') ? 'climate' : nothing}>${
    titleHtml(tabTitle(model.home, 'climate', say('Climate'), say('Open Climate')))}
    <div class="clim ${t.heating ? 'heat' : t.cooling ? 'cool' : ''}">
      <div><div class="temp-label">${say('Now')}</div><div class="big">${oneDecimal(t.current)}<small>${model.home.units.temperature}</small></div>
        <div class="st">${haIcon(`mdi:${t.cooling ? 'snowflake' : 'radiator'}`)}${t.word}</div></div>
      <div class="tgt">${step(-1, say('Lower'), 'minus')}
        <div class="val"><div class="temp-label">${say('Target')}</div><div id="tgt-v">${targetText(t.target)}</div></div>
        ${step(1, say('Higher'), 'plus')}</div></div>
    ${t.modes.length > 1 ? html`<div class="pick" role="group" aria-label=${say('Thermostat mode')}>${t.modes.map(mode)}</div>` : ''}</div>`;
}

/** Buttons on the right of a row, each with a look, its attributes and what is on it. */
const buttons = (...list: (readonly [look: string, attrs: Attributes, content: Part] | false)[]) =>
  html`<div class="btns">${list.map((b) => (b ? html`<button class="btn${b[0]}" ${attributes(b[1])}>${b[2]}</button>` : ''))}</div>`;
const more = (entity: string, text: string, look = ' quiet') => [look, { 'data-act': 'more', 'data-e': entity }, text] as const;

function lockRow(hass: HassStates | undefined, lock: Device<'lock'>) {
  const { entity } = lock;
  const { state, icon, word } = readLock(hass, lock);
  return kv(icon, `${lock.name} · ${cap(word)}`,
    buttons(canLock(state) && ['', { 'data-act': 'lock', 'data-e': entity }, say('Lock [button]')], more(entity, say('More'))));
}

function doorRow(hass: HassStates | undefined, { entity, name }: Device<'door'>, named: boolean) {
  const door = stateOf(hass, entity);
  const icon = door === 'on' ? 'mdi:door-open' : door === 'off' ? 'mdi:door-closed' : 'mdi:help-circle';
  const text = door === 'on' ? '{name} is open' : door === 'off' ? '{name} is closed' : '{name} sensor offline';
  return kv(icon, say(text, { name: named ? name : say('Door') }));
}

const coverButtons = (entities: string, commands: ReturnType<typeof coverCommands>) => buttons(...commands.map(({ service, icon, label }) =>
  ['', { 'data-act': 'svc', 'data-s': `cover.${service}`, 'data-e': entities, 'aria-label': label }, haIcon(icon)] as const));

/** One row moves every curtain or blind of the room. With several, each on its own is a tap away. */
function coverRows(hass: HassStates | undefined, covers: Device<'cover'>[]) {
  const row = (name: string, some: Device<'cover'>[]) => {
    const { entity: first } = some[0]!;
    const online = some.filter(({ entity }) => coverPosition(hass, entity) !== null);
    const bars = some.map(({ entity }) => {
      const position = coverPosition(hass, entity);
      return position === null ? say('Offline') : openBarHtml(position);
    });
    const label = html`<span class="how-open"><span>${name}</span><span class="minis">${bars}</span></span>`;
    const commands = online.length ? coverButtons(online.map(({ entity }) => entity).join(','), coverCommands(hass, first)) : '';
    return kv(coverLook(hass, first).icon, label, commands);
  };
  const each = covers.map((cover) => row(coverName(hass, cover), [cover]));
  if (each.length < 2) return each;
  const all = row(say(each.length > 2 ? 'All [covers]' : 'Both [covers]'), covers);
  return [all, html`<details class="each"><summary>${say('One at a time')}</summary>${each}</details>`];
}

function heaterRow(hass: HassStates | undefined, heater: Device<'heater'>) {
  const { on, heating } = readHeater(hass, heater);
  return kv(heaterIcon(heater), heater.name, buttons(more(heater.entity, say(heating ? 'Heating' : on ? 'On' : 'Off'), on ? ' warn' : ' ')));
}

/** What a button of a device is called while it waits for its second tap. */
export const pressKey = (device: string, button: string) => `press ${device} ${button}`;

function otherSection(hass: HassStates | undefined, device: Other, armed: string | null) {
  const { says, icon, facts } = readOther(hass, device);
  const pressed = buttonsOf(hass, device).map(({ id, name, confirm }) => {
    const waits = armed === pressKey(device.id, id);
    const tap = { 'data-act': 'press', 'data-id': device.id, 'data-button': id, ...armedAttributes(waits, name) };
    return [waits ? ' warn' : '', tap, confirm ? twoTapName(waits, name) : name] as const;
  });
  return sectionHtml(device.name, kv(icon, says, buttons(more(device.entity, say('More')))),
    facts.length ? html`<div class="facts">${facts.join(' · ')}</div>` : '', pressed.length ? buttons(...pressed) : '');
}

/** A speaker goes on with what it played last, as on the plan. */
function speakerRow(hass: PlayerHass | undefined, { entity, name }: Device<'player'>) {
  const { state, playing, paused, title } = readPlayer(hass, entity);
  const says = playing || paused ? title : isMissing(state) ? cap(say('offline')) : say('Nothing playing');
  const play = [
    playing ? ' on' : '', { 'data-act': 'spk', 'data-e': entity, 'aria-label': say('Play or pause') }, haIcon(playing ? 'mdi:pause' : 'mdi:play'),
  ] as const;
  return kv(playing ? 'mdi:speaker-play' : 'mdi:speaker', `${name} · ${says}`, buttons(!isMissing(state) && play, more(entity, say('More'))));
}

function detectorRow(hass: HassStates | undefined, detector: Detector) {
  const words = detectorWords(detector), says = readDetector(hass, detector);
  return kv(says === 'danger' ? words.alert : detector.icon ?? words.icon, words[says], buttons(more(detector.entity, say('More'))));
}

/** The room's own devices: locks and doors, curtains, heaters, appliances, whatever else there is, speakers and detectors. */
function deviceSections(model: PlanModel, room: MapRoom, armed: string | null, meters: HeaterMeters) {
  const { hass, home } = model;
  const own = <K extends Parameters<typeof devicesIn>[2]>(kind: K) => devicesIn(home, room.id, kind);
  const doors = [...own('lock').map((lock) => lockRow(hass, lock)), ...own('door').map((door, _, all) => doorRow(hass, door, all.length > 1))];
  const machines = own('appliance').map((machine) => sectionHtml(machine.name,
    kv(wordsOf(machine).icon, model.applianceText(machine), buttons(['', { 'data-wash': machine.id }, say('Details')]))));
  const detectors = home.devices.filter(isDetector).filter((one) => one.room?.id === room.id);
  return [
    rows(say('Door'), doors),
    rows(coversName(hass, own('cover').map(({ entity }) => entity)), coverRows(hass, own('cover'))),
    rows(say('Heating [title]'), own('heater').map((heater) => heater.manual_reset ? meters.row(heater) : heaterRow(hass, heater))),
    machines, own('other').map((device) => otherSection(hass, device, armed)),
    rows(say('Music'), own('player').map((player) => speakerRow(hass, player))),
    rows(say('Detectors'), detectors.map((one) => detectorRow(hass, one))),
  ];
}
