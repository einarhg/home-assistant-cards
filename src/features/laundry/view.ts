// An appliance's section: its state, program and what the program allows, and its buttons.

import type { HassStates } from '../../core/ha.ts';
import { attrOf, stateOf } from '../../core/ha.ts';
import { esc } from '../../core/text.ts';
import { applianceColour, displayTime, isWaiting, moduleOf, readAppliance, statusWord, timeLeft, wordsOf } from '../../devices/appliance/index.ts';
import type { Appliance, ApplianceState, ProgramChoice } from '../../devices/appliance/index.ts';

export interface LaundryView {
  /** A choice as it is shown: one just picked, else the state. */
  shown(id: string): string;
  /** A program just picked, before the appliance has it. */
  program?: string | undefined;
  /** The appliance is loading a new program. */
  loading: boolean;
  /** The first tap on Stop is done. */
  stopArmed: boolean;
}

export function laundrySection(hass: HassStates | undefined, appliance: Appliance, x: LaundryView) {
  const module = moduleOf(appliance);
  const st = readAppliance(hass, appliance);
  const words = wordsOf(appliance);
  const { id } = appliance;
  const locked = st.off || st.running || st.paused || st.scheduled;
  const busy = locked && !st.off;
  const left = timeLeft(st.secondsLeft);
  const color = applianceColour(st, '#9aa6c0');
  const [program, ...others] = module.choices(hass, appliance, busy ? undefined : x.program);
  const picked = program?.options.find(({ value }) => value === (x.program ?? x.shown(program.id)));
  const name = busy ? st.program : program ? picked?.label ?? '' : st.program;
  const line = [name, st.running && left ? left + ' left' : '', st.running && st.progress ? Math.round(st.progress) + '%' : ''].filter(Boolean).join(' · ') || (st.off || !program ? '' : 'Pick a program');
  const troubles = (appliance.problems ?? []).filter((id) => stateOf(hass, id) === 'on')
    .map((id) => String(attrOf(hass, id, 'friendly_name') || id).replace(/^.*?(?:washer|dryer|dishwasher) /i, ''));
  const updating = !!x.program || x.loading;
  const prompt = locked ? '–' : updating ? 'Updating…' : !picked ? 'Pick a program first' : 'Choose';
  const note = st.off ? '' : busy ? 'Settings are locked while it is running' : updating ? 'Waiting for the machine to load the program…' : '';
  const button = (command: 'start' | 'pause' | 'stop' | 'power', a: string, icon: string, title: string, cls = '') => {
    const call = module.call(hass, appliance, { do: command });
    if (!call) return '';
    const dead = command !== 'power' && stateOf(hass, String(call[2].entity_id)) === 'unavailable';
    return `<button class="rb ${dead ? 'dis' : ''}${cls ? ' ' + cls : ''}" data-a="${a}" data-w="${esc(id)}" title="${title}"><ha-icon icon="${icon}"></ha-icon></button>`;
  };
  const buttons = button('power', 'wpower', 'mdi:power', 'Power', st.off ? '' : 'on') + button('start', 'wstart', 'mdi:play', 'Start') + button('pause', 'wpause', 'mdi:pause', 'Pause')
    + button('stop', 'wstop', x.stopArmed ? 'mdi:alert' : 'mdi:stop', x.stopArmed ? 'Tap again to stop' : 'Stop', x.stopArmed ? 'arm' : '');

  return `<div class="ttl"><span><ha-icon icon="${words.icon}"></ha-icon>${esc(words.section)}</span><span>${st.cycles ? esc(st.cycles) + ' cycles' : ''}</span></div> <div class="wtop">${machine(st, color, statusWord(appliance, st))}<div class="vt" data-a="info" data-e="${esc(appliance.entity)}"><div class="big" style="color:${color}">${esc(statusWord(appliance, st))}</div><div class="sub" style="white-space:normal">${esc(line)}</div> ${st.running || st.paused ? `<div class="bar wbar"><i style="width:${st.progress}%;background:${color}"></i></div>` : ''}</div></div> ${isWaiting(hass, appliance) && !st.running ? `<div class="ban warn"><ha-icon icon="mdi:basket-unfill"></ha-icon><div><b>${words.waiting}</b>${words.inside}</div><button class="pill paper sm" data-a="emptied" data-w="${esc(id)}">Mark emptied</button></div>` : ''} ${troubles.length ? `<div class="ban bad"><ha-icon icon="mdi:alert-circle"></ha-icon><div><b>${esc(appliance.name)} needs attention</b>${esc(troubles.join(', '))}</div></div>` : ''}
    ${program ? `<span class="lbl">${program.name}</span>${select(id, program, x.shown(program.id), 'Choose program', locked)} ${others.length ? `<div class="grid2">${others.map((choice) => `<div><span class="lbl">${choice.name}</span>${select(id, choice, x.shown(choice.id), prompt, locked || updating)}</div>`).join(' ')}</div>` : ''} <span class="note">${note ? esc(note) : '&nbsp;'}</span>` : ''}
    ${buttons ? `<div class="wctl">${buttons}</div>` : ''}`;
}

