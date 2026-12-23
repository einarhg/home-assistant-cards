// The laundry section: the washer's state, program, temperature and spin, and its buttons.
// Temperature and spin lists show only what the picked program allows.

import { attrOf, isMissing, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import type { WasherConfig } from './config.ts';
import { esc } from '../../core/text.ts';
import { CLOTHES, displayTime, programCode, programName, readWasher, secondsLeft, spinName, tempName, timeLeft, washerColor } from '../../devices/appliance/washer.ts';

// What each program allows. t: temperature, s: spin, each one of:
//   [low, high]   a range on the scales below     "A"  automatic     0  not used
//   "F:<value>"   a fixed value
type Rule = [number, number] | 'A' | 0 | `F:${string}`;
const PROGRAM_RULES: Record<string, { t: Rule; s: Rule } | undefined> = {
  automatic30_auto30_auto30: { t: 'A', s: 'A' },
  cotton_cotton_cotton: { t: [0, 8], s: [40, 160] },
  darkwash_darkwash_darkwash: { t: [0, 3], s: [40, 120] },
  delicatessilk_delicatessilk_delicatessilk: { t: [0, 3], s: [0, 80] },
  delicatessilk_delicatessilk_delicatessilkmp: { t: [0, 3], s: [0, 80] },
  drumclean_drumclean70_drumclean70: { t: 'F:gc70', s: [100, 120] },
  easycare_easycare_easycare: { t: [0, 5], s: [40, 140] },
  labeleu19_labeleu19_eco4060: { t: 'A', s: [40, 160] },
  mix_mix_mix: { t: [0, 5], s: [40, 160] },
  rinse_rinse_rinse: { t: 0, s: [0, 160] },
  sensitive_sensitive_sensitive: { t: [0, 5], s: [40, 160] },
  shirtsblouses_shirtsblouses_shirtsblouses: { t: [0, 5], s: [40, 80] },
  shirtsblouses_sportfitness_sportfitness: { t: [0, 3], s: [40, 80] },
  spin_spin_spindrain: { t: 0, s: [0, 160] },
  steaming_steaming_steaming: { t: 0, s: 0 },
  super153045_super1530_super1530: { t: [0, 3], s: [40, 120] },
  waterproofidos_waterproofidos_waterproofidos: { t: [0, 3], s: [40, 80] },
  wool_wool_wool: { t: [0, 3], s: [0, 80] },
};
const TEMP_SCALE = { cold: 0, gc20: 1, gc30: 2, gc40: 3, gc50: 4, gc60: 5, gc70: 6, gc80: 7, gc90: 8 };
const SPIN_SCALE = { rpm400: 40, rpm600: 60, rpm700: 70, rpm800: 80, rpm900: 90, rpm1000: 100, rpm1200: 120, rpm1400: 140, rpm1500: 150, rpm1600: 160 };

/** The options a rule allows, in scale order: { list, fixed } where `fixed` is text to show instead of a list. */
function allowed(rule: Rule | undefined, scale: Record<string, number>) {
  const all = Object.keys(scale).sort((a, b) => scale[a]! - scale[b]!);
  if (rule === undefined) return { list: all, fixed: null };
  if (rule === 0) return { list: [], fixed: 'Not used' };
  if (rule === 'A') return { list: [], fixed: 'Automatic' };
  if (typeof rule === 'string') return { list: [], fixed: rule.slice(2) };
  return { list: all.filter((k) => scale[k]! >= rule[0] && scale[k]! <= rule[1]), fixed: null };
}

/** Options of a select entity (they freeze when the washer integration loads). */
export const optionsOf = (hass: HassStates | undefined, id?: string) => {
  const options = attrOf(hass, id, 'options');
  return Array.isArray(options) ? options.filter((value: unknown): value is string => typeof value === 'string') : [];
};

/**
 * The laundry section.
 * x: { waiting (the "laundry waiting" flag), shown(id) (a picked option while HA catches up, else
 *      the state), pendingProgram (a program just picked, or undefined), loading (the washer is
 *      loading a new program), abortArmed (first tap on Abort done) }
 */
interface LaundryView {
  waiting: boolean;
  shown(id?: string): string;
  pendingProgram?: string | undefined;
  loading?: boolean | undefined;
  abortArmed: boolean;
}

export function laundrySection(hass: HassStates | undefined, w: WasherConfig, x: LaundryView) {
  const st = readWasher(hass, { op: w.op, power: w.power_state, powerSwitch: w.power_switch, finished: w.finished, progress: w.progress });
  const busy = st.run || st.pause || st.op === 'delayedstart'; // settings are locked
  const secs = secondsLeft(hass, w.remaining);
  const left = timeLeft(secs);
  const color = washerColor(st, '#9aa6c0');
  const active = stateOf(hass, w.active);
  const program = x.pendingProgram || (busy && !isMissing(active) ? active : stateOf(hass, w.program));
  const name = programName(!isMissing(active) && busy ? active : program);
  const line = [name !== '–' ? name : '', st.run && left ? left + ' left' : '', st.run && st.progress ? Math.round(st.progress) + '%' : ''].filter(Boolean).join(' · ') || (st.off ? '' : 'Pick a program');
  const errors = w.errors.filter((id) => stateOf(hass, id) === 'on').map((id) => String(attrOf(hass, id, 'friendly_name') || id).replace(/^Siemens Washer /i, ''));
  const locked = st.off || busy;
  const updating = !!x.pendingProgram || !!x.loading;
  const rule = PROGRAM_RULES[programCode(program)] || (isMissing(program) ? { t: 0, s: 0 } as const : undefined);
  const temps = allowed(rule ? rule.t : undefined, TEMP_SCALE);
  const spins = allowed(rule ? rule.s : undefined, SPIN_SCALE);
  const fixedTemp = temps.fixed ? (/^gc\d+$/i.test(temps.fixed) ? tempName(temps.fixed) + ' (fixed)' : temps.fixed) : null;
  const prompt = locked ? '–' : updating ? 'Updating…' : isMissing(program) ? 'Pick a program first' : 'Choose';
  const note = st.off ? '' : busy ? 'Settings are locked while a wash is running' : updating ? 'Waiting for the washer to load the program…' : '';
  const programs = optionsOf(hass, w.program).sort((a, b) => programName(a).localeCompare(programName(b)));
  const dis = (id?: string) => (stateOf(hass, id) === 'unavailable' ? 'dis' : '');

  /** A list for a select entity. `fixed`: show this text instead of choices. */
  const select = (
    id: string | undefined, list: string[], label: (value: string) => string, placeholder: string,
    o: { fixed?: string | null; disabled?: boolean },
  ) => {
    const value = x.shown(id);
    const known = list.indexOf(value) > -1;
    const first = o.fixed
      ? `<option value="" selected disabled>${esc(o.fixed)}</option>`
      : known
        ? ''
        : `<option value="" selected disabled>${esc(placeholder)}</option>`;
    const options = o.fixed ? '' : list.map((v) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(label(v))}</option>`).join('');
    return `<div class="selw"><select data-sel="${esc(id)}" ${o.disabled || !list.length ? 'disabled' : ''}>${first}${options}</select><ha-icon icon="mdi:chevron-down"></ha-icon></div>`;
  };

  return `<div class="ttl"><span><ha-icon icon="mdi:washing-machine"></ha-icon>Laundry</span><span>${esc(isMissing(stateOf(hass, w.count)) ? '' : stateOf(hass, w.count) + ' cycles')}</span></div> <div class="wtop">${machine(st, color, secs)}<div class="vt" data-a="info" data-e="${esc(w.op)}"><div class="big" style="color:${color}">${esc(st.status)}</div><div class="sub" style="white-space:normal">${esc(line)}</div> ${st.run || st.pause ? `<div class="bar wbar"><i style="width:${st.progress}%;background:${color}"></i></div>` : ''}</div></div> ${x.waiting && !st.run ? '<div class="ban warn"><ha-icon icon="mdi:basket-unfill"></ha-icon><div><b>Laundry waiting</b>Clean clothes are still in the drum</div><button class="pill paper sm" data-a="emptied">Mark emptied</button></div>' : ''} ${errors.length ? `<div class="ban bad"><ha-icon icon="mdi:alert-circle"></ha-icon><div><b>Washer needs attention</b>${esc(errors.join(', '))}</div></div>` : ''}
    <span class="lbl">Program</span>${select(w.program, programs, programName, 'Choose program', { disabled: locked })} <div class="grid2"><div><span class="lbl">Temperature</span>${select(w.temp, temps.list, tempName, prompt, { disabled: locked || updating, fixed: fixedTemp })}</div> <div><span class="lbl">Spin</span>${select(w.spin, spins.list, spinName, prompt, { disabled: locked || updating, fixed: spins.fixed })}</div></div> <span class="note">${note ? esc(note) : '&nbsp;'}</span>
    <div class="wctl"><button class="rb ${st.off ? '' : 'on'}" data-a="wpower" title="Power"><ha-icon icon="mdi:power"></ha-icon></button>
      <button class="rb ${dis(w.start)}" data-a="wbtn" data-e="${esc(w.start)}" title="Start"><ha-icon icon="mdi:play"></ha-icon></button>
      <button class="rb ${dis(w.pause)}" data-a="wbtn" data-e="${esc(w.pause)}" title="Pause"><ha-icon icon="mdi:pause"></ha-icon></button>
      <button class="rb ${dis(w.abort)} ${x.abortArmed ? 'arm' : ''}" data-a="wabort" title="${x.abortArmed ? 'Tap again to abort' : 'Abort'}"><ha-icon icon="${x.abortArmed ? 'mdi:alert' : 'mdi:stop'}"></ha-icon></button></div>`;
}

const RING = 2 * Math.PI * 32; // length of the progress ring

export const drumContents = CLOTHES.map((fill, i) => {
  const a = (i / 5) * Math.PI * 2;
  const x = 50 + 13 * Math.cos(a);
  const y = 72 + 13 * Math.sin(a);
  return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="8" ry="5" transform="rotate(${((180 * a) / Math.PI + 40).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${fill}" opacity=".9"/>`;
}).join('');

/** The small washing machine: power light, display (time left or state), progress ring, drum. */
function machine(st: ReturnType<typeof readWasher>, color: string, secs: number | null) {
  const clothes = drumContents;
  const display = st.run && secs != null ? displayTime(secs) : st.status === 'Offline' ? '–' : st.status.slice(0, 6).toUpperCase();
  return `<svg class="wm" viewBox="0 0 100 120"><rect x="6" y="4" width="88" height="112" rx="13" fill="rgba(255,255,255,.1)" stroke="rgba(255,255,255,.4)" stroke-width="2"/><line x1="6" y1="28" x2="94" y2="28" stroke="rgba(255,255,255,.3)" stroke-width="1.5"/> <circle cx="20" cy="16" r="4" fill="${st.off ? 'rgba(255,255,255,.3)' : color}"/><rect x="36" y="10" width="44" height="12" rx="3" fill="rgba(0,0,0,.4)"/> <text x="58" y="19.5" text-anchor="middle" font-size="8" font-family="ui-monospace,Menlo,monospace" font-weight="700" fill="${color}">${esc(display)}</text> <circle cx="50" cy="72" r="32" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="4"/> ${st.progress > 0 && (st.run || st.pause) ? `<circle cx="50" cy="72" r="32" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${((st.progress / 100) * RING).toFixed(1)} ${RING.toFixed(1)}" transform="rotate(-90 50 72)"/>` : ''} <circle cx="50" cy="72" r="26" fill="rgba(8,16,40,.65)"/><g class="drum ${st.run ? 'on' : ''}">${clothes}</g> ${st.finished ? '<path d="M39 72 l8 8 l15 -16" fill="none" stroke="#86efac" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>' : ''} <ellipse cx="40" cy="58" rx="10" ry="5" transform="rotate(-35 40 58)" fill="#fff" opacity=".14"/></svg>`;
}
