// The robot vacuum (Xiaomi Robot Vacuum 5 Pro, xiaomi_miot): its entities, whether it is
// cleaning, and the little robot drawing used by the cards.

import { isMissing, stateOf } from './ha.js';
import { humanize } from './text.js';
import { ALERT_RED, BLUE, GREEN, VIOLET } from './colors.js';

/** Entity ID prefix of the vacuum's entities. */
export const VACUUM_PREFIX = 'xiaomi_ov21gl_39cb_';

/** Its main entities. */
export const VACUUM = {
  vacuum: `vacuum.${VACUUM_PREFIX}robot_cleaner`,
  status: `sensor.${VACUUM_PREFIX}status`,
  battery: `sensor.${VACUUM_PREFIX}battery_level`,
  area: `sensor.${VACUUM_PREFIX}cleaning_area`, // in 1/100 m²
  time: `sensor.${VACUUM_PREFIX}cleaning_time`,
};

/** Set by the 'Vacuum mop phase tracker' automation when the mop phase of a "vacuum, then mop" clean starts. */
export const MOP_PHASE = 'input_boolean.vacuum_mop_phase';

/**
 * Words for the status sensor values that need explaining: the dock trips of a multitask clean,
 * and vacuuming versus mopping. The robot always says "sweeping", so the job comes from the vacuum's
 * vacuum.sweep_mop_type attribute (1 vacuum, 2 mop, 3 both, 4 vacuum then mop) and, for type 4,
 * whether MOP_PHASE is on. Null for any other status.
 */
export function jobName(status, sweepMopType, mopPhaseOn) {
  const q = String(status).toLowerCase();
  if (/stationworking/.test(q)) return 'Dock busy';
  if (/multitaskrecharge|breakcharging/.test(q)) return 'Recharging mid-clean';
  if (q === 'gochargebreak') return 'Going to recharge';
  if (q === 'go charging') return 'Going home';
  if (q === 'washbreak') return 'Mop wash paused';
  if (q === 'sweeping') {
    if (sweepMopType === 2 || (sweepMopType === 4 && mopPhaseOn)) return 'Mopping';
    if (sweepMopType === 3) return 'Vacuuming + mopping';
    if (sweepMopType === 4) return 'Vacuuming, then mopping';
    return 'Vacuuming';
  }
  return null;
}

// Include short dock visits during a multi-stage clean. A standalone wash or dry isn't a clean.
export const vacuumBusy = (vac, status) =>
  vac === 'cleaning' || /multitask/i.test(status) || (/sweep|mop|clean/i.test(status) && !/wash|dry|return/i.test(status));

export const isCleaning = (hass, vacuumId, statusId) => vacuumBusy(stateOf(hass, vacuumId), stateOf(hass, statusId));

const commands = {
  go: ['start', 'Starting…'],
  resume: ['start', 'Resuming…'],
  pause: ['pause', 'Pausing…'],
  home: ['return_to_base', 'Heading home…'],
};

/** A short pending status while the robot responds. Room and area starts keep their HA targets. */
export class VacuumControl {
  constructor(card) {
    this.card = card;
    this.busy = '';
  }

  toggle(area) {
    const { config: c, hass } = this.card;
    const home = isCleaning(hass, c.vacuum, c.vacuum_status ?? c.status);
    return this.run(home ? 'home' : 'go', { area });
  }

  async run(action, { area, room, button } = {}) {
    const card = this.card;
    const entity_id = card.config.vacuum;
    const [service, label] = commands[action];
    let request;
    if (button) request = card.call('button', 'press', { entity_id: button });
    else if (room != null) request = card.call('xiaomi_miot', 'call_action', { entity_id, siid: 2, aiid: 16, params: [String(room)] });
    else if (area && service === 'start') request = card.call('vacuum', service, {}, { area_id: area });
    else request = card.call('vacuum', service, { entity_id });
    this.busy = label;
    clearTimeout(this.timer);
    const timer = this.timer = setTimeout(() => {
      this.busy = '';
      if (card.isConnected) card.redraw();
    }, 6000);
    card.redraw();
    const accepted = await request;
    if (!accepted && timer === this.timer) {
      clearTimeout(timer);
      this.busy = '';
      if (card.isConnected) card.redraw();
    }
    return accepted;
  }
}

/** The robot's state for a small status line: cleaning, heading home, its colour, and its status as words. */
export function readVacuum(hass, vacuumId, statusId) {
  const vac = stateOf(hass, vacuumId);
  const status = stateOf(hass, statusId);
  const cleaning = isCleaning(hass, vacuumId, statusId);
  const returning = vac === 'returning' || /back|return/i.test(String(status));
  return {
    vac,
    cleaning,
    returning,
    color: cleaning ? BLUE : returning ? VIOLET : vac === 'error' ? ALERT_RED : GREEN,
    text: humanize(isMissing(status) ? vac : status),
  };
}

// The brush: three spokes.
const BRUSH = [0, 1, 2]
  .map((i) => `<line x1="32" y1="32" x2="${(32 + 13 * Math.cos(i * 2.094)).toFixed(1)}" y2="${(32 + 13 * Math.sin(i * 2.094)).toFixed(1)}" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round"/>`)
  .join('');

/**
 * The robot seen from above (a 64×64 SVG viewBox), with its light in `color`.
 * Inside an SVG with class "bot on" it roams and its brush spins (robotMotionCss).
 */
export const robotBody = (color) =>
  `<g class="b"><circle cx="32" cy="32" r="22" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/><circle cx="32" cy="32" r="15" fill="#1e293b"/><g class="br">${BRUSH}</g><circle cx="32" cy="32" r="4" fill="${color}"/><rect x="27" y="12" width="10" height="4" rx="2" fill="#64748b"/></g>`;

/** The roaming movement (a small loop). */
export const roamKeyframes = '@keyframes roam{0%,100%{transform:translate(0,0)}25%{transform:translate(4px,-2px)}50%{transform:translate(0,-4px)}75%{transform:translate(-4px,-2px)}}';

/** Movement of the robot drawing while cleaning (needs roamKeyframes and @keyframes spin). */
export const robotMotionCss = `
  .bot .b{transform-box:view-box;transform-origin:32px 32px}
  .bot.on .b{animation:roam 4s ease-in-out infinite}
  .bot.on .br{animation:spin .6s linear infinite;transform-box:view-box;transform-origin:32px 32px}
`;
