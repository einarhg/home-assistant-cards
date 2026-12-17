// Reads what the card shows from HA. Plain data in, plain data out: no HTML here.

import { attrOf, isMissing, numberOf, stateOf } from '../../shared/ha.js';
import { humanize } from '../../shared/text.js';
import { ALERT_RED, AMBER, BLUE, GREEN, VIOLET, levelColor } from '../../shared/colors.js';
import { MOP_PHASE } from './config.js';

/** Cleaning right now. Dock trips during a clean (mop wash, drying) don't count. */
export const isCleaning = (hass, c) => {
  const vac = stateOf(hass, c.vacuum);
  const status = String(stateOf(hass, c.status));
  return vac === 'cleaning' || (/sweep|mopping|cleaning/i.test(status) && !/wash|dry/i.test(status));
};

export const isPaused = (hass, c) => stateOf(hass, c.vacuum) === 'paused' || /pause/i.test(String(stateOf(hass, c.status)));

/**
 * Friendly text for the robot's status sensor. Names the dock trips of a multitask clean,
 * and tells vacuuming from mopping: the robot always says "sweeping", so the mop phase
 * comes from MOP_PHASE.
 */
export function describeStatus(hass, c, raw) {
  const q = String(raw).toLowerCase();
  if (/stationworking/.test(q)) {
    let progress = null;
    try {
      const bs = attrOf(hass, c.vacuum, 'base_station_working_status-2-18');
      progress = (typeof bs === 'string' ? JSON.parse(bs) : bs || {}).progress;
    } catch (e) {
      /* not JSON: no progress */
    }
    return `Dock busy${progress != null ? ` · ${progress}%` : ''}`;
  }
  if (/multitaskrecharge|breakcharging/.test(q)) return 'Recharging mid-clean';
  if (q === 'gochargebreak') return 'Going to recharge';
  if (q === 'go charging') return 'Going home';
  if (q === 'washbreak') return 'Mop wash paused';
  if (q === 'sweeping') {
    const type = Number(attrOf(hass, c.vacuum, 'vacuum.sweep_mop_type')); // 1 vacuum, 2 mop, 3 both, 4 vacuum then mop
    if (type === 2 || (type === 4 && stateOf(hass, MOP_PHASE) === 'on')) return 'Mopping';
    if (type === 3) return 'Vacuuming + mopping';
    if (type === 4) return 'Vacuuming, then mopping';
    return 'Vacuuming';
  }
  return humanize(raw);
}

/** The cleaning time sensor in minutes, whatever unit it reports. */
const minutesOf = (hass, id) => {
  const t = numberOf(hass, id);
  if (t == null) return null;
  const unit = String(attrOf(hass, id, 'unit_of_measurement') || 's').toLowerCase();
  return unit.startsWith('min') ? t : unit.startsWith('h') ? t * 60 : t / 60;
};

/** Everything the card shows about the robot itself. */
export function readRobot(hass, c) {
  const vac = stateOf(hass, c.vacuum);
  const status = stateOf(hass, c.status);
  const cleaning = isCleaning(hass, c);
  const paused = isPaused(hass, c);
  const docked = vac === 'docked' || /charg/i.test(String(status));
  const returning = vac === 'returning' || /back|return|recharg/i.test(String(status));
  const error = vac === 'error';
  const battery = numberOf(hass, c.battery);
  const charging = /^charging$/i.test(stateOf(hass, c.charging)) || (docked && battery != null && battery < 100);

  // Line under the status: this clean's (or the last clean's) area, time and progress.
  const area = numberOf(hass, c.area);
  const minutes = minutesOf(hass, c.time);
  const progress = parseFloat(attrOf(hass, c.vacuum, 'vacuum.cleaning_progress'));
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
export function readPart(hass, part) {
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
