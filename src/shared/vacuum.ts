// The robot vacuum (Xiaomi Robot Vacuum 5 Pro, xiaomi_miot): its entities, whether it is
// cleaning, and the little robot drawing used by the cards.

import { attrOf, isMissing, numberOf, stateOf } from './ha.ts';
import type { HassStates, ServiceData, ServiceTarget } from './ha.ts';
import { humanize } from './text.ts';
import { ALERT_RED, BLUE, GREEN, VIOLET } from './colors.ts';

import { profile } from './profile.ts';

export const VACUUM = profile.devices.vacuum ?? {};
export const MOP_PHASE = VACUUM.mopPhase;

/**
 * Words for the status sensor values that need explaining: the dock trips of a multitask clean, mapping,
 * and vacuuming versus mopping. The robot always says "sweeping", so the job comes from the vacuum's
 * vacuum.sweep_mop_type attribute (1 vacuum, 2 mop, 3 both, 4 vacuum then mop) and, for type 4,
 * whether MOP_PHASE is on. Null for any other status.
 */
export function jobName(status: unknown, sweepMopType: number, mopPhaseOn: boolean) {
  const q = String(status).toLowerCase();
  if (/stationworking/.test(q)) return 'Dock busy';
  if (/multitaskrecharge|breakcharging/.test(q)) return 'Recharging mid-clean';
  if (q === 'gochargebreak') return 'Going to recharge';
  if (q === 'go charging' || q === 'gochargebuildingmap') return 'Going home';
  if (q === 'washbreak') return 'Mop wash paused';
  if (q === 'buildingmap') return 'Making a map';
  if (q === 'sweeping') {
    if (sweepMopType === 2 || (sweepMopType === 4 && mopPhaseOn)) return 'Mopping';
    if (sweepMopType === 3) return 'Vacuuming + mopping';
    if (sweepMopType === 4) return 'Vacuuming, then mopping';
    return 'Vacuuming';
  }
  return null;
}

/** The status sensor's value in words, for every screen: jobName where it needs explaining, else the value itself. */
export const statusWords = (hass: HassStates | undefined, vacuumId: string | undefined, status: unknown) =>
  jobName(status, Number(attrOf(hass, vacuumId, 'vacuum.sweep_mop_type')), stateOf(hass, MOP_PHASE) === 'on') || humanize(status);

// Include short dock visits during a multi-stage clean. A standalone wash or dry isn't a clean.
export const vacuumBusy = (vac: string, status: string) =>
  vac === 'cleaning' || /multitask/i.test(status) || (/sweep|mop|clean/i.test(status) && !/wash|dry|return/i.test(status));

export const isCleaning = (hass: HassStates | undefined, vacuumId?: string, statusId?: string) =>
  vacuumBusy(stateOf(hass, vacuumId), stateOf(hass, statusId));

/**
 * Whether the robot is driving to the dock. The status knows first: the vacuum itself can say "docked" before the
 * robot gets there, and "returning" for a minute after it did.
 */
export const isReturning = (vac: string, status: string) =>
  /go ?charg|recharg|back|return/i.test(status) || (vac === 'returning' && !/charg/i.test(status));

const commands = {
  go: ['start', 'Starting…'],
  resume: ['start', 'Resuming…'],
  pause: ['pause', 'Pausing…'],
  home: ['return_to_base', 'Heading home…'],
} as const;

export type VacuumAction = keyof typeof commands;

interface VacuumHost {
  config: { vacuum?: string | undefined; vacuum_status?: string | undefined; status?: string | undefined };
  hass: HassStates | undefined;
  isConnected: boolean;
  redraw(): void;
  call(domain: string, service: string, data: ServiceData, target?: ServiceTarget): PromiseLike<boolean>;
}

interface VacuumOptions {
  area?: string | undefined;
  room?: string | number;
  button?: string | undefined;
}

