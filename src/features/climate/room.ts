// One room's climate: how warm it is, its target with two big buttons, its day and its thermostat's modes. The Home Map's
// Climate tab and Heating by room show it.

import { numberOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import type { HistoryResult } from '../../core/history.ts';
import { oneDecimal } from '../../core/num.ts';
import { say } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import { celsius } from '../../core/units.ts';
import { modeName, readThermostat, targetEnds, targetText } from '../../devices/climate/thermostat.ts';
import type { Target } from '../../devices/climate/thermostat.ts';
import type { Home, Room } from '../../home/home.ts';
import { roomReadings } from '../../home/rooms.ts';
import { tempColor } from '../../ui/colors.ts';
import { haIcon } from '../../ui/icon.ts';
import { SKY } from '../../ui/styles.ts';
import { dayChart } from './chart.ts';
import type { Metric } from './chart.ts';
import { hourly } from './day.ts';

/** What a tap asks for: the thermostat's own page, a warmer or cooler target, or one of its modes. */
export type ClimateTap = 'details' | 'lower' | 'raise' | 'mode';

interface View {
  metric: Metric;
  history: HistoryResult | undefined;
  /** A target just set here. */
  pending: Target | null;
  /** The attributes by which the card knows a tap. */
  tap(what: ClimateTap, value?: string): string;
}

/** The sensors whose day a room can show. */
export const climateSensors = (rooms: readonly Room[]) =>
  [...new Set(rooms.flatMap(({ temperature, humidity, valve }) => [temperature, humidity, valve]).filter((id): id is string => !!id))];

/** What a room is at now: by its sensor, else by its thermostat. */
export const readingOf = (hass: HassStates | undefined, room: Room, metric: Metric) =>
  (metric === 'valve' ? numberOf(hass, room.valve) : roomReadings(hass, room)[metric === 'temperature' ? 'temp' : metric]);

/** A room's day with its numbers, in the colour of its temperature. Home Assistant keeps the readings of sensors, not of a thermostat. */
export function dayHtml(hass: HassStates | undefined, home: Home, room: Room, { metric, history, pending }: Pick<View, 'metric' | 'history' | 'pending'>) {
  const why = (words: string) => `<small class="cr-none">${words}</small>`;
  const id = room[metric];
  if (!id) return why(say('No history: this room has no sensor for it'));
  if (!history) return why(say('Loading…'));
  if (history.err) return why(say('History unavailable'));
  const values = hourly(history, id);
  if (!values.some((v) => v != null)) return why(say('No history available'));
  const { temp } = roomReadings(hass, room);
  const line = metric === 'temperature' && temp != null ? tempColor(celsius(temp, home.units)) : SKY;
  const targets = metric === 'temperature' ? targetEnds(readThermostat(hass, room.climate, home, pending).target) : [];
  return `<div class="cr-day" style="--line:${line}">${dayChart(history, values, targets, metric, home)}</div>`;
}

export function climateRoomHtml(hass: HassStates | undefined, home: Home, room: Room, view: View) {
  const { tap } = view;
  const { temp, humidity } = roomReadings(hass, room);
  const valve = numberOf(hass, room.valve);
  const t = readThermostat(hass, room.climate, home, view.pending);
  const step = (what: 'lower' | 'raise', label: string, icon: string) =>
    `<button class="cr-step" ${tap(what)} aria-label="${label}"${t.target == null ? ' disabled' : ''}>${haIcon(`mdi:${icon}`)}</button>`;
  const doing = room.climate && [
    `<span class="cr-do${t.heating ? ' heat' : t.cooling ? ' cool' : ''}">${haIcon(t.cooling ? 'mdi:snowflake' : t.heating ? 'mdi:fire' : 'mdi:radiator')}`,
    `${esc(t.word)}${valve ? ` · ${say('{n}% open', { n: Math.round(valve) })}` : ''}</span>`,
  ].join('');
  const facts = [
    temp != null && say('{temp}° now', { temp: oneDecimal(temp) }), humidity != null && say('{n}% humidity', { n: Math.round(humidity) }),
  ].filter(Boolean).join(' · ');
  const name = room.climate ? `<button class="cr-name" ${tap('details')}>${esc(room.name)}${haIcon('mdi:chevron-right')}</button>`
    : `<div class="cr-name">${esc(room.name)}</div>`;
  const modes = t.modes.map((mode) => {
    const look = mode !== t.mode ? '' : mode === 'heat' ? ' on heat' : ' on';
    return `<button class="cr-mode${look}" ${tap('mode', mode)} aria-pressed="${!!look}">${esc(modeName(mode))}</button>`;
  });
  const target = [
    '<div class="cr-target">', step('lower', say('Lower target'), 'minus'), `<div><b>${targetText(t.target)}</b><span>${say('Target')}</span></div>`,
    step('raise', say('Raise target'), 'plus'), '</div>',
  ].join('');
  return [
    `<div class="cr-top">${name}${doing || ''}</div><div class="cr-now">${facts || say('No reading')}</div>`,
    room.climate ? target : '',
    dayHtml(hass, home, room, view),
    modes.length > 1 ? `<div class="cr-modes" role="group" aria-label="${say('Thermostat mode')}">${modes.join('')}</div>` : '',
  ].join('');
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
  .cr-day{margin:18px 0;height:200px}
  .cr-none{display:block;margin:0 0 16px;font-size:14px;color:#b4c1da}
  .cr-day .day{height:100%}
  .cr-modes{display:grid;grid-template-columns:repeat(auto-fit,minmax(76px,1fr));gap:10px}
  .cr-modes .cr-mode{min-height:48px;border-radius:16px;font-size:15px;font-weight:600;background:#ffffff1a;border:1px solid transparent}
  .cr-mode.on{background:${SKY}3d;border-color:${SKY}b3}
  .cr-mode.on.heat{background:rgba(245,182,110,.2);border-color:rgba(245,182,110,.6);color:#ffd9b0}
`;
