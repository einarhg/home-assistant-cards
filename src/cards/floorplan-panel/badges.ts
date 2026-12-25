// The badges on the plan: locks, detectors, heaters, appliances, robots at their dock and speakers, wherever the
// home's settings place them; and the doors and curtains that move.

import { stateObj, stateOf } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { isUnderWay, isWaiting, readAppliance, runningBadge, wordsOf } from '../../devices/appliance/index.ts';
import { coverLook, coverPosition, hasFolds } from '../../devices/cover.ts';
import { DETECTORS, isDetector, readDetector, wordsOf as detectorWords } from '../../devices/detector.ts';
import type { Detector } from '../../devices/detector.ts';
import { heaterIcon, readHeater } from '../../devices/heater.ts';
import { readLock } from '../../devices/lock.ts';
import { readOther } from '../../devices/other/index.ts';
import type { Tone } from '../../devices/other/index.ts';
import { readVacuum } from '../../devices/vacuum/index.ts';
import { clothPath } from '../../features/floorplan/curtain.ts';
import type { Device } from '../../home/home.ts';
import type { Point } from '../../home/plan.ts';
import { attributes, draw, html } from '../../ui/html.ts';
import type { Attributes } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import type { MapHass, PlanModel } from './model.ts';

export function badgesHtml(model: PlanModel) {
  const place = ({ at, atPortrait }: Device): Point | undefined => (model.portrait && atPortrait) || at;
  /** A mark for a device that shows nowhere else: a crowded plan never hides its badge. */
  const alone = (device: Device) => !model.isElsewhere(device);
  const badge = (device: Device, symbol: string, tap: Attributes = { 'data-more': device.entity }) => {
    const at = place(device);
    return at && html`<div class="bd" id="bd-${device.id}" data-kind=${device.kind} ?data-alone=${alone(device)} ${attributes(tap)}
      style=${model.planStyle(...at)}>${haIcon(symbol)}</div>`;
  };
  const robot = (vacuum: Device<'vacuum'>) => {
    const at = place(vacuum);
    if (!at) return '';
    const { id } = vacuum;
    const dock = model.planStyle(...at);
    return html`<div class="bd" id="bd-${id}" data-kind="vacuum" ?data-alone=${alone(vacuum)} data-dock=${id} style=${dock}>${
      haIcon('mdi:robot-vacuum')}<span class="lbl"></span></div>
      ${vacuum.map ? html`<div class="vdot" id="vdot-${id}" style=${dock}><i class="nose"></i>${haIcon('mdi:robot-vacuum')}</div>` : ''}`;
  };
  const speaker = (player: Device<'player'>) => {
    const at = place(player);
    return at && html`<div class="spk" id="spk-${player.id}" ?data-alone=${alone(player)} data-act="spk" data-e=${player.entity} title=${player.name}
      style=${model.planStyle(...at)}>${haIcon('mdi:speaker')}<i class="ring"></i><i class="ring r2"></i><span class="st"></span></div>`;
  };
  return [
    model.placed('lock').map((device) => badge(device, 'mdi:lock')),
    model.placed('appliance').map((machine) => badge(machine, machine.icon ?? wordsOf(machine).icon, { 'data-wash': machine.id })),
    model.placed('vacuum').map(robot),
    model.placed('heater').map((device) => badge(device, heaterIcon(device))),
    model.here().filter(isDetector).map((device) => badge(device, device.icon ?? detectorWords(device).icon)),
    // One with a line is drawn as it hangs.
    model.placed('cover').filter(({ line }) => !line).map((device) => badge(device, 'mdi:curtains', { 'data-cover': device.id })),
    model.placed('other').map((device) => badge(device, readOther(model.hass, device).icon)),
    model.placed('player').map(speaker),
  ];
}

function drawDetector(root: ShadowRoot, hass: MapHass | undefined, device: Detector) {
  toned(root, device, { danger: 'bad', clear: 'good', offline: 'warn' }[readDetector(hass, device)]);
}

/** How the plan shows what a device of no kind says about itself. */
const TONES: Readonly<Record<Tone, string>> = { '': '', active: 'act', good: 'good', attention: 'warn', problem: 'bad' };

