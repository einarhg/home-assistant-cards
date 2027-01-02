// The room sheet: its head (name, temperature, someone here), and its sections: the lights with their scenes, films, the thermostat,
// whatever devices the room has, and the robot.

import { stateObj } from '../../core/ha.ts';
import { oneDecimal } from '../../core/num.ts';
import { say, sayCount } from '../../core/say.ts';
import { wordsOf } from '../../devices/appliance/index.ts';
import { modeName, targetText } from '../../devices/climate/thermostat.ts';
import type { Target } from '../../devices/climate/thermostat.ts';
import { coversName } from '../../devices/cover.ts';
import { isDetector } from '../../devices/detector.ts';
import { roomLights } from '../../devices/light/lamps.ts';
import { lampsIn } from '../../devices/light/room-lights.ts';
import type { LightRow } from '../../devices/light/room-lights.ts';
import { cleanRoomText, readVacuum, roomsBehind, roomZones } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import type { RoomScene } from '../../devices/light/scenes.ts';
import {
  buttons, cameraRow, coverRows, details, detectorRow, doorRow, heaterRow, kv, lockRow, otherSection, rows, speakerRow,
} from '../../features/device-list/rows.ts';
import type { Look } from '../../features/device-list/rows.ts';
import { eachLampHtml, roomMainHtml } from '../../features/lights/room.ts';
import { devicesIn, devicesOf } from '../../home/home.ts';
import type { Home, MapRoom } from '../../home/home.ts';
import type { Tab } from '../../home/settings.ts';
import { closeButton } from '../../ui/close.ts';
import { html, nothing } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { nameHtml } from '../../ui/room-name.ts';
import { sectionHtml, titleHtml } from '../../ui/section.ts';
import { HEAT } from '../../ui/styles.ts';
import { LIT } from './lights-styles.ts';
import type { PlanModel } from './model.ts';
import type { HeaterMeters } from './heater-meters.ts';
import { tabsOf } from '../../home/tabs.ts';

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
 *  `look`: what the rows of its devices are drawn with. */
export function sheetBodyHtml(model: PlanModel, room: MapRoom, x: {
  row: LightRow;
  scenes: readonly RoomScene[];
  target: Target | null;
  at(vacuum: Vacuum): string | undefined;
  meters: HeaterMeters;
  look: Look;
}) {
  const { hass, home, home: { films } } = model;
  const { row } = x;
  const menu = () => html`<button class="btn" data-media="film">${haIcon('mdi:movie-open-outline')}${films?.name ?? say('Movie night')}</button>`;
  const lights = lampsIn(row).length ? tabTitle(home, 'lights', say('Lights'), say('Open Lights')) : '';
  // Each lamp is on the Lights tab. Only a home without it has them here.
  return html`${roomMainHtml(hass, row, x.scenes, lights)}${films && room.id === films.room ? sectionHtml('', menu()) : ''}
    ${climateSection(model, room, x.target)}${deviceSections(model, room, x.look, x.meters)}${cleanSection(model, room, x.at)}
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

/** The room's own devices: locks and doors, curtains, heaters, appliances, whatever else there is, speakers and detectors. */
function deviceSections(model: PlanModel, room: MapRoom, look: Look, meters: HeaterMeters) {
  const { hass, home } = model;
  const own = <K extends Parameters<typeof devicesIn>[2]>(kind: K) => devicesIn(home, room.id, kind);
  const doors = [...own('lock').map((lock) => lockRow(hass, lock)), ...own('door').map((door, _, all) => doorRow(hass, door, all.length > 1))];
  const machines = own('appliance').map((machine) => sectionHtml(machine.name,
    kv(wordsOf(machine).icon, model.applianceText(machine), buttons(details({ 'data-wash': machine.id }, machine.name)))));
  const detectors = home.devices.filter(isDetector).filter((one) => one.room?.id === room.id);
  return [
    rows(say('Door'), doors),
    rows(say('Camera'), own('camera').map(camera => cameraRow(hass, camera, look))),
    rows(coversName(hass, own('cover').map(({ entity }) => entity)), coverRows(hass, own('cover'))),
    rows(say('Heating [title]'), own('heater').map((heater) => heater.manual_reset ? meters.row(heater) : heaterRow(hass, heater))),
    machines, own('other').map((device) => otherSection(hass, device, look)),
    rows(say('Music'), own('player').map((player) => speakerRow(hass, player))),
    rows(say('Detectors'), detectors.map((one) => detectorRow(hass, one))),
  ];
}
