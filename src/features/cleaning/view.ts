// A robot's settings, dock and upkeep, a card each. Pure functions: data in, a template out.
// Buttons carry data-a="<action>" (handled in panel.ts) and data-e="<id>" where needed.

import { say } from '../../core/say.ts';
import type { VacuumState } from '../../devices/vacuum/index.ts';
import type { Button, Choice, Part, Switch } from '../../devices/vacuum/types.ts';
import { levelColor } from '../../ui/colors.ts';
import { armedAttributes, twoTapName } from '../../ui/confirm-tap.ts';
import { attributes, html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';

const card = (symbol: string, title: string, body: unknown, hint = '') =>
  html`<div class="card"><div class="ttl"><span>${haIcon(`mdi:${symbol}`)}${title}</span>${hint ? html`<span>${hint}</span>` : ''}</div>${body}</div>`;

/** One setting as a segmented choice. */
const settingRow = ({ id, name, icon, options, value: current }: Choice) =>
  html`<div class="set"><div class="setn">${haIcon(icon)}${name}</div><div class="seg ${options.length ? '' : 'dis'}">${options.map(({ value, label }) => {
    const on = value === current;
    return html`<button class=${on ? 'on' : ''} aria-pressed=${on} data-a="opt" data-e=${id} data-v=${value}>${label}</button>`;
  })}</div></div>`;

const switchButton = ({ id, name, icon, on }: Switch) =>
  html`<button class="abtn row ${on ? 'on' : ''}" aria-pressed=${on} data-a="tog" data-e=${id} data-on=${on}>${haIcon(icon)}${name}</button>`;

/** How it cleans: its choices, then what is on or off. */
export const settingsCard = (choices: Choice[], switches: Switch[]) => card('tune-variant', say('Settings'),
  [choices.map(settingRow), switches.length ? html`<div class="grid2 tg">${switches.map(switchButton)}</div>` : '']);

/** What the dock does, a line about the mop pads and charging, and where the robot is. */
export function dockCard(jobs: Button[], robot: VacuumState, canLocate: boolean) {
  const buttons = jobs.map(({ id, name, icon }) => html`<button class="abtn" data-a="press" data-e=${id} data-n=${name}>${haIcon(icon)}${name}</button>`);
  const where = say(robot.charging ? 'Charging' : robot.docked ? 'Docked' : 'Away from dock');
  const mop = robot.mop == null ? '' : `${say(robot.mop ? 'Mop pads attached' : 'Mop pads not attached')} · `;
  const find = () => html`<button class="abtn row" data-a="locate">${haIcon('mdi:map-marker-question')}${say('Find robot')}</button>`;
  return card('home-roof', say('Dock'), html`${buttons.length ? html`<div class="grid3">${buttons}</div>` : ''}<div class="note">${mop}${where}</div>
    <div class="grid2 tg">${canLocate ? find() : ''}<button class="abtn row" data-a="info">${haIcon('mdi:dots-horizontal')}${say('More')}</button></div>`);
}

/** One part that wears. `armed`: the first tap on Reset happened, show "Tap again". */
function partRow(part: Part, armed: boolean) {
  const reset = part.reset ? { 'data-a': 'reset', 'data-e': part.id, 'data-n': part.name } : { tabindex: -1 };
  const [value, colour] = part.percent == null ? ['–', 'rgba(255,255,255,.3)'] : [`${Math.round(part.percent)}%`, levelColor(part.percent)];
  return html`<div class="part">${haIcon(part.icon)}<div class="pi">
      <div class="pn"><span>${part.name}${part.left ? html`<small>${part.left}</small>` : ''}</span><span>${value}</span></div>
      <div class="bar"><i style="width:${part.percent ?? 0}%;background:${colour}"></i></div></div>
    <button class="pill sm rs ${part.reset ? '' : 'no'} ${armed ? 'arm' : ''}" ${attributes({ ...reset, ...armedAttributes(armed, say('Reset')) })}>${
      twoTapName(armed, say('Reset'))}</button></div>`;
}

/** What is left of each part. */
export const partsCard = (parts: Part[], armed: (id: string) => boolean) =>
  card('wrench', say('Upkeep'), parts.map((part) => partRow(part, armed(part.id))), say('Reset after replacing'));
