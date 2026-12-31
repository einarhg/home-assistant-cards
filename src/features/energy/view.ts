// "Now" on the tab Energy: what the home uses, the grid, the sun and the battery in words, a drawing of the same where all of it is known, and what
// single things use.

import { numberText, say } from '../../core/say.ts';
import type { Word } from '../../core/languages.ts';
import { powerText } from '../../core/power.ts';
import type { NoReading } from '../../devices/other/flows.ts';
import { html, nothing } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { sectionHtml } from '../../ui/section.ts';
import { EDGE, GOOD, px, SKY, SOFT, TEXT, TRAY, TYPE, WARN } from '../../ui/styles.ts';
import type { EnergyNow, Reading, Share } from './now.ts';

const LOOK: Readonly<Record<Reading['is'] | Share['is'], { name: Word; icon: string; colour: string }>> = {
  grid: { name: 'Grid', icon: 'mdi:transmission-tower', colour: SKY }, solar: { name: 'Solar panels', icon: 'mdi:solar-power', colour: '#ffc861' },
  battery: { name: 'Battery', icon: 'mdi:home-battery-outline', colour: GOOD }, home: { name: 'The home', icon: 'mdi:home-lightning-bolt', colour: '#c4b5fd' },
  inverter: { name: 'Solar inverter', icon: 'mdi:solar-power', colour: '#b98a4a' },
  load: { name: 'One consumer', icon: 'mdi:power-plug-outline', colour: SOFT },
};
const SILENT: Readonly<Record<NoReading, Word>> = { missing: 'Not answering', stale: 'Reading out of date', 'no power': 'Measures no power' };

/** What a reading says, with its direction in words: a plus or a minus means something else to everybody. */
function wordsOf({ is, watts, why = 'missing' }: Reading) {
  if (watts === null) return say(SILENT[why]);
  const power = powerText(Math.abs(watts)), way = Math.round(watts);
  if (is === 'grid') return !way ? say('Nothing to or from it') : way > 0 ? say('Taking {power}', { power }) : say('Giving back {power}', { power });
  if (is === 'battery') return !way ? say('Resting') : way > 0 ? say('Charging with {power}', { power }) : say('Giving {power}', { power });
  // So little below zero that it would round to nothing, and yet it is what is wrong.
  if (is === 'home' && watts < 0 && !way) return `${numberText(watts.toFixed(2))} W`;
  // Solar panels at night: their inverter takes some.
  return is === 'solar' && way < 0 ? say('Using {power}', { power }) : powerText(watts);
}
const isDoubtful = ({ is, watts }: Reading) => watts === null || (is === 'home' && watts < 0);
const rowHtml = (one: Reading, about = '') => html`<li>${haIcon(LOOK[one.is].icon)}<b>${one.own ? one.name : say(LOOK[one.is].name)}${
  about ? html`<small>${about}</small>` : ''}</b><span class=${isDoubtful(one) ? 'warn' : nothing}>${wordsOf(one)}</span></li>`;

/** One bar for what comes in and one for what goes out, both as long as all of it. */
function balanceHtml({ from, to }: NonNullable<EnergyNow['balance']>) {
  const all = from.reduce((sum, { watts }) => sum + watts, 0);
  const text = (some: readonly Share[]) => some.map(({ is, watts }) => `${say(LOOK[is].name)} ${powerText(watts)}`).join(', ');
  const bar = (name: string, some: readonly Share[]) => html`<div class="en-way"><small>${name}</small><div class="en-bar">${some.map(({ is, watts }) =>
    html`<i style="flex-grow:${(watts / all).toFixed(4)};background:${LOOK[is].colour}"></i>`)}</div></div>`;
  const key = [...new Set([...from, ...to].map(({ is }) => is))];
  return html`<div class="en-flow" role="img" aria-label=${say('Comes from: {from}. Goes to: {to}.', { from: text(from), to: text(to) })}>
    ${bar(say('Comes from'), from)}${bar(say('Goes to'), to)}
    <div class="en-key">${key.map((is) => html`<span><i style="background:${LOOK[is].colour}"></i>${say(LOOK[is].name)}</span>`)}</div></div>`;
}

export function energyHtml({ uses, unsure, meters, sources, loads, balance }: EnergyNow): Html[] {
  const how = !uses ? '' : uses.measured ? say('Measured') : say('Calculated consumption');
  const main = uses ? html`<div class="en-use"><span>${say('The home uses')}</span><b>${powerText(uses.watts)}</b><small>${how}</small></div>` : '';
  const why = unsure === 'wrong' ? say('The readings don’t add up, so one of them is wrong.')
    : unsure ? say('Consumption unavailable. A required reading is missing.') : '';
  const parts = [...meters, ...sources];
  // A home that only measures single things has no “Now”: there is nothing to say in it.
  const now = main || parts.length ? [sectionHtml(say('Now'), main, why ? html`<p class="en-note">${why}</p>` : '',
    parts.length ? html`<ul class="en-list">${parts.map((one) => rowHtml(one))}</ul>` : '', balance ? balanceHtml(balance) : '')] : [];
  // What is behind the home's own meter is in what the home uses already. Nobody may think that the two are to be added. Where the two
  // contradict each other, nobody knows what is a part of what.
  const isPart = uses && unsure !== 'wrong';
  const place = ({ apart, inHome }: Reading) => (apart ? say('Not on the home’s meter') : inHome && isPart ? say('Part of what the home uses') : '');
  const using = html`<ul class="en-list">${loads.map((one) => rowHtml(one, place(one)))}</ul>`;
  return [...now, ...(loads.length ? [sectionHtml(say('What uses power'), using)] : [])];
}

export const energyCss = `
  .en-use{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:baseline;gap:0 ${px(10)};margin-bottom:${px(8)};overflow-wrap:anywhere}
  .en-use>span{font-size:${TYPE.words}}
  .en-use>b{font-size:${TYPE.page};font-weight:600;color:${TEXT};font-variant-numeric:tabular-nums}
  .en-use>small{grid-column:1/-1;font-size:${TYPE.small};color:${SOFT}}
  .en-list{list-style:none;margin:0;padding:0}
  .en-list li{display:flex;align-items:center;flex-wrap:wrap;gap:${px(2)} ${px(10)};min-height:${px(34)};font-size:${TYPE.words};line-height:1.35}
  .en-list ha-icon{flex:none;--mdc-icon-size:${px(20)};color:${SOFT}}
  .en-list b{flex:1 1 auto;min-width:0;font-weight:500;overflow-wrap:anywhere}
  .en-list small{display:block;font-size:${TYPE.small};color:${SOFT};font-weight:400}
  .en-list span{font-variant-numeric:tabular-nums}
  .en-list .warn{color:${WARN}}
  .en-note{margin:${px(6)} 0 0;font-size:${TYPE.small};line-height:1.4;color:${SOFT}}
  .en-flow{margin-top:${px(10)};display:grid;gap:${px(8)};font-size:${TYPE.small};color:${SOFT}}
  .en-way small{display:block;margin-bottom:${px(3)};font-size:${TYPE.small}}
  .en-bar{display:flex;gap:2px;height:${px(12)};border-radius:${px(6)};overflow:hidden;background:${TRAY};border:1px solid ${EDGE}}
  .en-bar i{flex:1 1 0;min-width:3px}
  .en-key{display:flex;flex-wrap:wrap;gap:${px(4)} ${px(12)}}
  .en-key span{display:inline-flex;align-items:center;gap:${px(5)}}
  .en-key i{width:${px(10)};height:${px(10)};border-radius:3px}
`;
