// A robot's settings, dock and upkeep as HTML, a card each. Pure functions: data in, HTML string out.
// Buttons carry data-a="<action>" (handled in panel.ts) and data-e="<id>" where needed.

import { say } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import type { VacuumState } from '../../devices/vacuum/index.ts';
import type { Button, Choice, Part, Switch } from '../../devices/vacuum/types.ts';
import { levelColor } from '../../ui/colors.ts';
import { haIcon } from '../../ui/icon.ts';

const card = (symbol: string, title: string, body: string, hint = '') =>
  `<div class="card"><div class="ttl"><span>${haIcon(`mdi:${symbol}`)}${title}</span>${hint && `<span>${hint}</span>`}</div>${body}</div>`;

/** One setting as a segmented choice. */
function settingRow({ id, name, icon, options, value: current }: Choice) {
  const buttons = options.map(({ value, label }) =>
    `<button class="${value === current ? 'on' : ''}" data-a="opt" data-e="${esc(id)}" data-v="${esc(value)}">${esc(label)}</button>`).join('');
  return `<div class="set"><div class="setn">${haIcon(icon)}${esc(name)}</div><div class="seg ${options.length ? '' : 'dis'}">${buttons}</div></div>`;
}

const switchButton = ({ id, name, icon, on }: Switch) =>
  `<button class="abtn row ${on ? 'on' : ''}" data-a="tog" data-e="${esc(id)}" data-on="${on}">${haIcon(icon)}${esc(name)}</button>`;

/** How it cleans: its choices, then what is on or off. */
export const settingsCard = (choices: Choice[], switches: Switch[]) => card('tune-variant', say('Settings'),
  choices.map(settingRow).join('') + (switches.length ? `<div class="grid2 tg">${switches.map(switchButton).join('')}</div>` : ''));

/** What the dock does, a line about the mop pads and charging, and where the robot is. */
export function dockCard(jobs: Button[], robot: VacuumState, canLocate: boolean) {
  const buttons = jobs.map(({ id, name, icon }) =>
    `<button class="abtn" data-a="press" data-e="${esc(id)}" data-n="${esc(name)}">${haIcon(icon)}${esc(name)}</button>`);
  const where = say(robot.charging ? 'Charging' : robot.docked ? 'Docked' : 'Away from dock');
  const mop = robot.mop == null ? '' : `${say(robot.mop ? 'Mop pads attached' : 'Mop pads not attached')} · `;
  const find = canLocate ? `<button class="abtn row" data-a="locate">${haIcon('mdi:map-marker-question')}${say('Find robot')}</button>` : '';
  return card('home-roof', say('Dock'), [
    buttons.length ? `<div class="grid3">${buttons.join('')}</div>` : '', `<div class="note">${mop}${where}</div>`,
    `<div class="grid2 tg">${find}<button class="abtn row" data-a="info">${haIcon('mdi:dots-horizontal')}${say('More')}</button></div>`,
  ].join(''));
}

/** One part that wears. `armed`: the first tap on Reset happened, show "Tap again". */
function partRow(part: Part, armed: boolean) {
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

/** What is left of each part. */
export const partsCard = (parts: Part[], armed: (id: string) => boolean) =>
  card('wrench', say('Upkeep'), parts.map((part) => partRow(part, armed(part.id))).join(''), say('Reset after replacing'));
