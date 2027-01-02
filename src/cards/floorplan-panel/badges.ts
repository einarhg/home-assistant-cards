// The badges on the plan: locks, detectors, heaters, appliances, robots at their dock and speakers, wherever the
// home's settings place them; and the doors and curtains that move.

import { isMissing, stateObj, stateOf } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { readCamera } from '../../devices/camera.ts';
import { isUnderWay, isWaiting, readAppliance, runningBadge, wordsOf } from '../../devices/appliance/index.ts';
import { coverLook, coverPosition } from '../../devices/cover.ts';
import { DETECTORS, isDetector, readDetector, wordsOf as detectorWords } from '../../devices/detector.ts';
import type { Detector } from '../../devices/detector.ts';
import { heaterIcon, readHeater } from '../../devices/heater/heater.ts';
import { readLock } from '../../devices/lock.ts';
import { readOther } from '../../devices/other/index.ts';
import type { Tone } from '../../devices/other/index.ts';
import { readVacuum } from '../../devices/vacuum/index.ts';
import { drawCloth } from '../../features/floorplan/curtain.ts';
import { tabOf } from '../../home/home.ts';
import type { Device } from '../../home/home.ts';
import type { Point } from '../../home/plan.ts';
import { attributes, draw, html, nothing } from '../../ui/html.ts';
import type { Attributes } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import type { MapHass, PlanModel } from './model.ts';
import { tabsOf } from '../../home/tabs.ts';

export function badgesHtml(model: PlanModel) {
  const place = ({ at, atPortrait }: Device): Point | undefined => (model.portrait && atPortrait) || at;
  /** A mark for a device that shows nowhere else: a crowded plan never hides its badge. */
  const alone = (device: Device) => !model.isElsewhere(device);
  /** The tab of the home that lists it, where its badge stays. */
  const tabs = tabsOf(model.home), on = (device: Device) => tabs.find((tab) => tab === tabOf(device)) ?? nothing;
  const badge = (device: Device, symbol: string, tap: Attributes = { 'data-more': device.entity }) => {
    const at = place(device);
    return at && html`<div class="bd" role="button" tabindex="0" id="bd-${device.id}" data-kind=${device.kind} ?data-alone=${alone(device)}
      data-on=${on(device)} ${attributes(tap)}
      style=${model.planStyle(...at)}>${haIcon(symbol)}${device.kind === 'heater' && device.manual_reset ? html`<span class="lbl"></span>` : ''}</div>`;
  };
  const robot = (vacuum: Device<'vacuum'>) => {
    const at = place(vacuum);
    if (!at) return '';
    const { id } = vacuum;
    const dock = model.planStyle(...at);
    return html`<div class="bd" role="button" tabindex="0" id="bd-${id}" data-kind="vacuum" ?data-alone=${alone(vacuum)} data-dock=${id} style=${dock}>${
      haIcon('mdi:robot-vacuum')}<span class="lbl"></span></div>
      ${vacuum.map ? html`<div class="vdot" data-dock=${id} id="vdot-${id}" style=${dock}><i class="nose"></i>${haIcon('mdi:robot-vacuum')}</div>` : ''}`;
  };
  const speaker = (player: Device<'player'>) => {
    const at = place(player);
    return at && html`<div class="spk" role="button" tabindex="0" id="spk-${player.id}" ?data-alone=${alone(player)}
      data-act="spk" data-e=${player.entity} title=${player.name} style=${model.planStyle(...at)}>${
      haIcon('mdi:speaker')}<i class="ring"></i><i class="ring r2"></i><span class="st"></span></div>`;
  };
  return [
    model.placed('camera').map(device => badge(device, readCamera(model.hass, device).icon, { 'data-camera': device.id })),
    model.placed('lock').map((device) => badge(device, 'mdi:lock')),
    model.placed('appliance').map((machine) => badge(machine, machine.icon ?? wordsOf(machine).icon, { 'data-wash': machine.id })),
    model.placed('vacuum').map(robot),
    model.placed('heater').map((device) => badge(device, heaterIcon(device), device.manual_reset ? { 'data-heater': device.id } : undefined)),
    model.here().filter(isDetector).map((device) => badge(device, device.icon ?? detectorWords(device).icon)),
    // One with a line is drawn as it hangs.
    model.placed('cover').filter(({ line }) => !line).map((device) => badge(device, 'mdi:curtains', { 'data-cover': device.id })),
    model.placed('other').map((device) => badge(device, readOther(model.hass, device).icon)),
    model.placed('player').map(speaker),
  ];
}

function drawDetector(root: ShadowRoot, hass: MapHass | undefined, device: Detector) {
  const says = readDetector(hass, device);
  toned(root, { ...device, name: '' }, { danger: 'bad', clear: 'good', offline: 'warn' }[says], detectorWords(device)[says]);
}

/** How the plan shows what a device of no kind says about itself. */
const TONES: Readonly<Record<Tone, string>> = { '': '', active: 'act', good: 'good', attention: 'warn', problem: 'bad', danger: 'bad' };

