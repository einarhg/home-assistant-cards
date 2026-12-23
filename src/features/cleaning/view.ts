// HTML for each part of the page. Pure functions: data in, HTML string out.
// Buttons carry data-a="<action>" (handled in panel.ts) and data-e="<id>" where needed.

import { esc } from '../../core/text.ts';
import { batteryRing, robotSvg } from '../../devices/vacuum/drawing.ts';
import { vacuumColour, vacuumSummary } from '../../devices/vacuum/index.ts';
import type { Vacuum, VacuumState } from '../../devices/vacuum/index.ts';
import type { Button, Choice, Part, Switch } from '../../devices/vacuum/types.ts';
import type { Units } from '../../core/units.ts';
import { levelColor } from '../../ui/colors.ts';
import { skyGradient } from '../../ui/sky.ts';
import type { skyPhase } from '../../ui/sky.ts';

const icon = (name?: string) => `<ha-icon icon="${esc(name)}"></ha-icon>`;

/** Shown when there is no map picture or it fails to load. */
export const NO_MAP = `<div class="none">${icon('mdi:map-search-outline')}Map not available</div>`;

/** Status chips in the header. `quiet`: do not disturb is on. */
export function chips(robot: VacuumState, quiet: boolean) {
  const out = [];
  const place = robot.error ? 'Error' : robot.offline ? 'Offline' : robot.cleaning ? 'Cleaning' : robot.paused ? 'Paused' : robot.returning ? 'Returning' : robot.docked ? 'Docked' : 'Idle';
  out.push(`<div class="chip ${robot.cleaning ? 'live' : robot.error ? 'bad' : robot.docked ? 'good' : ''}">${icon('mdi:robot-vacuum')}${place}</div>`);
  if (robot.battery != null) out.push(`<div class="chip ${robot.battery <= 20 ? 'warn' : ''}">${icon(robot.charging ? 'mdi:battery-charging' : 'mdi:battery')}${Math.round(robot.battery)}%</div>`);
  if (robot.mop != null) out.push(`<div class="chip">${icon('mdi:spray-bottle')}${robot.mop ? 'Mop attached' : 'No mop'}</div>`);
  if (quiet) out.push(`<div class="chip">${icon('mdi:sleep')}Do not disturb</div>`);
  return out.join('');
}

/** Robot, status text and battery. `status` may be a short "busy" text after a button press. */
function hero(robot: VacuumState, status: string, units: Pick<Units, 'area'>) {
  const colour = vacuumColour(robot);
  return `<div class="card hero">${robotSvg(robot.cleaning, colour)}
      <div class="hs"><div class="st" style="color:${colour}">${esc(status)}</div><div class="sub">${esc(vacuumSummary(robot, units))}</div></div>
      ${batteryRing(robot.battery, robot.charging)}</div>`;
}

/** Big buttons: start, or pause/resume and go home. */
function mainButtons(robot: VacuumState, can: Abilities) {
  const pause = can.pause ? `<button class="pb warn" data-a="pause">${icon('mdi:pause')}Pause</button>` : '';
  if (robot.cleaning) return `${pause}<button class="pb" data-a="home">${icon('mdi:home-import-outline')}Stop &amp; go home</button>`;
  if (robot.paused) return `<button class="pb go" data-a="resume">${icon('mdi:play')}Resume</button><button class="pb" data-a="home">${icon('mdi:home-import-outline')}Go home</button>`;
  return `<button class="pb go" data-a="go">${icon('mdi:play')}Clean everything</button>`;
}

/** Start buttons for one kind of clean. Hidden while a clean is running or paused. */
function kindButtons(jobs: Button[], robot: VacuumState) {
  if (robot.cleaning || robot.paused || !jobs.length) return '';
  return `<div class="grid3">${jobs.map((k) => `<button class="abtn" data-a="kind" data-e="${esc(k.id)}">${icon(k.icon)}${esc(k.name)}</button>`).join('')}</div>`;
}

const moreButton = `<button class="abtn row" data-a="info">${icon('mdi:dots-horizontal')}More</button>`;
const findButton = (can: Abilities) => can.locate ? `<button class="abtn row" data-a="locate">${icon('mdi:map-marker-question')}Find robot</button>` : '';

/** "Find robot", plus "More" (on the dock or heading there) or "Send home" (anywhere else). */
function moreButtons(robot: VacuumState, can: Abilities) {
  const second = robot.docked || robot.returning || !can.home ? moreButton
    : `<button class="abtn row" data-a="home">${icon('mdi:home-import-outline')}Send home</button>`;
  return `<div class="grid2">${findButton(can)}${second}</div>`;
}

/** One setting as a segmented choice. `current` is the value to show. */
export function settingRow({ id, name, icon: symbol, options }: Choice, current: string) {
  const buttons = options
    .map((o) => `<button class="${o.value === current ? 'on' : ''}" data-a="opt" data-e="${esc(id)}" data-v="${esc(o.value)}" title="${esc(o.value)}">${esc(o.label)}</button>`)
    .join('');
  return `<div class="set"><div class="setn">${icon(symbol)}${esc(name)}</div><div class="seg ${options.length ? '' : 'dis'}">${buttons}</div></div>`;
}