/** A list for one choice, or what the program says instead. */
function select(id: string, { id: entity, options, fixed }: ProgramChoice, value: string, placeholder: string, disabled: boolean) {
  const known = options.some((o) => o.value === value);
  const first = fixed ? `<option value="" selected disabled>${esc(fixed)}</option>` : known ? '' : `<option value="" selected disabled>${esc(placeholder)}</option>`;
  const rest = fixed ? '' : options.map((o) => `<option value="${esc(o.value)}" ${o.value === value ? 'selected' : ''}>${esc(o.label)}</option>`).join('');
  return `<div class="selw"><select data-sel="${esc(entity)}" data-w="${esc(id)}" ${disabled || !options.length || fixed ? 'disabled' : ''}>${first}${rest}</select><ha-icon icon="mdi:chevron-down"></ha-icon></div>`;
}

const RING = 2 * Math.PI * 32; // length of the progress ring

/** Colours of the clothes drawn in the drum. */
export const CLOTHES = ['#ef6f8e', '#6fa8ef', '#f2c14e', '#8be0a4', '#c28bf2'];
export const drumContents = CLOTHES.map((fill, i) => {
  const a = (i / 5) * Math.PI * 2;
  const x = 50 + 13 * Math.cos(a);
  const y = 72 + 13 * Math.sin(a);
  return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="8" ry="5" transform="rotate(${((180 * a) / Math.PI + 40).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${fill}" opacity=".9"/>`;
}).join('');

/** The small machine: power light, display (time left or state), progress ring, drum. */
function machine(st: ApplianceState, color: string, status: string) {
  const display = st.running && st.secondsLeft != null ? displayTime(st.secondsLeft) : st.offline ? '–' : status.slice(0, 6).toUpperCase();
  return `<svg class="wm" viewBox="0 0 100 120"><rect x="6" y="4" width="88" height="112" rx="13" fill="rgba(255,255,255,.1)" stroke="rgba(255,255,255,.4)" stroke-width="2"/><line x1="6" y1="28" x2="94" y2="28" stroke="rgba(255,255,255,.3)" stroke-width="1.5"/> <circle cx="20" cy="16" r="4" fill="${st.off ? 'rgba(255,255,255,.3)' : color}"/><rect x="36" y="10" width="44" height="12" rx="3" fill="rgba(0,0,0,.4)"/> <text x="58" y="19.5" text-anchor="middle" font-size="8" font-family="ui-monospace,Menlo,monospace" font-weight="700" fill="${color}">${esc(display)}</text> <circle cx="50" cy="72" r="32" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="4"/> ${st.progress > 0 && (st.running || st.paused) ? `<circle cx="50" cy="72" r="32" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${((st.progress / 100) * RING).toFixed(1)} ${RING.toFixed(1)}" transform="rotate(-90 50 72)"/>` : ''} <circle cx="50" cy="72" r="26" fill="rgba(8,16,40,.65)"/><g class="drum ${st.running ? 'on' : ''}">${drumContents}</g> ${st.finished ? '<path d="M39 72 l8 8 l15 -16" fill="none" stroke="#86efac" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>' : ''} <ellipse cx="40" cy="58" rx="10" ry="5" transform="rotate(-35 40 58)" fill="#fff" opacity=".14"/></svg>`;
}
