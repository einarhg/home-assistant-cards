// An appliance's section: its state, program and what the program allows, and its buttons.

import type { HassStates } from '../../core/ha.ts';
import { attrOf, stateOf } from '../../core/ha.ts';
import { say, sayCount } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import { haIcon } from '../../ui/icon.ts';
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
  const st = readAppliance(hass, appliance);
  const busy = st.running || st.paused || st.scheduled;
  const [program, ...others] = moduleOf(appliance).choices(hass, appliance, busy ? undefined : x.program);
  const picked = program?.options.find(({ value }) => value === (x.program ?? x.shown(program.id)));
  const name = busy || !program ? st.program : picked?.label ?? '';
  return [
    head(appliance, st, name, !!program, busy || st.finished || isWaiting(hass, appliance)),
    banners(hass, appliance, st),
    program && !st.off && programs(appliance, st, x, program, others, !!picked),
    buttons(hass, appliance, st, x.stopArmed),
  ].filter(Boolean).join('');
}

/** The machine with its state, and its program with what is left. `full`: there is a load in it. */
function head(appliance: Appliance, st: ApplianceState, program: string, choosable: boolean, full: boolean) {
  const words = wordsOf(appliance);
  const color = applianceColour(st, '#9aa6c0');
  const status = statusWord(appliance, st);
  const left = timeLeft(st.secondsLeft);
  const line = [
    program, st.running && left && say('{time} left', { time: left }), st.running && st.progress && `${Math.round(st.progress)}%`,
  ].filter(Boolean).join(' · ');
  const bar = `<div class="bar wbar"><i style="width:${st.progress}%;background:${color}"></i></div>`;
  return [
    `<div class="ttl"><span><ha-icon icon="${words.icon}"></ha-icon>${esc(words.section)}</span>`,
    `<span>${st.cycles ? sayCount(Number(st.cycles), '{n} cycle|{n} cycles', { n: esc(st.cycles) }) : ''}</span></div>`,
    `<div class="wtop">${machine(st, color, status, full)}<div class="vt" data-a="info" data-e="${esc(appliance.entity)}">`,
    `<div class="big" style="color:${color}">${esc(status)}</div>`,
    `<div class="sub">${esc(line || (st.off || !choosable ? '' : say('Pick a program')))}</div>`,
    st.running || st.paused ? bar : '', '</div></div>',
  ].join('');
}

/** A finished load still inside, and what the appliance reports as wrong. */
function banners(hass: HassStates | undefined, appliance: Appliance, st: ApplianceState) {
  const words = wordsOf(appliance);
  const troubles = (appliance.problems ?? []).filter((id) => stateOf(hass, id) === 'on')
    .map((id) => String(attrOf(hass, id, 'friendly_name') || id).replace(/^.*?(?:washer|dryer|dishwasher) /i, ''));
  return [
    isWaiting(hass, appliance) && !st.running && [
      `<div class="ban warn"><ha-icon icon="mdi:basket-unfill"></ha-icon><div><b>${words.waiting}</b>${words.inside}</div>`,
      `<button class="pill paper sm" data-a="emptied" data-w="${esc(appliance.id)}">${say('Mark emptied')}</button></div>`,
    ].join(''),
    troubles.length && [
      '<div class="ban bad"><ha-icon icon="mdi:alert-circle"></ha-icon>',
      `<div><b>${esc(say('{name} needs attention', { name: appliance.name }))}</b>${esc(troubles.join(', '))}</div></div>`,
    ].join(''),
  ].filter(Boolean).join('');
}

/** The program, what it allows, and why something can't be chosen now. */
function programs({ id }: Appliance, st: ApplianceState, x: LaundryView, program: ProgramChoice, others: ProgramChoice[], picked: boolean) {
  const busy = st.running || st.paused || st.scheduled;
  const locked = busy;
  const updating = !!x.program || x.loading;
  const prompt = locked ? '–' : say(updating ? 'Updating…' : !picked ? 'Pick a program first' : 'Choose');
  const note = busy ? say('Settings are locked while it is running') : updating ? say('Waiting for the machine to load the program…') : '';
  const list = (choice: ProgramChoice, placeholder: string, disabled: boolean) =>
    `<span class="lbl">${choice.name}</span>${select(id, choice, x.shown(choice.id), placeholder, disabled)}`;
  const rest = others.map((choice) => `<div>${list(choice, prompt, locked || updating)}</div>`).join('');
  return [
    list(program, say('Choose program'), locked),
    rest && `<div class="grid2">${rest}</div>`,
    `<span class="note">${note ? esc(note) : '&nbsp;'}</span>`,
  ].join('');
}