/** What each kind of device changes on the plan. */
const DRAW: { [K in Device['kind']]?: (root: ShadowRoot, hass: MapHass | undefined, device: Device<K>, model: PlanModel) => void } = {
  door(root, hass, { entity, opening }) {
    if (opening) root.getElementById('dr-' + opening)?.classList.toggle('door-open', stateOf(hass, entity) === 'on');
  },
  camera(root, hass, device) {
    const { active, quiet, says } = readCamera(hass, device);
    toned(root, device, active ? 'act' : quiet ? '' : 'warn', says);
    root.getElementById('cone-' + device.id)?.classList.toggle('act', active);
  },
  lock(root, hass, device) {
    const { tone, icon, word } = readLock(hass, device);
    toned(root, device, tone, word)?.querySelector('ha-icon')?.setAttribute('icon', icon);
  },
  cover(root, hass, cover, model) {
    const { id, entity, icon } = cover;
    const at = coverPosition(hass, entity);
    toned(root, cover, '', at == null ? say('Offline') : at ? say('{n}% open', { n: Math.round(at) }) : say('Closed'))
      ?.querySelector('ha-icon')?.setAttribute('icon', icon ?? coverLook(hass, entity).icon);
    const el = root.getElementById('ct-' + id);
    if (el) drawCloth(el, hass, cover, model.floor.unitsPerMetre);
  },
  heater(root, hass, heater) {
    const { on, hot, word, short, power, attention } = readHeater(hass, heater);
    if (word) {
      const label = toned(root, heater, attention ? 'warn' : hot ? 'hot' : '', [short ?? word, power].filter(Boolean).join(' · '))?.querySelector('.lbl');
      // How much it draws is in its room.
      if (label) write(label, attention ? '!' : short ?? word);
      return;
    }
    toned(root, heater, on ? 'hot' : '', say(isMissing(stateOf(hass, heater.entity)) ? 'Offline' : on ? 'On' : 'Off'));
  },
  ...Object.fromEntries(Object.keys(DETECTORS).map((kind) => [kind, drawDetector])),
  appliance(root, hass, appliance, model) {
    const state = readAppliance(hass, appliance);
    const tone = isUnderWay(state) ? 'act' : isWaiting(hass, appliance) ? 'wait' : state.finished ? 'warn' : '';
    const el = toned(root, appliance, tone, model.applianceText(appliance));
    if (!el) return;
    draw(state.running ? runningBadge(appliance.type) : haIcon(appliance.icon ?? wordsOf(appliance).icon), el);
    el.title = model.applianceText(appliance);
  },
  vacuum(root, hass, vacuum) {
    // At rest it is only a badge. What exactly it does, and its battery, are in the side panel and in Chores.
    const { cleaning, returning, error, text } = readVacuum(hass, vacuum);
    const shown = error ? say('Needs help') : cleaning ? say('Cleaning') : returning ? say('Going home') : '';
    // What stands below it is in its name as it stands there, for whoever says it aloud.
    const says = text.includes(shown) ? text : `${shown} · ${text}`;
    const label = toned(root, vacuum, cleaning || returning ? 'act' : error ? 'bad' : '', says)?.querySelector('.lbl');
    if (label) write(label, shown);
  },
  other(root, hass, device) {
    const { offline, tone, icon, says } = readOther(hass, device);
    const el = toned(root, device, offline ? 'warn' : TONES[tone] ?? '', says);
    if (!el) return;
    el.querySelector('ha-icon')?.setAttribute('icon', icon);
    el.title = `${device.name} · ${says}`;
  },
  // Speakers ring while they play, with what plays beside them.
  player(root, hass, { id, name, entity }) {
    const el = root.getElementById('spk-' + id);
    if (!el) return;
    const { state, attributes: a = {} } = stateObj(hass, entity) ?? { state: '' };
    const playing = state === 'playing';
    el.classList.toggle('on', playing);
    el.classList.toggle('paused', state === 'paused');
    const text = playing || state === 'paused' ? [a.media_title, a.media_artist].filter(Boolean).join(' · ') : '';
    el.setAttribute('aria-label', [name, text || say(isMissing(state) ? 'Offline' : 'Nothing playing')].join(' · '));
    const label = el.querySelector<HTMLElement>('.st')!;
    write(label, text);
    label.style.display = text ? '' : 'none';
    el.querySelector('ha-icon')?.setAttribute('icon', playing ? 'mdi:speaker-play' : 'mdi:speaker');
  },
};

/** Gives a device's badge its tone, and a screen reader what it stands for: `says` is what the device is doing. */
function toned(root: ShadowRoot, { id, name }: Device, tone: string, says: string) {
  const el = root.getElementById('bd-' + id);
  if (el) {
    if (el.className !== 'bd ' + tone) el.className = 'bd ' + tone;
    const named = says.toLowerCase().includes(name.toLowerCase()); // "Empty washer" says enough
    el.setAttribute('aria-label', named ? says : [name, says].filter(Boolean).join(' · '));
  }
  return el;
}

function write(el: Element, text: string) {
  if (el.textContent !== text) el.textContent = text;
}

/** The badges of one kind of device. */
export function drawKind<K extends Device['kind']>(root: ShadowRoot, model: PlanModel, kind: K) {
  for (const device of model.placed(kind)) DRAW[kind]?.(root, model.hass, device, model);
}

export function drawBadges(root: ShadowRoot, model: PlanModel) {
  const { hass } = model;
  for (const kind of Object.keys(DRAW) as Device['kind'][]) drawKind(root, model, kind);
  const heaters = model.placed('heater');
  const steaming = heaters.some((heater) => {
    const status = readHeater(hass, heater);
    return heater.manual_reset ? heaters.length === 1 && status.hot : status.hot;
  });
  for (const id of ['tub', 'steam']) root.getElementById(id)?.classList.toggle('on', steaming);
}
