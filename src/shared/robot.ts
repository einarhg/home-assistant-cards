// The robot vacuum in full: its settings, dock jobs and parts (config), what it is doing now, and its drawing
// with the battery ring. Used by the vacuum panel and by Chores on the Home Map.

import { attrOf, isMissing, numberOf, stateOf } from './ha.ts';
import type { HassStates } from './ha.ts';
import { humanize } from './text.ts';
import { ALERT_RED, AMBER, BLUE, GREEN, VIOLET, levelColor } from './colors.ts';
import { profile } from './profile.ts';
import { MOP_PHASE, VACUUM, isCleaning, jobName, robotBody } from './vacuum.ts';

export interface VacuumItem {
  entity: string;
  name: string;
  icon?: string;
  labels?: Record<string, string>;
  left?: string;
  reset?: string;
}
type VacuumDefaults = NonNullable<typeof profile.devices.vacuum>;
export type VacuumConfig = VacuumDefaults & {
  name: string;
  sun: string;
  area_factor: number;
  settings: VacuumItem[];
  toggles: VacuumItem[];
  kinds: VacuumItem[];
  dock: VacuumItem[];
  parts: VacuumItem[];
  /** Only this card of the vacuum page, for a popup. */
  only?: 'settings' | 'dock' | 'parts';
};

export const ROBOT: VacuumConfig = {
  name: 'Robot vacuum', sun: profile.devices.sun, area_factor: 1,
  settings: [], toggles: [], kinds: [], dock: [], parts: [],
  ...VACUUM,
};

/** The setting for how to clean: vacuum, mop or both. */
export const cleanMode = (c: VacuumConfig) => c.settings.find(({ entity }) => /sweep_mop_type/.test(entity));

type States = HassStates | undefined;
export const isPaused = (hass: States, c: VacuumConfig) => stateOf(hass, c.vacuum) === 'paused' || /pause/i.test(String(stateOf(hass, c.status)));

/**
 * Friendly text for the robot's status sensor (jobName), with the dock's progress while it is busy.
 */
export function describeStatus(hass: States, c: VacuumConfig, raw: unknown) {
  if (/stationworking/.test(String(raw).toLowerCase())) {
    let progress = null;
    try {
      const bs = attrOf(hass, c.vacuum, 'base_station_working_status-2-18');
      const value: unknown = typeof bs === 'string' ? JSON.parse(bs) : bs;
      if (typeof value === 'object' && value !== null && 'progress' in value) progress = value.progress;
    } catch (e) {
      /* not JSON: no progress */
    }
    return `Dock busy${progress != null ? ` · ${progress}%` : ''}`;
  }
  return jobName(raw, Number(attrOf(hass, c.vacuum, 'vacuum.sweep_mop_type')), stateOf(hass, MOP_PHASE) === 'on') || humanize(raw);
}

/** The cleaning time sensor in minutes, whatever unit it reports. */
const minutesOf = (hass: States, id?: string) => {
  const t = numberOf(hass, id);
  if (t == null) return null;
  const unit = String(attrOf(hass, id, 'unit_of_measurement') || 's').toLowerCase();
  return unit.startsWith('min') ? t : unit.startsWith('h') ? t * 60 : t / 60;
};

/** Everything the card shows about the robot itself. */
export function readRobot(hass: States, c: VacuumConfig) {
  const vac = stateOf(hass, c.vacuum);
  const status = stateOf(hass, c.status);
  const cleaning = isCleaning(hass, c.vacuum, c.status);
  const paused = isPaused(hass, c);
  const docked = vac === 'docked' || /charg/i.test(String(status));
  const returning = vac === 'returning' || /back|return|recharg/i.test(String(status));
  const error = vac === 'error';
  const battery = numberOf(hass, c.battery);
  const charging = /^charging$/i.test(stateOf(hass, c.charging)) || (docked && battery != null && battery < 100);

  // Line under the status: this clean's (or the last clean's) area, time and progress.
  const area = numberOf(hass, c.area);
  const minutes = minutesOf(hass, c.time);
  const progress = parseFloat(String(attrOf(hass, c.vacuum, 'vacuum.cleaning_progress')));
  const bits = [];
  if (area != null && area > 0) bits.push((area * (c.area_factor || 1)).toFixed(1) + ' m²');
  if (minutes != null && minutes > 0) bits.push(Math.max(1, Math.round(minutes)) + ' min');
  if (cleaning && Number.isFinite(progress) && progress > 0) bits.push(Math.round(progress) + '% done');
  const summary = bits.length ? (cleaning || paused ? '' : 'Last clean · ') + bits.join(' · ') : docked ? 'On the dock' : humanize(vac);

  return {
    vac,
    cleaning,
    paused,
    docked,
    returning,
    error,
    color: cleaning ? BLUE : paused ? AMBER : returning ? VIOLET : error ? ALERT_RED : GREEN,
    statusText: isMissing(status) ? humanize(vac) : describeStatus(hass, c, status),
    summary,
    battery,
    charging,
    mopKnown: !isMissing(stateOf(hass, c.mop)),
    mopOn: stateOf(hass, c.mop) === 'on',
    deviceName: String(attrOf(hass, c.vacuum, 'friendly_name') || '').replace(/ Robot Cleaner$/, ''),
  };
}

/** One maintenance part: life in % (0–100 or null), its colour, and time left as text. */
export function readPart(hass: States, part: VacuumItem) {
  const v = numberOf(hass, part.entity);
  const pct = v == null ? null : Math.max(0, Math.min(100, v));
  const left = part.left ? numberOf(hass, part.left) : null;
  const unit = part.left ? String(attrOf(hass, part.left, 'unit_of_measurement') || 'h') : '';
  return {
    ...part,
    pct,
    color: pct == null ? 'rgba(255,255,255,.3)' : levelColor(pct),
    leftText: left != null ? `${Math.round(left)} ${/^h/i.test(unit) ? 'h' : unit} left` : '',
  };
}

export type Robot = ReturnType<typeof readRobot>;

// The robot drawing: a round robot seen from above; the brush spins and it roams while cleaning.
export function robotSvg(robot: Robot) {
  return `<svg class="bot ${robot.cleaning ? 'on' : ''}" viewBox="0 0 64 64" data-a="info" aria-label="Robot">
      <circle class="gl" cx="32" cy="34" r="30" fill="${robot.color}" opacity="${robot.cleaning ? '.3' : '.14'}"/>
      ${robotBody(robot.color)}
    </svg>`;
}

/** Battery ring with the percentage inside, and a bolt while charging. */
export function batteryRing(pct: number | null, charging: boolean) {
  const r = 26;
  const circ = 2 * Math.PI * r;
  const p = pct == null ? 0 : Math.max(0, Math.min(100, pct));
  return `<svg class="bat" viewBox="0 0 64 64" aria-label="Battery">
      <circle cx="32" cy="32" r="${r}" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="6"/>
      <circle cx="32" cy="32" r="${r}" fill="none" stroke="${levelColor(p)}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${((p / 100) * circ).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 32 32)"/>
      <text x="32" y="${charging ? 33 : 37}" text-anchor="middle" font-size="15" font-weight="600" fill="#fff">${pct == null ? '–' : Math.round(p)}</text>
      ${charging ? '<path d="M33 38 l-4 7 h4 l-2 6 l6 -9 h-4 l2 -4z" fill="#fde047"/>' : '<text x="32" y="47" text-anchor="middle" font-size="7" fill="#fff" opacity=".7">%</text>'}
    </svg>`;
}
