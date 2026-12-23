// The badges on the plan: locks, smoke detectors, heaters, appliances, robots at their dock and speakers, wherever the
// home's settings place them; and the doors and curtains that move.

import { isMissing, stateObj, stateOf } from '../../core/ha.ts';
import { esc } from '../../core/text.ts';
import { isUnderWay, isWaiting, readAppliance, wordsOf } from '../../devices/appliance/index.ts';
import { coverPosition } from '../../devices/cover.ts';
import { readHeater } from '../../devices/heater.ts';
import { readVacuum } from '../../devices/vacuum/index.ts';
import { drumContents } from '../../features/laundry/view.ts';
import type { Device } from '../../home/home.ts';
import type { Point } from '../../home/plan.ts';
import type { PlanModel } from './model.ts';

/** A simplified machine for the small badge. Only the clothes move. */
const runningMachine = `<svg class="washer" viewBox="0 0 100 120" aria-hidden="true">
  <rect x="7" y="5" width="86" height="110" rx="14" fill="none" stroke="currentColor" stroke-width="7"/>
  <path d="M23 22h12m23 0h17" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>
  <circle cx="50" cy="72" r="32" fill="#0c2037" stroke="currentColor" stroke-width="6"/>
  <g class="drum on">${drumContents}</g>
</svg>`;
const icon = (name: string) => `<ha-icon icon="${name}"></ha-icon>`;

export function badgesHtml(model: PlanModel) {
  const place = ({ at, atPortrait }: Device): Point | undefined => (model.portrait && atPortrait) || at;
  const badge = (device: Device, symbol: string, tap = `data-more="${esc(device.entity)}"`, more = '') => {
    const at = place(device);
    return at ? `<div class="bd" id="bd-${device.id}" data-kind="${device.kind}" ${tap} style="${model.planStyle(...at)}">${symbol}${more}</div>` : '';
  };
  const machines = model.placed('appliance').map((a) => badge(a, icon(a.icon ?? wordsOf(a).icon), `data-wash="${a.id}"`)).join('');
  const locks = model.placed('lock').map((d) => badge(d, icon('mdi:lock'))).join('');
  const robots = model.placed('vacuum').map((v) => {
    const at = place(v);
    if (!at) return '';
    const dock = model.planStyle(...at);
    return `<div class="bd" id="bd-${v.id}" data-kind="vacuum" data-dock="${v.id}" style="${dock}">${icon('mdi:robot-vacuum')}<span class="lbl"></span></div>`
      + (v.map ? `<div class="vdot" id="vdot-${v.id}" style="${dock}"><i class="nose"></i>${icon('mdi:robot-vacuum')}</div>` : '');
  }).join('');
  const heaters = model.placed('heater').map((d) => badge(d, icon(d.icon ?? 'mdi:hot-tub'))).join('');
  const smoke = model.placed('smoke').map((d) => badge(d, icon('mdi:smoke-detector-variant'))).join('');
  const speakers = model.placed('player').map((d) => {
    const at = place(d);
    return at ? `<div class="spk" id="spk-${d.id}" data-act="spk" data-e="${esc(d.entity)}" title="${esc(d.name)}" style="${model.planStyle(...at)}">${icon('mdi:speaker')}<i class="ring"></i><i class="ring r2"></i><span class="st"></span></div>` : '';
  }).join('');
  return locks + machines + robots + heaters + smoke + speakers;
}

export function drawBadges(root: ShadowRoot, model: PlanModel) {
  const { hass: h } = model;
  const find = (device: Device) => root.getElementById('bd-' + device.id);
  const look = (el: HTMLElement | null, tone: string) => { if (el) el.className = 'bd ' + tone; };

  for (const { entity, opening } of model.placed('door')) if (opening) root.getElementById('dr-' + opening)?.classList.toggle('door-open', stateOf(h, entity) === 'on');

  for (const device of model.placed('lock')) {
    const lock = stateOf(h, device.entity);
    const el = find(device);
    look(el, lock === 'locked' ? 'good' : lock === 'jammed' ? 'bad' : isMissing(lock) ? '' : 'warn');
    el?.querySelector('ha-icon')?.setAttribute('icon', lock === 'locked' ? 'mdi:lock' : lock === 'jammed' ? 'mdi:lock-alert' : 'mdi:lock-open-variant');
  }

  for (const { id, entity, line } of model.placed('cover')) {
    const el = root.getElementById('ct-' + id);
    if (!el || !line) continue;
    const pos = coverPosition(h, entity);
    const shut = 0.12 + 0.88 * (1 - pos / 100);
    const [x, y, dx, dy] = line;
    const end = (x + dx * shut).toFixed(1);
    el.setAttribute('d', `M${x} ${y}` + (dy ? `L${end} ${(y + dy * shut).toFixed(1)}` : `H${end}`));
  }

  const heaters = model.placed('heater');
  for (const heater of heaters) look(find(heater), readHeater(h, heater).on ? 'hot' : '');
  const steaming = heaters.some((heater) => readHeater(h, heater).on);
  for (const id of ['tub', 'steam']) root.getElementById(id)?.classList.toggle('on', steaming);

  for (const device of model.placed('smoke')) {
    const smoke = stateOf(h, device.entity);
    look(find(device), smoke === 'on' ? 'bad' : smoke === 'off' ? 'good' : 'warn');
  }

  for (const appliance of model.placed('appliance')) {
    const el = find(appliance);
    if (!el) continue;
    const state = readAppliance(h, appliance);
    look(el, isUnderWay(state) ? 'act' : isWaiting(h, appliance) ? 'wait' : state.finished ? 'warn' : '');
    if (state.running !== !!el.querySelector('.washer')) el.innerHTML = state.running ? runningMachine : icon(appliance.icon ?? wordsOf(appliance).icon);
    el.title = model.applianceText(appliance);
  }

  for (const vacuum of model.placed('vacuum')) {
    const el = find(vacuum);
    if (!el) continue;
    const v = readVacuum(h, vacuum);
    look(el, v.cleaning || v.returning ? 'act' : v.error ? 'bad' : '');
    const text = v.error ? 'Error' : v.offline ? '–' : `${v.text}${!v.cleaning && !v.returning && v.battery != null ? ` · ${Math.round(v.battery)}%` : ''}`;
    const label = el.querySelector('.lbl');
    if (label && label.textContent !== text) label.textContent = text;
  }

  // Speakers ring while they play, with what plays beside them.
  for (const { id, entity } of model.placed('player')) {
    const el = root.getElementById('spk-' + id);
    if (!el) continue;
    const { state, attributes: a = {} } = stateObj(h, entity) ?? { state: '' };
    const playing = state === 'playing';
    el.classList.toggle('on', playing);
    el.classList.toggle('paused', state === 'paused');
    const text = playing || state === 'paused' ? [a.media_title, a.media_artist].filter(Boolean).join(' · ') : '';
    const label = el.querySelector<HTMLElement>('.st')!;
    if (label.textContent !== text) label.textContent = text;
    label.style.display = text ? '' : 'none';
    el.querySelector('ha-icon')?.setAttribute('icon', playing ? 'mdi:speaker-play' : 'mdi:speaker');
  }
}