/** A short pending status while the robot responds. Room and area starts keep their HA targets. */
export class VacuumControl {
  card: VacuumHost;
  busy: string;
  timer: ReturnType<typeof setTimeout> | undefined;

  constructor(card: VacuumHost) {
    this.card = card;
    this.busy = '';
  }

  toggle(area?: string | undefined) {
    const { config: c, hass } = this.card;
    const home = isCleaning(hass, c.vacuum, c.vacuum_status ?? c.status);
    return this.run(home ? 'home' : 'go', { area });
  }

  async run(action: VacuumAction, { area, room, button }: VacuumOptions = {}) {
    const card = this.card;
    const entity_id = card.config.vacuum;
    const [service, label] = commands[action];
    let request;
    if (button) request = card.call('button', 'press', { entity_id: button });
    else if (room != null) {
      const command = VACUUM.roomCommand;
      if (!command) return false;
      const [domain, service] = command.service.split('.');
      if (!domain || !service) return false;
      const data: unknown = JSON.parse(JSON.stringify(command.data || {}), (_, value: unknown) => value === '{room}' ? String(room) : value);
      if (typeof data !== 'object' || data === null || Array.isArray(data)) return false;
      request = card.call(domain, service, { entity_id, ...data });
    }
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

/** The cleaning time sensor in minutes, whatever unit it reports. */
const minutesOf = (hass: HassStates | undefined, id?: string) => {
  const t = numberOf(hass, id);
  if (t == null) return null;
  const unit = String(attrOf(hass, id, 'unit_of_measurement') || 's').toLowerCase();
  return unit.startsWith('min') ? t : unit.startsWith('h') ? t * 60 : t / 60;
};

/** This clean's (or the last one's) area and time as words, without the ones not reported. `factor` makes the area m². */
export function cleanedWords(hass: HassStates | undefined, areaId?: string, timeId?: string, factor = VACUUM.area_factor ?? 1) {
  const area = numberOf(hass, areaId);
  const minutes = minutesOf(hass, timeId);
  const out: string[] = [];
  if (area != null && area > 0) out.push((area * factor).toFixed(1) + ' m²');
  if (minutes != null && minutes > 0) out.push(Math.max(1, Math.round(minutes)) + ' min');
  return out;
}

/** The robot's state for a small status line: cleaning, heading home, its colour, and its status as words. */
export function readVacuum(hass: HassStates | undefined, vacuumId?: string, statusId?: string) {
  const vac = stateOf(hass, vacuumId);
  const status = stateOf(hass, statusId);
  const cleaning = isCleaning(hass, vacuumId, statusId);
  const returning = isReturning(vac, status);
  return {
    vac,
    cleaning,
    returning,
    color: cleaning ? BLUE : returning ? VIOLET : vac === 'error' ? ALERT_RED : GREEN,
    text: isMissing(status) ? humanize(vac) : statusWords(hass, vacuumId, status),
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
export const robotBody = (color: string) =>
  `<g class="b"><circle cx="32" cy="32" r="22" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/><circle cx="32" cy="32" r="15" fill="#1e293b"/><g class="br">${BRUSH}</g><circle cx="32" cy="32" r="4" fill="${color}"/><rect x="27" y="12" width="10" height="4" rx="2" fill="#64748b"/></g>`;

/** The roaming movement (a small loop). */
export const roamKeyframes = '@keyframes roam{0%,100%{transform:translate(0,0)}25%{transform:translate(4px,-2px)}50%{transform:translate(0,-4px)}75%{transform:translate(-4px,-2px)}}';

/** Movement of the robot drawing while cleaning (needs roamKeyframes and @keyframes spin). */
export const robotMotionCss = `
  .bot .b{transform-box:view-box;transform-origin:32px 32px}
  .bot.on .b{animation:roam 4s ease-in-out infinite}
  .bot.on .br{animation:spin .6s linear infinite;transform-box:view-box;transform-origin:32px 32px}
`;
