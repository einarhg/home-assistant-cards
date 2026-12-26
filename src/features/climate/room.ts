// One room's climate: how warm it is, its target with two big buttons, its day and its thermostat's modes. The Home Map's
// Climate tab and Heating by room show it.

import { numberOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { oneDecimal } from '../../core/num.ts';
import { say } from '../../core/say.ts';
import { durationText, HOUR } from '../../core/time.ts';
import { timeOf, withTarget } from '../../devices/climate/spells.ts';
import { modeName, readThermostat, targetText } from '../../devices/climate/thermostat.ts';
import type { Doing, Target } from '../../devices/climate/thermostat.ts';
import type { Home, Room } from '../../home/home.ts';
import { roomReadings } from '../../home/rooms.ts';
import { attributes, html } from '../../ui/html.ts';
import type { Attributes } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { SKY } from '../../ui/styles.ts';
import { largeChart, partsOf } from './chart.ts';
import type { Chart, Metric } from './chart.ts';
import { averages, PERIODS } from './history.ts';
import type { ClimateHistory, Period } from './history.ts';

/** What a tap asks for: the thermostat's own page, a warmer or cooler target, one of its modes, or how far back the chart goes. */
export type ClimateTap = 'details' | 'lower' | 'raise' | 'mode' | 'period';

/** What a room's chart is made of. */
export interface ChartView {
  metric: Metric;
  past: Pick<ClimateHistory, 'period' | 'history' | 'spells'>;
  /** A target just set here. */
  pending: Target | null;
}
interface View extends ChartView {
  /** The attributes by which the card knows a tap. */
  tap(what: ClimateTap, value?: string): Attributes;
  /** Whether how far back it goes is chosen here, and not beside it for all rooms. */
  choose: boolean;
  /** Without its chart: that is shown larger beside it. */
  bare?: boolean;
}

/** What a room is at now: by its sensor, else by its thermostat. */
export const readingOf = (hass: HassStates | undefined, room: Room, metric: Metric) =>
  (metric === 'valve' ? numberOf(hass, room.valve) : roomReadings(hass, room)[metric === 'temperature' ? 'temp' : metric]);

/** A room's day, or in words why there is none: only a sensor has readings to draw. */
export function chartOf(hass: HassStates | undefined, home: Home, room: Room, { metric, past, pending }: ChartView): Chart | string {
  const { period, history, spells } = past;
  const id = room[metric];
  if (!id) return say('No history: this room has no sensor for it');
  if (!history) return say('Loading…');
  if (history.err) return say('History unavailable');
  const parts = partsOf(metric, period);
  const values = averages(history, id, parts);
  if (!values.some((v) => v != null)) return say('No history available');
  const { start, end } = history;
  const warmth = metric === 'temperature';
  const { off, target } = readThermostat(hass, room.climate, home, pending);
  return {
    period, start, end, metric, values, now: readingOf(hass, room, metric),
    spells: warmth && room.climate ? withTarget(spells[room.climate] ?? [], off ? null : target, history) : [],
    open: warmth && room.valve ? averages(history, room.valve, parts) : [],
  };
}

/** A day with its numbers. `name` is the chart's own on its page. */
export const chartHtml = (chart: Chart | string, room: Room, name: string, home: Home) =>
  (typeof chart === 'string' ? html`<small class="cr-none">${chart}</small>`
    : html`<div class="cr-day" data-day=${room.id}>${largeChart(chart, name, home)}</div>`);

/** "Heated for 5 h 20 min", and the same for cooling. Nothing when Home Assistant has forgotten what the thermostat did at first. */
export function workedFor({ period, spells, start, end }: Pick<Chart, 'period' | 'spells' | 'start' | 'end'>) {
  if (!spells[0] || spells[0].from - start > (end - start) / 24) return { heating: '', cooling: '' };
  // Of longer periods it is known by the hour.
  const time = (what: Doing) => (period === 'day' ? timeOf(spells, what) : Math.round(timeOf(spells, what) / HOUR) * HOUR);
  const [heated, cooled] = [time('heating'), time('cooling')];
  return {
    heating: heated ? say('Heated for {time}', { time: durationText(heated) }) : '',
    cooling: cooled ? say('Cooled for {time}', { time: durationText(cooled) }) : '',
  };
}

/** What the lines and colours of a day are. `more`: what else there is to say about it. */
export function keyHtml(chart: Chart | string, more = '') {
  if (typeof chart === 'string') return '';
  const { heating, cooling } = workedFor(chart);
  const did = (what: Doing) => chart.spells.some(({ doing }) => doing === what);
  const words = {
    aim: chart.spells.some(({ target }) => target != null) ? say('Target') : '',
    heating: heating || (did('heating') ? say('Heating') : ''), cooling: cooling || (did('cooling') ? say('Cooling') : ''),
  };
  const items = Object.entries(words).flatMap(([look, text]) => (text ? [html`<span class=${look}>${text}</span>`] : []));
  return items.length || more ? html`<div class="cr-key">${items}${more ? html`<small>${more}</small>` : ''}</div>` : '';
}

/** How far back the charts go, to choose from. `attrs`: how the card knows a tap. */
export const periodButtons = (shown: Period, attrs: (period: Period) => Attributes) => html`${(Object.keys(PERIODS) as Period[]).map((period) =>
  html`<button class=${period === shown ? 'on' : ''} ${attributes(attrs(period))} aria-pressed=${period === shown}>${say(PERIODS[period].name)}</button>`)}`;

export function climateRoomHtml(hass: HassStates | undefined, home: Home, room: Room, view: View) {
  const { tap } = view;
  const chart = chartOf(hass, home, room, view);
  const { temp, humidity } = roomReadings(hass, room);
  const valve = numberOf(hass, room.valve);
  const t = readThermostat(hass, room.climate, home, view.pending);
  const step = (what: 'lower' | 'raise', label: string, icon: string) =>
    html`<button class="cr-step" ${attributes(tap(what))} aria-label=${label} ?disabled=${t.target == null}>${haIcon(`mdi:${icon}`)}</button>`;
  const doing = () => html`<span class="cr-do${t.heating ? ' heat' : t.cooling ? ' cool' : ''}">${
    haIcon(t.cooling ? 'mdi:snowflake' : t.heating ? 'mdi:fire' : 'mdi:radiator')}${t.word}${
    valve ? ` · ${say('{n}% open', { n: Math.round(valve) })}` : ''}</span>`;
  const facts = [
    temp != null && say('{temp}° now', { temp: oneDecimal(temp) }), humidity != null && say('{n}% humidity', { n: Math.round(humidity) }),
  ].filter(Boolean).join(' · ');
  const name = room.climate ? html`<button class="cr-name" ${attributes(tap('details'))}>${room.name}${haIcon('mdi:chevron-right')}</button>`
    : html`<div class="cr-name">${room.name}</div>`;
  const modes = t.modes.map((mode) => {
    const look = mode !== t.mode ? '' : mode === 'heat' ? ' on heat' : ' on';
    return html`<button class="cr-mode${look}" ${attributes(tap('mode', mode))} aria-pressed=${!!look}>${modeName(mode)}</button>`;
  });
  const target = () => html`<div class="cr-target">${step('lower', say('Lower target'), 'minus')}
    <div><b>${targetText(t.target)}</b><span>${say('Target')}</span></div>${step('raise', say('Raise target'), 'plus')}</div>`;
  const periods = () => html`<div class="cr-periods" role="group" aria-label=${say('Period')}>${
    periodButtons(view.past.period, (period) => tap('period', period))}</div>`;
  return html`<div class="cr-top">${name}${room.climate ? doing() : ''}</div><div class="cr-now">${facts || say('No reading')}</div>
    ${room.climate ? target() : ''}
    ${view.choose && room[view.metric] ? periods() : ''}
    ${view.bare ? '' : [chartHtml(chart, room, 'day-open', home), keyHtml(chart)]}
    ${modes.length > 1 ? html`<div class="cr-modes" role="group" aria-label=${say('Thermostat mode')}>${modes}</div>` : ''}`;
}

/** Goes with chartCss. The card gives the box its frame. */
export const climateRoomCss = `
  .cr-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;min-height:32px}
  .cr-name{display:flex;align-items:center;gap:2px;min-width:0;font-size:21px;font-weight:600;line-height:1.2;text-align:left;
    --mdc-icon-size:22px}
  .cr-name ha-icon{opacity:.6}
  .cr-do{display:flex;align-items:center;gap:6px;flex:none;font-size:14px;color:#b4c1da;--mdc-icon-size:18px}
  .cr-do.heat{color:#ffb27a}.cr-do.cool{color:${SKY}}
  .cr-now{margin-top:4px;font-size:15px;color:#c6d1e6;font-variant-numeric:tabular-nums}
  .cr-target{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:18px 0}
  .cr-target>div{text-align:center;min-width:0}
  .cr-target b{display:block;font-size:46px;font-weight:300;line-height:1;white-space:nowrap;font-variant-numeric:tabular-nums}
  .cr-target span{display:block;margin-top:6px;font-size:14px;color:#b4c1da}
  .cr-target .cr-step{flex:none;width:72px;height:72px;border-radius:50%;background:#ffffff1f;
    display:grid;place-items:center;--mdc-icon-size:28px;transition:scale .12s}
  .cr-step:active{scale:.92}.cr-step:disabled{opacity:.35;cursor:default}
  .cr-periods{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:2px;margin:18px 0 -8px}
  .cr-periods button{min-height:32px;padding:0 11px;border-radius:10px;font-size:13px;color:#b4c1da;white-space:nowrap}
  .cr-periods .on{background:#ffffff1f;color:#fff;font-weight:600}
  @media(pointer:coarse){.cr-periods button{min-height:44px;padding:0 13px}}
  .cr-day{margin:18px 0;height:200px}
  .cr-key{display:flex;flex-wrap:wrap;gap:4px 18px;margin:-10px 0 18px;font-size:13px;color:#b4c1da}
  .cr-key span{display:flex;align-items:center;gap:8px}
  .cr-key span::before{content:'';width:18px;height:10px;border-bottom:2px solid var(--does);background:var(--did)}
  .cr-key .aim::before{height:0;border-bottom:2px dashed #e8eefcc7;background:none}
  .cr-none{display:block;margin:0 0 16px;font-size:14px;color:#b4c1da}
  .cr-day .day{height:100%}
  .cr-modes{display:grid;grid-template-columns:repeat(auto-fit,minmax(76px,1fr));gap:10px}
  .cr-modes .cr-mode{min-height:48px;border-radius:16px;font-size:15px;font-weight:600;background:#ffffff1a;border:1px solid transparent}
  .cr-mode.on{background:${SKY}3d;border-color:${SKY}b3}
  .cr-mode.on.heat{background:rgba(245,182,110,.2);border-color:rgba(245,182,110,.6);color:#ffd9b0}
`;
