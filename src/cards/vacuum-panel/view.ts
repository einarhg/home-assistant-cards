// HTML for each part of the page. Pure functions: data in, HTML string out.
// Buttons carry data-a="<action>" (handled in index.ts) and data-e="<entity>" where needed.

import { esc, humanize } from '../../shared/text.ts';
import { skyGradient } from '../../shared/sky.ts';
import { levelColor } from '../../shared/colors.ts';
import { robotBody } from '../../shared/vacuum.ts';

import type { VacuumConfig, VacuumItem } from './config.ts';
import type { readPart, readRobot } from './model.ts';
import type { skyPhase } from '../../shared/sky.ts';

type Robot = ReturnType<typeof readRobot>;
const icon = (name?: string) => `<ha-icon icon="${esc(name)}"></ha-icon>`;

/** Shown when there is no map picture or it fails to load. */
export const NO_MAP = `<div class="none">${icon('mdi:map-search-outline')}Map not available</div>`;

/** Status chips in the header. */
export function chips(robot: Robot, dndOn: boolean) {
  const out = [];
  out.push(`<div class="chip ${robot.cleaning ? 'live' : robot.error ? 'bad' : robot.docked ? 'good' : ''}">${icon('mdi:robot-vacuum')}${esc(humanize(robot.vac))}</div>`);
  if (robot.battery != null) out.push(`<div class="chip ${robot.battery <= 20 ? 'warn' : ''}">${icon(robot.charging ? 'mdi:battery-charging' : 'mdi:battery')}${Math.round(robot.battery)}%</div>`);
  if (robot.mopKnown) out.push(`<div class="chip">${icon('mdi:spray-bottle')}${robot.mopOn ? 'Mop attached' : 'No mop'}</div>`);
  if (dndOn) out.push(`<div class="chip">${icon('mdi:sleep')}Do not disturb</div>`);
  return out.join('');
}

// The robot drawing: a round robot seen from above; the brush spins and it roams while cleaning.
function robotSvg(robot: Robot) {
  return `<svg class="bot ${robot.cleaning ? 'on' : ''}" viewBox="0 0 64 64" data-a="info" aria-label="Robot">
      <circle class="gl" cx="32" cy="34" r="30" fill="${robot.color}" opacity="${robot.cleaning ? '.3' : '.14'}"/>
      ${robotBody(robot.color)}
    </svg>`;
}

