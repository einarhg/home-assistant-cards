// A device as a row: an icon, what it says, and what can be done with it. In its room's sheet, and wherever else the map lists devices.

import { canLock, isMissing, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { cap } from '../../core/text.ts';
import { coverCommands, coverLook, coverName, coverPosition } from '../../devices/cover.ts';
import { readDetector, wordsOf as detectorWords } from '../../devices/detector.ts';
import type { Detector } from '../../devices/detector.ts';
import { heaterIcon, readHeater } from '../../devices/heater.ts';
import { readLock } from '../../devices/lock.ts';
import { buttonsOf, readOther } from '../../devices/other/index.ts';
import type { Other } from '../../devices/other/index.ts';
import { readPlayer } from '../../devices/player/player.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import { openBarHtml } from '../../features/covers/open-bar.ts';
import type { Device } from '../../home/home.ts';
import { armedAttributes, twoTapName } from '../../ui/confirm-tap.ts';
import { attributes, html } from '../../ui/html.ts';
import type { Attributes, Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { sectionHtml } from '../../ui/section.ts';

type Part = Html | string;
/** A row: an icon, `label` and what is on the right. */
export const kv = (icon: string, label: Part, right: Part = '') => html`<div class="kv"><div class="k">${haIcon(icon)}${label}</div>${right}</div>`;

/** Several rows under one title, or nothing without any. */
export const rows = (title: string, list: Html[]) => (list.length ? sectionHtml(title, ...list) : '');

/** Buttons on the right of a row, each with a look, its attributes and what is on it. */
export const buttons = (...list: (readonly [look: string, attrs: Attributes, content: Part] | false)[]) =>
  html`<div class="btns">${list.map((b) => (b ? html`<button class="btn${b[0]}" ${attributes(b[1])}>${b[2]}</button>` : ''))}</div>`;
export const more = (entity: string, text: string, look = ' quiet') => [look, { 'data-act': 'more', 'data-e': entity }, text] as const;

export function lockRow(hass: HassStates | undefined, lock: Device<'lock'>) {
  const { entity } = lock;
  const { state, icon, word } = readLock(hass, lock);
  return kv(icon, `${lock.name} · ${cap(word)}`,
    buttons(canLock(state) && ['', { 'data-act': 'lock', 'data-e': entity }, say('Lock [button]')], more(entity, say('More'))));
}

export function doorRow(hass: HassStates | undefined, { entity, name }: Device<'door'>, named: boolean) {
  const door = stateOf(hass, entity);
  const icon = door === 'on' ? 'mdi:door-open' : door === 'off' ? 'mdi:door-closed' : 'mdi:help-circle';
  const text = door === 'on' ? '{name} is open' : door === 'off' ? '{name} is closed' : '{name} sensor offline';
  return kv(icon, say(text, { name: named ? name : say('Door') }));
}

const coverButtons = (entities: string, commands: ReturnType<typeof coverCommands>) => buttons(...commands.map(({ service, icon, label }) =>
  ['', { 'data-act': 'svc', 'data-s': `cover.${service}`, 'data-e': entities, 'aria-label': label }, haIcon(icon)] as const));

/** One row moves every curtain or blind of the room. With several, each on its own is a tap away. */
export function coverRows(hass: HassStates | undefined, covers: Device<'cover'>[]) {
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

export function heaterRow(hass: HassStates | undefined, heater: Device<'heater'>) {
  const { on, heating } = readHeater(hass, heater);
  return kv(heaterIcon(heater), heater.name, buttons(more(heater.entity, say(heating ? 'Heating' : on ? 'On' : 'Off'), on ? ' warn' : ' ')));
}

/** What a button of a device is called while it waits for its second tap. */
export const pressKey = (device: string, button: string) => `press ${device} ${button}`;

export function otherSection(hass: HassStates | undefined, device: Other, armed: string | null) {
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
export function speakerRow(hass: PlayerHass | undefined, { entity, name }: Device<'player'>) {
  const { state, playing, paused, title } = readPlayer(hass, entity);
  const says = playing || paused ? title : isMissing(state) ? cap(say('offline')) : say('Nothing playing');
  const play = [
    playing ? ' on' : '', { 'data-act': 'spk', 'data-e': entity, 'aria-label': say('Play or pause') }, haIcon(playing ? 'mdi:pause' : 'mdi:play'),
  ] as const;
  return kv(playing ? 'mdi:speaker-play' : 'mdi:speaker', `${name} · ${says}`, buttons(!isMissing(state) && play, more(entity, say('More'))));
}

export function detectorRow(hass: HassStates | undefined, detector: Detector) {
  const words = detectorWords(detector), says = readDetector(hass, detector);
  return kv(says === 'danger' ? words.alert : detector.icon ?? words.icon, words[says], buttons(more(detector.entity, say('More'))));
}