/** The buttons the appliance has a command for. */
function buttons(hass: HassStates | undefined, appliance: Appliance, st: ApplianceState, stopArmed: boolean) {
  const button = (command: 'start' | 'pause' | 'stop' | 'power', icon: string, title: string, cls = '') => {
    const call = moduleOf(appliance).call(hass, appliance, { do: command });
    if (!call) return '';
    const dead = command !== 'power' && stateOf(hass, String(call[2].entity_id)) === 'unavailable';
    return [
      `<button class="rb ${dead ? 'dis' : ''}${cls ? ' ' + cls : ''}" data-a="w${command}" data-w="${esc(appliance.id)}" title="${title}">`,
      `<ha-icon icon="mdi:${icon}"></ha-icon></button>`,
    ].join('');
  };
  if (st.off) {
    const can = moduleOf(appliance).call(hass, appliance, { do: 'power' });
    return can ? `<button class="pill won" data-a="wpower" data-w="${esc(appliance.id)}">${haIcon('mdi:power')}${say('Turn on')}</button>` : '';
  }
  const all = [
    button('power', 'power', say('Power [button]'), 'on'), button('start', 'play', say('Start')), button('pause', 'pause', say('Pause')),
    stopArmed ? button('stop', 'alert', say('Tap again to stop'), 'arm') : button('stop', 'stop', say('Stop')),
  ].join('');
  return all && `<div class="wctl">${all}</div>`;
}

/** A list for one choice, or what the program says instead. */
function select(id: string, { id: entity, options, fixed }: ProgramChoice, value: string, placeholder: string, disabled: boolean) {
  const option = (at: string, text: string, how: string) => `<option value="${esc(at)}" ${how}>${esc(text)}</option>`;
  const known = options.some((o) => o.value === value);
  const first = fixed || !known ? option('', fixed || placeholder, 'selected disabled') : '';
  const rest = fixed ? '' : options.map((o) => option(o.value, o.label, o.value === value ? 'selected' : '')).join('');
  return [
    `<div class="selw"><select data-sel="${esc(entity)}" data-w="${esc(id)}" ${disabled || !options.length || fixed ? 'disabled' : ''}>`,
    `${first}${rest}</select><ha-icon icon="mdi:chevron-down"></ha-icon></div>`,
  ].join('');
}

const RING = 2 * Math.PI * 32; // length of the progress ring

/** Colours of the clothes drawn in the drum. */
export const CLOTHES = ['#ef6f8e', '#6fa8ef', '#f2c14e', '#8be0a4', '#c28bf2'];
export const drumContents = CLOTHES.map((fill, i) => {
  const a = (i / 5) * Math.PI * 2;
  const x = 50 + 13 * Math.cos(a);
  const y = 72 + 13 * Math.sin(a);
  const [cx, cy, turn] = [x.toFixed(1), y.toFixed(1), ((180 * a) / Math.PI + 40).toFixed(0)];
  return `<ellipse cx="${cx}" cy="${cy}" rx="8" ry="5" transform="rotate(${turn} ${cx} ${cy})" fill="${fill}" opacity=".9"/>`;
}).join('');

/** The small machine: power light, display (time left or state), progress ring, drum. */
function machine(st: ApplianceState, color: string, status: string, full: boolean) {
  const word = status.length > 8 ? `${status.slice(0, 7)}…` : status;
  const display = st.running && st.secondsLeft != null ? displayTime(st.secondsLeft) : st.offline ? '–' : word.toUpperCase();
  const done = `${((st.progress / 100) * RING).toFixed(1)} ${RING.toFixed(1)}`;
  const ring = [
    `<circle cx="50" cy="72" r="32" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round"`,
    ` stroke-dasharray="${done}" transform="rotate(-90 50 72)"/>`,
  ].join('');
  const tick = '<path d="M39 72 l8 8 l15 -16" fill="none" stroke="#86efac" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>';
  return `<svg class="wm" viewBox="0 0 100 120">
    <rect x="6" y="4" width="88" height="112" rx="13" fill="rgba(255,255,255,.1)" stroke="rgba(255,255,255,.4)" stroke-width="2"/>
    <line x1="6" y1="28" x2="94" y2="28" stroke="rgba(255,255,255,.3)" stroke-width="1.5"/>
    <circle cx="20" cy="16" r="4" fill="${st.off ? 'rgba(255,255,255,.3)' : color}"/>
    <rect x="36" y="10" width="44" height="12" rx="3" fill="rgba(0,0,0,.4)"/>
    <text x="58" y="19.5" text-anchor="middle" font-size="8" font-family="ui-monospace,Menlo,monospace" font-weight="700" fill="${color}">${esc(display)}</text>
    <circle cx="50" cy="72" r="32" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="4"/>
    ${st.progress > 0 && (st.running || st.paused) ? ring : ''}
    <circle cx="50" cy="72" r="26" fill="rgba(8,16,40,.65)"/>
    ${full ? `<g class="drum ${st.running ? 'on' : ''}">${drumContents}</g>` : ''}
    ${st.finished ? tick : ''}
    <ellipse cx="40" cy="58" rx="10" ry="5" transform="rotate(-35 40 58)" fill="#fff" opacity=".14"/></svg>`;
}