/** Battery ring with the percentage inside, and a bolt while charging. */
function batteryRing(pct: number | null, charging: boolean) {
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

/** Robot, status text and battery. `status` may be a short "busy" text after a button press. */
function hero(robot: Robot, status: string) {
  return `<div class="card hero">${robotSvg(robot)}
      <div class="hs"><div class="st" style="color:${robot.color}">${esc(status)}</div><div class="sub">${esc(robot.summary)}</div></div>
      ${batteryRing(robot.battery, robot.charging)}</div>`;
}

/** Big buttons: start, or pause/resume and go home. */
function mainButtons(robot: Robot) {
  if (robot.cleaning) return `<button class="pb warn" data-a="pause">${icon('mdi:pause')}Pause</button><button class="pb" data-a="home">${icon('mdi:home-import-outline')}Stop &amp; go home</button>`;
  if (robot.paused) return `<button class="pb go" data-a="resume">${icon('mdi:play')}Resume</button><button class="pb" data-a="home">${icon('mdi:home-import-outline')}Go home</button>`;
  return `<button class="pb go" data-a="go">${icon('mdi:play')}Clean everything</button>`;
}

/** Start buttons for one kind of clean. Hidden while a clean is running or paused. */
function kindButtons(kinds: VacuumItem[], robot: Robot) {
  if (robot.cleaning || robot.paused) return '';
  return `<div class="grid3">${kinds.map((k) => `<button class="abtn" data-a="kind" data-e="${esc(k.entity)}">${icon(k.icon)}${esc(k.name)}</button>`).join('')}</div>`;
}

/** "Find robot", plus "More" (on the dock or heading there) or "Send home" (anywhere else). */
function moreButtons(robot: Robot) {
  const second =
    robot.docked || robot.returning
      ? `<button class="abtn row" data-a="info">${icon('mdi:dots-horizontal')}More</button>`
      : `<button class="abtn row" data-a="home">${icon('mdi:home-import-outline')}Send home</button>`;
  return `<div class="grid2"><button class="abtn row" data-a="locate">${icon('mdi:map-marker-question')}Find robot</button>${second}</div>`;
}

/** One setting as a segmented choice. `options` from the select entity; `current` is the value to show. */
export function settingRow(setting: VacuumItem, options: string[], current: string) {
  const labels = setting.labels || {};
  const buttons = options
    .map((o) => `<button class="${o === current ? 'on' : ''}" data-a="opt" data-e="${esc(setting.entity)}" data-v="${esc(o)}" title="${esc(o)}">${esc(labels[o] || o)}</button>`)
    .join('');
  return `<div class="set"><div class="setn">${icon(setting.icon)}${esc(setting.name)}</div><div class="seg ${options.length ? '' : 'dis'}">${buttons}</div></div>`;
}

/** On/off switches. `isOn(entity)` says which are on. */
export function toggleButtons(toggles: VacuumItem[], isOn: (id: string) => boolean) {
  return `<div class="grid2 tg">${toggles.map((t) => `<button class="abtn row ${isOn(t.entity) ? 'on' : ''}" data-a="tog" data-e="${esc(t.entity)}">${icon(t.icon)}${esc(t.name)}</button>`).join('')}</div>`;
}

/** Dock job buttons and a line about the mop pads and charging. */
function dockSection(dock: VacuumItem[], robot: Robot) {
  const buttons = dock.map((d) => `<button class="abtn" data-a="press" data-e="${esc(d.entity)}" data-n="${esc(d.name)}">${icon(d.icon)}${esc(d.name)}</button>`).join('');
  const where = robot.charging ? 'Charging' : robot.docked ? 'Docked' : 'Away from dock';
  return `<div class="grid3">${buttons}</div>
    <div class="note">${esc(robot.mopOn ? 'Mop pads attached' : 'Mop pads not attached')} · ${esc(where)}</div>`;
}

/** One maintenance part (from readPart). `armed`: the first tap on Reset happened, show "Tap again". */
export function partRow(part: ReturnType<typeof readPart>, armed: boolean) {
  const left = part.leftText ? `<small>${esc(part.leftText)}</small>` : '';
  const reset = part.reset ? `data-a="reset" data-e="${esc(part.reset)}" data-n="${esc(part.name)}"` : 'tabindex="-1"';
  return `<div class="part">${icon(part.icon)}<div class="pi"><div class="pn"><span>${esc(part.name)}${left}</span><span>${part.pct == null ? '–' : Math.round(part.pct) + '%'}</span></div>
      <div class="bar"><i style="width:${part.pct == null ? 0 : part.pct}%;background:${part.color}"></i></div></div>
      <button class="pill sm rs ${part.reset ? '' : 'no'} ${armed ? 'arm' : ''}" ${reset}>${armed ? 'Tap again' : 'Reset'}</button></div>`;
}

/**
 * The whole page.
 * p: { config, robot, status, phase, mapUrl, chips, settings, toggles, parts } where the last four are HTML.
 */
export function page(p: {
  config: VacuumConfig;
  robot: Robot;
  status: string;
  phase: ReturnType<typeof skyPhase>;
  mapUrl: string;
  chips: string;
  settings: string;
  toggles: string;
  parts: string;
}) {
  const { config: c, robot } = p;
  return `<div class="bg" style="background:${skyGradient(p.phase)}"></div><div class="shade"></div>
    <div class="wrap">
      <div class="head"><div><div class="h1 name">${esc(c.name)}</div><div class="h2">${esc(robot.deviceName)}</div></div><div class="chips">${p.chips}</div></div>
      <div class="main">
        <div class="card"><div class="ttl"><span>${icon('mdi:floor-plan')}Apartment map</span><span>tap to enlarge</span></div>
          <div class="map" data-a="zoom">${p.mapUrl ? `<img src="${esc(p.mapUrl)}" alt="Vacuum map">` : NO_MAP}</div></div>
        <div class="side">
          ${hero(robot, p.status)}
          <div class="prim">${mainButtons(robot)}</div>
          ${kindButtons(c.kinds, robot)}
          ${moreButtons(robot)}
        </div>
      </div>
      <div class="lower">
        <div class="card"><div class="ttl"><span>${icon('mdi:tune-variant')}How to clean</span></div>${p.settings}${p.toggles}</div>
        <div class="card"><div class="ttl"><span>${icon('mdi:home-roof')}Dock</span></div>${dockSection(c.dock, robot)}</div>
        <div class="card"><div class="ttl"><span>${icon('mdi:wrench')}Maintenance</span><span>Reset after replacing</span></div>${p.parts}</div>
      </div>
    </div>`;
}