/** On/off switches. */
export const toggleButtons = (switches: Switch[]) => switches.length
  ? `<div class="grid2 tg">${switches.map((t) => `<button class="abtn row ${t.on ? 'on' : ''}" data-a="tog" data-e="${esc(t.id)}">${icon(t.icon)}${esc(t.name)}</button>`).join('')}</div>` : '';

/** Dock job buttons and a line about the mop pads and charging. */
function dockSection(dock: Button[], robot: VacuumState) {
  const buttons = dock.map((d) => `<button class="abtn" data-a="press" data-e="${esc(d.id)}" data-n="${esc(d.name)}">${icon(d.icon)}${esc(d.name)}</button>`).join('');
  const where = robot.charging ? 'Charging' : robot.docked ? 'Docked' : 'Away from dock';
  return `<div class="grid3">${buttons}</div>
    <div class="note">${robot.mop == null ? '' : `${robot.mop ? 'Mop pads attached' : 'Mop pads not attached'} · `}${esc(where)}</div>`;
}

/** One maintenance part. `armed`: the first tap on Reset happened, show "Tap again". */
export function partRow(part: Part, armed: boolean) {
  const left = part.left ? `<small>${esc(part.left)}</small>` : '';
  const reset = part.reset ? `data-a="reset" data-e="${esc(part.id)}" data-n="${esc(part.name)}"` : 'tabindex="-1"';
  return `<div class="part">${icon(part.icon)}<div class="pi"><div class="pn"><span>${esc(part.name)}${left}</span><span>${part.percent == null ? '–' : Math.round(part.percent) + '%'}</span></div>
      <div class="bar"><i style="width:${part.percent ?? 0}%;background:${part.percent == null ? 'rgba(255,255,255,.3)' : levelColor(part.percent)}"></i></div></div>
      <button class="pill sm rs ${part.reset ? '' : 'no'} ${armed ? 'arm' : ''}" ${reset}>${armed ? 'Tap again' : 'Reset'}</button></div>`;
}

export interface Abilities { pause: boolean; home: boolean; locate: boolean }

/** The whole page, or one card of it (`only`) for the popups in Chores. The last three are HTML. */
export function page(p: {
  vacuum: Vacuum;
  /** All the home's robots: with several, one is picked in the header. */
  vacuums: Vacuum[];
  only?: 'settings' | 'dock' | 'parts' | undefined;
  robot: VacuumState;
  model: string;
  can: Abilities;
  jobs: Button[];
  dockJobs: Button[];
  status: string;
  phase: ReturnType<typeof skyPhase>;
  /** The address of the map's picture; '' when there is none now, undefined when the robot has none. */
  units: Pick<Units, 'area'>;
  mapUrl: string | undefined;
  chips: string;
  settings: string;
  switches: string;
  parts: string;
}) {
  const { vacuum, robot, can } = p;
  const how = p.settings + p.switches;
  if (p.only === 'settings') return `<div class="card only"><div class="ttl"><span>${icon('mdi:tune-variant')}Settings</span></div>${how}</div>`;
  if (p.only === 'dock') {
    return `<div class="card only"><div class="ttl"><span>${icon('mdi:home-roof')}Dock</span></div>${dockSection(p.dockJobs, robot)}
      <div class="grid2 tg">${findButton(can)}${moreButton}</div></div>`;
  }
  if (p.only === 'parts') return `<div class="card only"><div class="ttl"><span>${icon('mdi:wrench')}Upkeep</span><span>Reset after replacing</span></div>${p.parts}</div>`;
  const pick = p.vacuums.length > 1 ? `<div class="seg pick" role="group" aria-label="Robot">${p.vacuums.map((v) => `<button class="${v === vacuum ? 'on' : ''}" data-a="robot" data-e="${esc(v.id)}">${esc(v.name)}</button>`).join('')}</div>` : '';
  const card = (symbol: string, title: string, body: string, hint = '') => body && `<div class="card"><div class="ttl"><span>${icon(symbol)}${title}</span>${hint && `<span>${hint}</span>`}</div>${body}</div>`;
  return `<div class="bg" style="background:${skyGradient(p.phase)}"></div><div class="shade"></div>
    <div class="wrap">
      <div class="head"><div><div class="h1 name">${esc(vacuum.name)}</div><div class="h2">${esc(p.model)}</div></div>${pick}<div class="chips">${p.chips}</div></div>
      <div class="main${p.mapUrl == null ? ' nomap' : ''}">
        ${p.mapUrl == null ? '' : `<div class="card"><div class="ttl"><span>${icon('mdi:floor-plan')}Map</span><span>tap to enlarge</span></div>
          <div class="map" data-a="zoom">${p.mapUrl ? `<img src="${esc(p.mapUrl)}" alt="Vacuum map">` : NO_MAP}</div></div>`}
        <div class="side">
          ${hero(robot, p.status, p.units)}
          <div class="prim">${mainButtons(robot, can)}</div>
          ${kindButtons(p.jobs, robot)}
          ${moreButtons(robot, can)}
        </div>
      </div>
      <div class="lower">
        ${card('mdi:tune-variant', 'How to clean', how)}
        ${card('mdi:home-roof', 'Dock', p.dockJobs.length ? dockSection(p.dockJobs, robot) : '')}
        ${card('mdi:wrench', 'Maintenance', p.parts, 'Reset after replacing')}
      </div>
    </div>`;
}