/** What each kind of device changes on the plan. */
const DRAW: { [K in Device['kind']]?: (root: ShadowRoot, hass: MapHass | undefined, device: Device<K>, model: PlanModel) => void } = {
  door(root, hass, { entity, opening }) {
    if (opening) root.getElementById('dr-' + opening)?.classList.toggle('door-open', stateOf(hass, entity) === 'on');
  },
  lock(root, hass, device) {
    const { tone, icon } = readLock(hass, device);
    toned(root, device, tone)?.querySelector('ha-icon')?.setAttribute('icon', icon);
  },
  cover(root, hass, { id, entity, line, icon }, model) {
    root.querySelector(`#bd-${id} ha-icon`)?.setAttribute('icon', icon ?? coverLook(hass, entity).icon);
    const el = root.getElementById('ct-' + id);
    if (!el || !line) return;
    const cloth = clothPath(line, coverPosition(hass, entity), hasFolds(hass, entity), model.floor.unitsPerMetre);
    for (const path of el.querySelectorAll('.cloth,.fold')) path.setAttribute('d', cloth);
  },
  heater(root, hass, heater) {
    toned(root, heater, readHeater(hass, heater).on ? 'hot' : '');
  },
  ...Object.fromEntries(Object.keys(DETECTORS).map((kind) => [kind, drawDetector])),
  appliance(root, hass, appliance, model) {
    const state = readAppliance(hass, appliance);
    const el = toned(root, appliance, isUnderWay(state) ? 'act' : isWaiting(hass, appliance) ? 'wait' : state.finished ? 'warn' : '');
    if (!el) return;
    draw(state.running ? runningBadge(appliance.type) : haIcon(appliance.icon ?? wordsOf(appliance).icon), el);
    el.title = model.applianceText(appliance);
  },
  vacuum(root, hass, vacuum) {
    // At rest it is only a badge. What exactly it does, and its battery, are in the side panel and in Chores.
    const { cleaning, returning, error } = readVacuum(hass, vacuum);
    const label = toned(root, vacuum, cleaning || returning ? 'act' : error ? 'bad' : '')?.querySelector('.lbl');
    if (label) write(label, error ? say('Needs help') : cleaning ? say('Cleaning') : returning ? say('Going home') : '');
  },
  other(root, hass, device) {
    const { offline, tone, icon, says } = readOther(hass, device);
    const el = toned(root, device, offline ? 'warn' : TONES[tone] ?? '');
    if (!el) return;
    el.querySelector('ha-icon')?.setAttribute('icon', icon);
    el.title = `${device.name} · ${says}`;
  },
  // Speakers ring while they play, with what plays beside them.
  player(root, hass, { id, entity }) {
    const el = root.getElementById('spk-' + id);
    if (!el) return;
    const { state, attributes: a = {} } = stateObj(hass, entity) ?? { state: '' };
    const playing = state === 'playing';
    el.classList.toggle('on', playing);
    el.classList.toggle('paused', state === 'paused');
    const text = playing || state === 'paused' ? [a.media_title, a.media_artist].filter(Boolean).join(' · ') : '';
    const label = el.querySelector<HTMLElement>('.st')!;
    write(label, text);
    label.style.display = text ? '' : 'none';
    el.querySelector('ha-icon')?.setAttribute('icon', playing ? 'mdi:speaker-play' : 'mdi:speaker');
  },
};

/** Gives a device's badge its tone. */
function toned(root: ShadowRoot, { id }: Device, tone: string) {
  const el = root.getElementById('bd-' + id);
  if (el) el.className = 'bd ' + tone;
  return el;
}

function write(el: Element, text: string) {
  if (el.textContent !== text) el.textContent = text;
}

export function drawBadges(root: ShadowRoot, model: PlanModel) {
  const { hass } = model;
  const drawAll = <K extends Device['kind']>(kind: K) => {
    for (const device of model.placed(kind)) DRAW[kind]?.(root, hass, device, model);
  };
  for (const kind of Object.keys(DRAW) as Device['kind'][]) drawAll(kind);
  const steaming = model.placed('heater').some((heater) => readHeater(hass, heater).on);
  for (const id of ['tub', 'steam']) root.getElementById(id)?.classList.toggle('on', steaming);
}
