// Reads what the card shows from HA. Plain data in, plain data out: no HTML here.

import { attrOf, isMissing, numberOf, stateOf } from '../../shared/ha.ts';
import { humanize } from '../../shared/text.ts';
import { ALERT_RED, AMBER, BLUE, GREEN, VIOLET, levelColor } from '../../shared/colors.ts';
import { MOP_PHASE, isCleaning, jobName } from '../../shared/vacuum.ts';

import type { HassStates } from '../../shared/ha.ts';
import type { VacuumConfig, VacuumItem } from './config.ts';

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
