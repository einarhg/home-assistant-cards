// The badges on the plan: locks, detectors, heaters, appliances, robots at their dock and speakers, wherever the
// home's settings place them; and the doors and curtains that move.

import { stateObj, stateOf } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import { isUnderWay, isWaiting, readAppliance, wordsOf } from '../../devices/appliance/index.ts';
import { coverLook, coverPosition } from '../../devices/cover.ts';
import { DETECTORS, isDetector, readDetector, wordsOf as detectorWords } from '../../devices/detector.ts';
import type { Detector } from '../../devices/detector.ts';
import { heaterIcon, readHeater } from '../../devices/heater.ts';
import { readLock } from '../../devices/lock.ts';
import { readOther } from '../../devices/other/index.ts';
import type { Tone } from '../../devices/other/index.ts';
import { readVacuum } from '../../devices/vacuum/index.ts';
import { drumContents } from '../../features/laundry/view.ts';
import type { Device } from '../../home/home.ts';
import type { Point } from '../../home/plan.ts';
import { haIcon } from '../../ui/icon.ts';
import type { MapHass, PlanModel } from './model.ts';

/** A simplified machine for the small badge. Only the clothes move. */
const runningMachine = `<svg class="washer" viewBox="0 0 100 120" aria-hidden="true">
  <rect x="7" y="5" width="86" height="110" rx="14" fill="none" stroke="currentColor" stroke-width="7"/>
  <path d="M23 22h12m23 0h17" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>
  <circle cx="50" cy="72" r="32" fill="#0c2037" stroke="currentColor" stroke-width="6"/>
  <g class="drum on">${drumContents}</g>
</svg>`;

export function badgesHtml(model: PlanModel) {
  const place = ({ at, atPortrait }: Device): Point | undefined => (model.portrait && atPortrait) || at;
  /** A mark for a device that shows nowhere else: a crowded plan never hides its badge. */
  const alone = (device: Device) => (model.isElsewhere(device) ? '' : ' data-alone');
  const badge = (device: Device, symbol: string, tap = `data-more="${esc(device.entity)}"`) => {
    const at = place(device);
    if (!at) return '';
    return `<div class="bd" id="bd-${device.id}" data-kind="${device.kind}"${alone(device)} ${tap} style="${model.planStyle(...at)}">${haIcon(symbol)}</div>`;
  };
  const robot = (vacuum: Device<'vacuum'>) => {
    const at = place(vacuum);
    if (!at) return '';
    const { id } = vacuum;
    const dock = `style="${model.planStyle(...at)}"`;
    return [
      `<div class="bd" id="bd-${id}" data-kind="vacuum"${alone(vacuum)} data-dock="${id}" ${dock}>${haIcon('mdi:robot-vacuum')}<span class="lbl"></span></div>`,
      vacuum.map ? `<div class="vdot" id="vdot-${id}" ${dock}><i class="nose"></i>${haIcon('mdi:robot-vacuum')}</div>` : '',
    ].join('');
  };
  const speaker = (player: Device<'player'>) => {
    const at = place(player);
    if (!at) return '';
    const what = `data-act="spk" data-e="${esc(player.entity)}" title="${esc(player.name)}" style="${model.planStyle(...at)}"`;
    return [
      `<div class="spk" id="spk-${player.id}"${alone(player)} ${what}>${haIcon('mdi:speaker')}`,
      '<i class="ring"></i><i class="ring r2"></i><span class="st"></span></div>',
    ].join('');
  };
  return [
    ...model.placed('lock').map((device) => badge(device, 'mdi:lock')),
    ...model.placed('appliance').map((machine) => badge(machine, machine.icon ?? wordsOf(machine).icon, `data-wash="${machine.id}"`)),
    ...model.placed('vacuum').map(robot),
    ...model.placed('heater').map((device) => badge(device, heaterIcon(device))),
    ...model.here().filter(isDetector).map((device) => badge(device, device.icon ?? detectorWords(device).icon)),
    // One with a line is drawn as it hangs.
    ...model.placed('cover').filter(({ line }) => !line).map((device) => badge(device, 'mdi:curtains', `data-cover="${device.id}"`)),
    ...model.placed('other').map((device) => badge(device, readOther(model.hass, device).icon)),
    ...model.placed('player').map(speaker),
  ].join('');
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
  cover(root, hass, { id, entity, line, icon }) {
    root.querySelector(`#bd-${id} ha-icon`)?.setAttribute('icon', icon ?? coverLook(hass, entity).icon);
    const el = root.getElementById('ct-' + id);
    if (!el || !line) return;
    const shut = 0.12 + 0.88 * (1 - coverPosition(hass, entity) / 100);
    const [x, y, dx, dy] = line;
    const end = (x + dx * shut).toFixed(1);
    el.setAttribute('d', `M${x} ${y}` + (dy ? `L${end} ${(y + dy * shut).toFixed(1)}` : `H${end}`));
  },
  heater(root, hass, heater) {
    toned(root, heater, readHeater(hass, heater).on ? 'hot' : '');
  },
  ...Object.fromEntries(Object.keys(DETECTORS).map((kind) => [kind, drawDetector])),
  appliance(root, hass, appliance, model) {
    const state = readAppliance(hass, appliance);
    const el = toned(root, appliance, isUnderWay(state) ? 'act' : isWaiting(hass, appliance) ? 'wait' : state.finished ? 'warn' : '');
    if (!el) return;
    if (state.running !== !!el.querySelector('.washer')) el.innerHTML = state.running ? runningMachine : haIcon(appliance.icon ?? wordsOf(appliance).icon);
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
