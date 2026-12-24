// HTML for each part of the page. Pure functions: data in, HTML string out.
// Buttons carry data-a="<action>" (handled in panel.ts) and data-e="<id>" where needed.

import { say } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import { batteryRing, robotSvg } from '../../devices/vacuum/drawing.ts';
import { vacuumColour, vacuumSummary } from '../../devices/vacuum/index.ts';
import type { Vacuum, VacuumState } from '../../devices/vacuum/index.ts';
import type { Button, Choice, Part, Switch } from '../../devices/vacuum/types.ts';
import type { Units } from '../../core/units.ts';
import { levelColor } from '../../ui/colors.ts';
import { haIcon } from '../../ui/icon.ts';
import { skyGradient } from '../../ui/sky.ts';
import type { skyPhase } from '../../ui/sky.ts';

/** Shown when there is no map picture or it fails to load. */
export const noMap = () => `<div class="none">${haIcon('mdi:map-search-outline')}${say('Map not available')}</div>`;

/** Status chips in the header. `quiet`: do not disturb is on. */
export function chips(robot: VacuumState, quiet: boolean) {
  const chip = (symbol: string, text: string, tone?: string) => `<div class="chip${tone == null ? '' : ' ' + tone}">${haIcon(`mdi:${symbol}`)}${text}</div>`;
  const [place, tone] = robot.error ? [say('Error'), 'bad'] : robot.offline ? [say('Offline'), ''] : robot.cleaning ? [say('Cleaning'), 'live']
    : robot.paused ? [say('Paused'), ''] : robot.returning ? [say('Returning'), ''] : robot.docked ? [say('Docked'), 'good'] : [say('Idle'), ''];
  return [
    chip('robot-vacuum', place, tone),
    robot.battery == null ? '' : chip(robot.charging ? 'battery-charging' : 'battery', `${Math.round(robot.battery)}%`, robot.battery <= 20 ? 'warn' : ''),
    robot.mop == null ? '' : chip('spray-bottle', say(robot.mop ? 'Mop attached' : 'No mop')),
    quiet ? chip('sleep', say('Do not disturb')) : '',
  ].join('');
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
  const button = (action: string, symbol: string, text: string, look = '') =>
    `<button class="pb${look && ' ' + look}" data-a="${action}">${haIcon(`mdi:${symbol}`)}${text}</button>`;
  const home = (text: string) => button('home', 'home-import-outline', text);
  if (robot.cleaning) return (can.pause ? button('pause', 'pause', say('Pause'), 'warn') : '') + home(say('Stop & go home'));
  if (robot.paused) return button('resume', 'play', say('Resume'), 'go') + home(say('Go home'));
  return button('go', 'play', say('Clean everything'), 'go');
}

/** Start buttons for one kind of clean. Hidden while a clean is running or paused. */
function kindButtons(jobs: Button[], robot: VacuumState) {
  if (robot.cleaning || robot.paused || !jobs.length) return '';
  const buttons = jobs.map(({ id, name, icon }) => `<button class="abtn" data-a="kind" data-e="${esc(id)}">${haIcon(icon)}${esc(name)}</button>`);
  return `<div class="grid3">${buttons.join('')}</div>`;
}

const moreButton = () => `<button class="abtn row" data-a="info">${haIcon('mdi:dots-horizontal')}${say('More')}</button>`;
const findButton = (can: Abilities) =>
  can.locate ? `<button class="abtn row" data-a="locate">${haIcon('mdi:map-marker-question')}${say('Find robot')}</button>` : '';

/** "Find robot", plus "More" (on the dock or heading there) or "Send home" (anywhere else). */
function moreButtons(robot: VacuumState, can: Abilities) {
  const second = robot.docked || robot.returning || !can.home ? moreButton()
    : `<button class="abtn row" data-a="home">${haIcon('mdi:home-import-outline')}${say('Send home')}</button>`;
  return `<div class="grid2">${findButton(can)}${second}</div>`;
}

/** One setting as a segmented choice. `current` is the value to show. */
export function settingRow({ id, name, icon: symbol, options }: Choice, current: string) {
  const buttons = options.map(({ value, label }) => [
    `<button class="${value === current ? 'on' : ''}" data-a="opt" data-e="${esc(id)}" data-v="${esc(value)}" title="${esc(value)}">`,
    `${esc(label)}</button>`,
  ].join('')).join('');
  return `<div class="set"><div class="setn">${haIcon(symbol)}${esc(name)}</div><div class="seg ${options.length ? '' : 'dis'}">${buttons}</div></div>`;
}

