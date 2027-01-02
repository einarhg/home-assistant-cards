// A device as a row: an icon, what it says, and what can be done with it. In its room's sheet on the map, and wherever else devices are listed.

import { canLock, isMissing, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { powerText, wattsOf } from '../../core/power.ts';
import { cap, humanize } from '../../core/text.ts';
import type { When } from '../../core/time.ts';
import { readCamera } from '../../devices/camera.ts';
import { applianceText, wordsOf } from '../../devices/appliance/index.ts';
import { coverCommands, coverLook, coverName, coverPosition } from '../../devices/cover.ts';
import { readDetector, wordsOf as detectorWords } from '../../devices/detector.ts';
import type { Detector } from '../../devices/detector.ts';
import { heaterIcon, readHeater } from '../../devices/heater/heater.ts';
import { readLock } from '../../devices/lock.ts';
import { lineOf } from '../../devices/facts.ts';
import { buttonsOf, callOf, controlsOf, readOther } from '../../devices/other/index.ts';
import type { Control } from '../../devices/other/index.ts';
import { personName, whereabouts } from '../../devices/person.ts';
import type { Other, OtherState } from '../../devices/other/index.ts';
import { readPlayer } from '../../devices/player/player.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import { readVacuum } from '../../devices/vacuum/index.ts';
import type { Device } from '../../home/home.ts';
import { armedAttributes, armedKey, twoTapName } from '../../ui/confirm-tap.ts';
import { attributes, html } from '../../ui/html.ts';
import type { Attributes, Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { openBarHtml } from '../../ui/open-bar.ts';
import { optionHtml } from '../../ui/option.ts';
import { sectionHtml } from '../../ui/section.ts';

type Part = Html | string;
/**
 * What the rows are drawn with besides the states: how the home writes a time, the button that waits for a second tap, and what was just set.
 * `byRoom`: they are listed under the name of their room. `alone`: not on the map, which has details of its own for appliances and heaters. Then
 * Home Assistant's are what there is. `told`: entities whose reading is above the list already.
 */
export interface Look { when: When; armed: string | null; state(id: string): string; alone?: boolean; byRoom?: boolean; told?: ReadonlySet<string> }
/** A row: an icon, `label` and what is on the right. */
export const kv = (icon: string, label: Part, right: Part = '') => html`<div class="kv"><div class="k">${haIcon(icon)}${label}</div>${right}</div>`;

/** Several rows under one title, or nothing without any. */
export const rows = (title: string, list: Html[]) => (list.length ? sectionHtml(title, ...list) : '');

/** Buttons on the right of a row, each with a look, its attributes and what is on it. */
export const buttons = (...list: (readonly [look: string, attrs: Attributes, content: Part] | false)[]) =>
  html`<div class="btns">${list.map((b) => (b ? html`<button class="btn${b[0]}" ${attributes(b[1])}>${b[2]}</button>` : ''))}</div>`;
/** Home Assistant's details of a device. `who`: what it is called where only the button is heard, and not the row that it is in. */
const more = (entity: string, who: string) =>
  [' quiet', { 'data-act': 'more', 'data-e': entity, 'aria-label': say('More about {name}', { name: who }) }, say('More')] as const;
/** The details that the map has itself. `tap`: what opens them. */
export const details = (tap: Attributes, who: string) => ['', { ...tap, 'aria-label': say('Details about {name}', { name: who }) }, say('Details')] as const;

export function cameraRow(hass: HassStates | undefined, camera: Device<'camera'>, { alone }: Look, who = camera.name) {
  const { icon, says, available } = readCamera(hass, camera), text = say('Live view');
  return kv(icon, [camera.name, says].join(' · '), buttons(alone || !available ? more(camera.entity, who)
    : ['', { 'data-camera': camera.id, 'aria-label': `${who}: ${text}` }, text]));
}

export function lockRow(hass: HassStates | undefined, lock: Device<'lock'>, who = lock.name) {
  const { entity } = lock;
  const { state, icon, word } = readLock(hass, lock), text = say('Lock [button]');
  return kv(icon, `${lock.name} · ${cap(word)}`,
    buttons(canLock(state) && ['', { 'data-act': 'lock', 'data-e': entity, 'aria-label': `${who}: ${text}` }, text], more(entity, who)));
}

export function doorRow(hass: HassStates | undefined, { entity, name }: Device<'door'>, named: boolean) {
  const door = stateOf(hass, entity);
  const icon = door === 'on' ? 'mdi:door-open' : door === 'off' ? 'mdi:door-closed' : 'mdi:help-circle';
  const text = door === 'on' ? '{name} is open' : door === 'off' ? '{name} is closed' : '{name} sensor offline';
  return kv(icon, say(text, { name: named ? name : say('Door') }));
}

const coverButtons = (entities: string, commands: ReturnType<typeof coverCommands>, who: string) => buttons(...commands.map(({ key, icon, label }) =>
  ['', { 'data-act': 'svc', 'data-s': key, 'data-e': entities, 'aria-label': `${who}: ${label}` }, haIcon(icon)] as const));

/** One row moves every curtain or blind of the room. With several, each on its own is a tap away. */
export function coverRows(hass: HassStates | undefined, covers: Device<'cover'>[], who?: string) {
  const row = (name: string, some: Device<'cover'>[]) => {
    const { entity: first } = some[0]!;
    const online = some.filter(({ entity }) => coverPosition(hass, entity) !== null);
    const bars = some.map(({ entity }) => {
      const position = coverPosition(hass, entity);
      return position === null ? say('Offline') : openBarHtml(position);
    });
    const label = html`<span class="how-open"><span>${name}</span><span class="minis">${bars}</span></span>`;
    const commands = online.length ? coverButtons(online.map(({ entity }) => entity).join(','), coverCommands(hass, first), who ?? name) : '';
    return kv(coverLook(hass, first).icon, label, commands);
  };
  const each = covers.map((cover) => row(coverName(hass, cover), [cover]));
  if (each.length < 2) return each;
  const all = row(say(each.length > 2 ? 'All [covers]' : 'Both [covers]'), covers);
  return [all, html`<details class="each"><summary>${say('One at a time')}</summary>${each}</details>`];
}

export function heaterRow(hass: HassStates | undefined, heater: Device<'heater'>, who = heater.name) {
  const { on, heating, hot, word } = readHeater(hass, heater);
  const says = word ?? say(heating ? 'Heating' : on ? 'On' : 'Off');
  return kv(heaterIcon(heater), heater.name,
    buttons([hot ? ' warn' : ' ', { 'data-act': 'more', 'data-e': heater.entity, 'aria-label': `${who}: ${says}` }, says]));
}

/** What a button of a device is called while it waits for its second tap. */
export const pressKey = (device: string, button: string) => `press ${device} ${button}`;
/** All that a button sends now, or '' when it can't. Its name may stay when the settings put another entity behind it. */
export function pressDoes(hass: HassStates | undefined, device: Other, button: string) {
  const call = callOf(hass, device, button);
  return call ? lineOf(call) : '';
}
/** What the second tap on a switch does: this entity, and what it is to be. */
export const switchTo = ({ entity }: Control, to: string) => `${entity} ${to}`;

/** What can be pressed on a device that is of no kind. */
function pressable(hass: HassStates | undefined, device: Other, armed: string | null, who = device.name) {
  const pressed = buttonsOf(hass, device).map(({ id, name, confirm }) => {
    const waits = !!armed && armed === armedKey(pressKey(device.id, id), pressDoes(hass, device, id));
    const tap = { 'data-act': 'press', 'data-id': device.id, 'data-button': id, ...armedAttributes(waits, `${who}: ${name}`, true) };
    return [waits ? ' warn' : '', tap, confirm ? twoTapName(waits, name) : name] as const;
  });
  return pressed.length ? buttons(...pressed) : '';
}

const CONTROL_ICONS = { switch: 'mdi:power', number: 'mdi:tune-variant', choice: 'mdi:format-list-bulleted' } as const;
/** What a home lets its cards set on a device. A number goes in steps, and a switch waits for a second tap: nobody knows here what it is for. */
function controlRow(device: Other, control: Control, { armed }: Look, who: string) {
  const { id, name, says, offline } = control, heard = `${who} · ${name}`, about = { 'data-id': device.id, 'data-set': id };
  if (offline) return kv(CONTROL_ICONS[control.is], `${name} · ${says}`);
  if (control.is === 'switch') {
    const { on } = control, to = on ? 'off' : 'on', waits = armed === armedKey(pressKey(device.id, id), switchTo(control, to));
    const does = `${heard} · ${say(on ? 'Off' : 'On')}`;
    const named = waits ? armedAttributes(true, does) : { 'data-armed': undefined, 'aria-label': `${heard} · ${says}` };
    return kv(CONTROL_ICONS.switch, name, buttons([waits ? ' warn' : on ? ' on' : '',
      { ...about, 'data-act': 'set', 'data-to': to, role: 'switch', 'aria-checked': on, ...named }, twoTapName(waits, says)]));
  }
  if (control.is === 'choice') {
    return html`<label class="kv"><span class="k">${haIcon(CONTROL_ICONS.choice)}${name}</span><select ${attributes({ ...about, 'aria-label': heard })}>${
      control.options.map((option) => optionHtml(option, humanize(option), option === control.value))}</select></label>`;
  }
  const step = (to: string | undefined, label: string, icon: string) => {
    const tap = { ...about, 'data-act': 'set', 'data-to': to ?? '', 'aria-label': `${heard}: ${label}` };
    return html`<button class="btn round" ${attributes(tap)} ?disabled=${!to}>${haIcon(icon)}</button>`;
  };
  return kv(CONTROL_ICONS.number, name, html`<div class="btns step">${step(control.down, say('Lower'), 'mdi:minus')}<button
    class="btn quiet" data-act="more" data-e=${control.entity} aria-label=${`${heard} · ${says}`}><output>${says}</output></button>${
    step(control.up, say('Higher'), 'mdi:plus')}</div>`);
}
const controlRows = (hass: HassStates | undefined, device: Other, look: Look, who = device.name) =>
  controlsOf(hass, device, look.state).map((control) => controlRow(device, control, look, who));

export function otherSection(hass: HassStates | undefined, device: Other, look: Look) {
  const { says, icon, facts } = readOther(hass, device, look.when);
  return sectionHtml(device.name, kv(icon, says, buttons(more(device.entity, device.name))),
    facts.length ? html`<div class="facts">${facts.join(' · ')}</div>` : '', ...controlRows(hass, device, look), pressable(hass, device, look.armed));
}

/** A speaker goes on with what it played last, as on the plan. */
export function speakerRow(hass: PlayerHass | undefined, { entity, name }: Device<'player'>, who = name) {
  const { state, playing, paused, title } = readPlayer(hass, entity);
  const says = playing || paused ? title : isMissing(state) ? cap(say('offline')) : say('Nothing playing');
  const play = [
    playing ? ' on' : '', { 'data-act': 'spk', 'data-e': entity, 'aria-label': `${who}: ${say('Play or pause')}` }, haIcon(playing ? 'mdi:pause' : 'mdi:play'),
  ] as const;
  return kv(playing ? 'mdi:speaker-play' : 'mdi:speaker', `${name} · ${says}`, buttons(!isMissing(state) && play, more(entity, who)));
}

/** `place`: where it is, when the room isn't clear. */
export function detectorRow(hass: HassStates | undefined, detector: Detector, place = '', who = detector.name) {
  const words = detectorWords(detector), says = readDetector(hass, detector);
  return kv(says === 'danger' ? words.alert : detector.icon ?? words.icon, [words[says], place].filter(Boolean).join(' · '),
    buttons(more(detector.entity, who)));
}

/** With its power, if that is measured. One that needs a reset by hand is never switched from here, nor from the details of its switch. */
function heaterLine(hass: HassStates | undefined, heater: Device<'heater'>, { alone, told }: Look, who: string) {
  const isTold = !!heater.power && !!told?.has(heater.power);
  if (!heater.manual_reset) {
    const watts = wattsOf(hass, heater.power);
    return heaterRow(hass, watts === null || isTold ? heater : { ...heater, name: `${heater.name} · ${powerText(watts)}` }, who);
  }
  const { word, power } = readHeater(hass, heater);
  return kv(heaterIcon(heater), [heater.name, word, !isTold && power].filter(Boolean).join(' · '),
    buttons(alone ? !!heater.power && more(heater.power, who) : details({ 'data-heater': heater.id }, who)));
}

/** What a device says, without what is above the list already: a reading that is there by itself. What its module says stays, and so does all that is wrong. */
function sayingOf(hass: HassStates | undefined, device: Other, { when, told }: Look): OtherState {
  if (!told?.size || device.module) return readOther(hass, device, when);
  const entities = Object.fromEntries(Object.entries(device.entities ?? {}).filter(([, id]) => !told.has(id)));
  const state = readOther(hass, { ...device, entities }, when);
  return told.has(device.entity) && !state.offline && !state.tone ? { ...state, says: '' } : state;
}

/** Any device by itself, with its name: for a list that isn't about one room. */
function deviceRow(hass: PlayerHass | undefined, device: Device, look: Look, who: string, said?: OtherState) {
  const { entity, name } = device;
  const plain = (icon: string, says: string) => kv(device.icon ?? icon, [name, says].filter(Boolean).join(' · '), buttons(more(entity, who)));
  switch (device.kind) {
    case 'camera': return cameraRow(hass, device, look, who);
    case 'lock': return lockRow(hass, device, who);
    case 'door': return doorRow(hass, device, true);
    case 'cover': return html`${coverRows(hass, [device], who)}`;
    case 'heater': return heaterLine(hass, device, look, who);
    case 'player': return speakerRow(hass, device, who);
    case 'appliance':
      return kv(wordsOf(device).icon, `${name} · ${applianceText(hass, device, false)}`,
        buttons(look.alone ? more(entity, who) : details({ 'data-wash': device.id }, who)));
    case 'other': {
      const { says, icon } = said ?? readOther(hass, device, look.when);
      return plain(icon, says);
    }
    case 'vacuum': return plain('mdi:robot-vacuum', readVacuum(hass, device).text);
    case 'person': return kv('mdi:account', `${personName(hass, device)} · ${whereabouts(hass, entity)}`, buttons(more(entity, who)));
    case 'tv': return plain('mdi:television', isMissing(stateOf(hass, entity)) ? say('Offline') : humanize(stateOf(hass, entity)));
    default: return detectorRow(hass, device, look.byRoom ? '' : device.room?.name, who);
  }
}

/** What each device of a list is called where only a button is heard. Two with the same name are told apart by their room, where that is known. */
export function heardNames(devices: readonly Device[], nameOf = ({ name }: Device) => name) {
  const names = devices.map(nameOf);
  return devices.map(({ room }, i) => {
    const name = names[i]!, isElsewhere = devices.some((other, n) => names[n] === name && other.room !== room);
    return isElsewhere && room && !name.includes(room.name) ? `${name}, ${room.name}` : name;
  });
}

/** Devices of any kind, wherever they are. One that has more to say or to press has a section of its own, with a line for each fact. */
export function deviceSections(hass: PlayerHass | undefined, devices: readonly Device[], look: Look) {
  const sections: Html[] = [];
  let plain: Html[] = [];
  const close = () => {
    if (plain.length) sections.push(sectionHtml('', ...plain));
    plain = [];
  };
  const heard = heardNames(devices, (device) => (device.kind === 'cover' ? coverName(hass, device) : device.kind === 'person' ? personName(hass, device)
    : device.name));
  for (const [i, device] of devices.entries()) {
    const who = heard[i]!, said = device.kind === 'other' ? sayingOf(hass, device, look) : undefined, facts = said?.facts ?? [];
    const row = deviceRow(hass, device, look, who, said);
    const pressed = device.kind === 'other' ? pressable(hass, device, look.armed, who) : '';
    const set = device.kind === 'other' ? controlRows(hass, device, look, who) : [];
    if (!facts.length && !pressed && !set.length) plain.push(row);
    else {
      close();
      sections.push(sectionHtml('', row, facts.length ? html`<div class="facts">${facts.map((fact) => html`<div>${fact}</div>`)}</div>` : '', ...set, pressed));
    }
  }
  close();
  return sections;
}
