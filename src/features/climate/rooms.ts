// Every room's day beside each other: a tile with its name and target, what it is now, and the last 24 hours with their
// numbers. Or one of them large, with the others small below it. The Home Map lays them over its plan. Also a small picture of
// all of them, for the button that opens them.

import type { HassStates } from '../../core/ha.ts';
import type { HistoryResult } from '../../core/history.ts';
import { say } from '../../core/say.ts';
import { durationText } from '../../core/time.ts';
import { celsius } from '../../core/units.ts';
import { readThermostat, targetText } from '../../devices/climate/thermostat.ts';
import type { Home, Room } from '../../home/home.ts';
import { tempColor } from '../../ui/colors.ts';
import { attributes, html, svg } from '../../ui/html.ts';
import type { Attributes } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { SKY, SOFT } from '../../ui/styles.ts';
import { metricText, partsOf, smallChart } from './chart.ts';
import type { Metric } from './chart.ts';
import { averages, PERIODS } from './history.ts';
import { chartHtml, chartOf, keyHtml, readingOf, workedFor } from './room.ts';
import type { ChartView } from './room.ts';

/** The rooms that can show a day of this. */
export const roomsWith = <T extends Room>(rooms: readonly T[], metric: Metric) => rooms.filter((room) => room[metric]);

export function roomTileHtml(hass: HassStates | undefined, home: Home, room: Room, x: ChartView & {
  /** It is the open room. */
  shown: boolean;
  /** How the card knows a tap on it. */
  attrs: Attributes;
}) {
  const { target } = readThermostat(hass, room.climate, home, x.pending);
  const chart = chartOf(hass, home, room, x);
  const note = x.metric !== 'temperature' ? [] : [
    target != null && say('Target {target}', { target: targetText(target) }), ...(typeof chart === 'string' ? [] : Object.values(workedFor(chart))),
  ].filter(Boolean).map((text) => html`<span>${text}</span>`);
  const attrs = { 'data-tile': room.id, 'aria-pressed': `${x.shown}`, ...x.attrs };
  return html`<button class="rd${x.shown ? ' sel' : ''}" ${attributes(attrs)}><span class="rd-n">${room.name}</span>
    ${note.length ? html`<small>${note}</small>` : ''}
    <b class="rd-v">${metricText(x.metric, readingOf(hass, room, x.metric))}</b>${chartHtml(chart, room, `day-${room.id}`, home)}</button>`;
}

/** One room with as much of a chart as there is place for, and what its lines and colours are. `back`: the button to all of them. */
export function roomLargeHtml(hass: HassStates | undefined, home: Home, room: Room, { back, ...x }: ChartView & { back: Attributes }) {
  const chart = chartOf(hass, home, room, x);
  const { period } = x.past;
  const about = say('Averages of {time}', { time: durationText(PERIODS[period].length / partsOf(x.metric, period)) });
  return html`<section class="rd one" data-tile=${room.id} aria-label=${room.name}>
    <div class="rd-h"><span class="rd-n">${room.name}</span><b class="rd-v">${metricText(x.metric, readingOf(hass, room, x.metric))}</b>
      <button class="pill" ${attributes(back)}>${haIcon('mdi:view-grid-outline')}${say('All rooms')}</button></div>
    ${chartHtml(chart, room, `day-${room.id}`, home)}${typeof chart === 'string' ? '' : keyHtml(chart, about)}</section>`;
}

/** One of the others beside it: enough to compare, and to pick it instead. */
export function roomSmallHtml(hass: HassStates | undefined, home: Home, room: Room, x: ChartView & { attrs: Attributes }) {
  const chart = chartOf(hass, home, room, x);
  return html`<button class="rd few" data-tile=${room.id} ${attributes(x.attrs)}><span class="rd-n">${room.name}</span>
    <b class="rd-v">${metricText(x.metric, readingOf(hass, room, x.metric))}</b>
    <span class="rd-c">${typeof chart === 'string' ? '' : smallChart(chart, `day-${room.id}`, home)}</span></button>`;
}

/** The temperatures of the rooms indoors as thin lines, or nothing before there is a history. */
export function daysPicture(home: Home, history: HistoryResult | undefined) {
  const days = !history || history.err ? [] : roomsWith(home.rooms, 'temperature').filter(({ outdoor }) => !outdoor)
    .map((room) => averages(history, room.temperature!, 24)).filter((day) => day.some((v) => v != null));
  const all = days.flat().filter((v): v is number => v != null);
  if (!all.length) return '';
  const [low, high] = [Math.min(...all) - 0.5, Math.max(...all) + 0.5];
  const lines = days.map((day) => {
    const last = day.filter((v) => v != null).pop()!;
    const points = day.map((v, i) => (v == null ? '' : `${((100 * i) / (day.length - 1)).toFixed(0)},${(100 - (100 * (v - low)) / (high - low)).toFixed(0)}`));
    return svg`<polyline points=${points.filter(Boolean).join(' ')} stroke=${tempColor(celsius(last, home.units))}></polyline>`;
  });
  return html`<svg class="days" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>`;
}

/** Goes with chartCss and climateRoomCss. The card gives the tiles their frame and place. */
export const roomDaysCss = `
  .rd{display:grid;grid-template:auto minmax(0,1fr)/minmax(0,auto) minmax(0,1fr) auto;align-items:baseline;gap:4px 10px;min-width:0;padding:12px 16px 10px;
    text-align:left;cursor:pointer}
  .rd.sel{outline:2px solid ${SKY};outline-offset:-1px}
  .rd:focus-visible{outline:2px solid #fff;outline-offset:1px}
  .rd-n{font-size:17px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .rd small{grid-column:2;min-width:0;font-size:13px;color:${SOFT};white-space:nowrap}
  /* What doesn't fit goes to a line that is cut off. So does the target, because it isn't the first. */
  .rd small:not(.cr-none){display:flex;flex-wrap:wrap;height:1.6em;line-height:1.6;overflow:hidden}
  .rd small:not(.cr-none)::before{content:'\\200b'}
  .rd small span+span::before{content:'·';margin:0 .5ch}
  .rd-v{grid-column:3;font-size:20px;font-weight:600;font-variant-numeric:tabular-nums}
  .rd>:is(.cr-day,small.cr-none){grid-area:2/1/3/4;align-self:stretch;min-height:0;height:auto;margin:0}
  .rd>small.cr-none{place-self:center}
  .rd .day{grid-template-rows:minmax(0,1fr) 22px}
  .rd.one{flex:1 0 auto;grid-template:auto minmax(130px,1fr) auto/minmax(0,1fr);gap:6px;cursor:default}
  .rd-h{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px}
  .one .rd-n{font-size:19px}
  .rd-h .pill{margin-left:auto;height:44px;padding:0 16px;border-radius:14px;font-size:14px}
  .rd-h .pill ha-icon{--mdc-icon-size:19px}
  .one>:is(.cr-day,small.cr-none){grid-area:2/1}
  .one .cr-key{margin:0}
  .cr-key small{margin-left:auto}
  .rd.few{grid-template:auto minmax(0,1fr)/auto minmax(0,1fr);gap:0 10px;padding:8px 12px}
  .few .rd-n{grid-column:1/-1;font-size:14px;font-weight:500}
  .few .rd-v{grid-column:1;align-self:center;font-size:17px}
  .rd-c{position:relative;align-self:stretch;margin:3px 0}
  .rd-c svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
  .days{flex:none;width:58px;height:32px;overflow:visible}
  .days polyline{fill:none;stroke-width:1.6;vector-effect:non-scaling-stroke;stroke-linejoin:round}
`;