/** On/off switches. */
export function toggleButtons(switches: Switch[]) {
  const buttons = switches.map(({ id, name, icon, on }) =>
    `<button class="abtn row ${on ? 'on' : ''}" data-a="tog" data-e="${esc(id)}">${haIcon(icon)}${esc(name)}</button>`);
  return buttons.length ? `<div class="grid2 tg">${buttons.join('')}</div>` : '';
}

/** Dock job buttons and a line about the mop pads and charging. */
function dockSection(dock: Button[], robot: VacuumState) {
  const buttons = dock.map(({ id, name, icon }) =>
    `<button class="abtn" data-a="press" data-e="${esc(id)}" data-n="${esc(name)}">${haIcon(icon)}${esc(name)}</button>`).join('');
  const where = say(robot.charging ? 'Charging' : robot.docked ? 'Docked' : 'Away from dock');
  return `<div class="grid3">${buttons}</div>
    <div class="note">${robot.mop == null ? '' : `${say(robot.mop ? 'Mop pads attached' : 'Mop pads not attached')} · `}${esc(where)}</div>`;
}

/** One maintenance part. `armed`: the first tap on Reset happened, show "Tap again". */
export function partRow(part: Part, armed: boolean) {
  const left = part.left ? `<small>${esc(part.left)}</small>` : '';
  const reset = part.reset ? `data-a="reset" data-e="${esc(part.id)}" data-n="${esc(part.name)}"` : 'tabindex="-1"';
  const [value, colour] = part.percent == null ? ['–', 'rgba(255,255,255,.3)'] : [`${Math.round(part.percent)}%`, levelColor(part.percent)];
  return [
    `<div class="part">${haIcon(part.icon)}<div class="pi">`,
    `<div class="pn"><span>${esc(part.name)}${left}</span><span>${value}</span></div>`,
    `<div class="bar"><i style="width:${part.percent ?? 0}%;background:${colour}"></i></div></div>`,
    `<button class="pill sm rs ${part.reset ? '' : 'no'} ${armed ? 'arm' : ''}" ${reset}>${say(armed ? 'Tap again' : 'Reset')}</button></div>`,
  ].join('');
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
  units: Pick<Units, 'area'>;
  /** The address of the map's picture; '' when there is none now, undefined when the robot has none. */
  mapUrl: string | undefined;
  chips: string;
  settings: string;
  switches: string;
  parts: string;
}) {
  const { vacuum, robot, can } = p;
  const how = p.settings + p.switches;
  const card = (symbol: string, title: string, body: string, hint = '', look = '') => [
    `<div class="card${look && ' ' + look}"><div class="ttl"><span>${haIcon(`mdi:${symbol}`)}${title}</span>${hint && `<span>${hint}</span>`}</div>`,
    `${body}</div>`,
  ].join('');
  const jobs = dockSection(p.dockJobs, robot);
  switch (p.only) {
    case 'settings': return card('tune-variant', say('Settings'), how, '', 'only');
    case 'dock': return card('home-roof', say('Dock'), `${jobs}<div class="grid2 tg">${findButton(can)}${moreButton()}</div>`, '', 'only');
    case 'parts': return card('wrench', say('Upkeep'), p.parts, say('Reset after replacing'), 'only');
    default:
  }
  const robots = p.vacuums.map((v) => `<button class="${v === vacuum ? 'on' : ''}" data-a="robot" data-e="${esc(v.id)}">${esc(v.name)}</button>`);
  const pick = robots.length > 1 ? `<div class="seg pick" role="group" aria-label="${say('Robot')}">${robots.join('')}</div>` : '';
  const map = p.mapUrl ? `<img src="${esc(p.mapUrl)}" alt="${say('Vacuum map')}">` : noMap();
  return `<div class="bg" style="background:${skyGradient(p.phase)}"></div><div class="shade"></div>
    <div class="wrap">
      <div class="head">
        <div><div class="h1 name">${esc(vacuum.name)}</div><div class="h2">${esc(p.model)}</div></div>${pick}
        <div class="chips">${p.chips}</div>
      </div>
      <div class="main${p.mapUrl == null ? ' nomap' : ''}">
        ${p.mapUrl == null ? '' : card('floor-plan', say('Map'), `<div class="map" data-a="zoom">${map}</div>`, say('tap to enlarge'))}
        <div class="side">
          ${hero(robot, p.status, p.units)}
          <div class="prim">${mainButtons(robot, can)}</div>
          ${kindButtons(p.jobs, robot)}
          ${moreButtons(robot, can)}
        </div>
      </div>
      <div class="lower">
        ${how && card('tune-variant', say('How to clean'), how)}
        ${p.dockJobs.length ? card('home-roof', say('Dock'), jobs) : ''}
        ${p.parts && card('wrench', say('Maintenance'), p.parts, say('Reset after replacing'))}
      </div>
    </div>`;
}
