// The side panel's own cards as HTML: weather, a button per robot vacuum, and the home's buttons. The music card is the
// shared player (features/music/). The panel redraws each only when its HTML changes.

import { stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import type { Word } from '../../core/languages.ts';
import { say } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import { dateText, hourText } from '../../core/time.ts';
import { readVacuum } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { isStrongWind, rainText, weatherIcon, weatherName } from '../../devices/weather.ts';
import type { ForecastEntry } from '../../devices/weather.ts';
import { actionsOn, devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { outsideReading } from '../../home/rooms.ts';
import { haIcon } from '../../ui/icon.ts';

const WIND_DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const satisfies readonly Word[];

const degrees = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? `${Math.round(value) || 0}°` : '–');

/** The wind now, or in a forecast. */
type Wind = Pick<ForecastEntry, 'wind_bearing'> & { wind_speed?: unknown };
/** The units that the weather entity has, among its attributes. */
interface WeatherUnits { wind_speed_unit?: unknown; precipitation_unit?: unknown }

/** "Wind 6 m/s S", with the side it comes from when that is known. '' without wind to tell of. */
function windText({ wind_speed: speed, wind_bearing: from }: Wind, { wind_speed_unit: unit }: WeatherUnits) {
  if (!Number.isFinite(speed)) return '';
  const side = Number.isFinite(from) ? ` ${say(WIND_DIRECTIONS[Math.round(Number(from) / 45) % 8]!)}` : '';
  return say('Wind {speed}', { speed: `${Math.round(Number(speed))} ${String(unit || 'm/s')}${side}` });
}

/** The wind of each hour or day in little space: an arrow the way it blows, and its speed. All are '' when the forecast has no wind. */
function windsHtml(entries: ForecastEntry[], units: WeatherUnits) {
  if (!entries.some(({ wind_speed }) => Number.isFinite(wind_speed))) return entries.map(() => '');
  return entries.map((entry) => {
    const { wind_speed: speed, wind_bearing: from } = entry;
    if (speed == null) return '<span class="wx-w"></span>';
    const arrow = Number.isFinite(from) ? `<ha-icon icon="mdi:navigation" style="rotate:${(Math.round(Number(from)) + 180) % 360}deg"></ha-icon>` : '';
    const strong = isStrongWind(speed, units.wind_speed_unit) ? ' strong' : '';
    return `<span class="wx-w${strong}" title="${esc(windText(entry, units))}">${arrow}${Math.round(speed)}</span>`;
  });
}

/** The next hours, each with its wind, and its rain when there is some. */
function hoursHtml(home: Home, hourly: ForecastEntry[], units: WeatherUnits) {
  const winds = windsHtml(hourly, units);
  return hourly.map(({ datetime, condition, temperature, precipitation }, i) => [
    `<div class="wx-h"><span>${esc(hourText(datetime, home))}</span>${haIcon(weatherIcon(condition ?? ''))}<b>${degrees(temperature)}</b>`,
    `${winds[i]}<i>${rainText(precipitation, units.precipitation_unit)}</i></div>`,
  ].join('')).join('');
}

/** The next days, each with a bar from its lowest to its highest temperature, on a scale they share, and its wind. */
function daysHtml(home: Home, daily: ForecastEntry[], units: WeatherUnits) {
  const winds = windsHtml(daily, units);
  const days = daily.map(({ datetime, condition, templow, temperature }) =>
    ({ datetime, condition, low: Number.isFinite(templow) ? templow : temperature, high: temperature }));
  const lowest = Math.min(...days.map(({ low }) => Number(low)));
  const highest = Math.max(...days.map(({ high }) => Number(high)));
  const share = (span: number) => ((span / (highest - lowest || 1)) * 100).toFixed(0);
  const name = (when: string | number) => dateText(when, home, { weekday: 'short', day: 'numeric' });
  return days.map(({ datetime, condition, low, high }, i) => {
    const day = name(datetime) === name(Date.now()) ? say('Today') : dateText(datetime, home, { weekday: 'short' });
    return [
      `<div class="wx-d"><span>${esc(day)}</span>${haIcon(weatherIcon(condition ?? ''))}<span class="wx-lo">${degrees(low)}</span>`,
      `<span class="wx-bar"><i style="left:${share(Number(low) - lowest)}%;right:${share(highest - Number(high))}%"></i></span>`,
      `<span class="wx-hi">${degrees(high)}</span>${winds[i]}</div>`,
    ].join('');
  }).join('');
}

/** Weather: now (the home's own thermometer), the next 8 hours and the next 5 days. A tap on the top row opens its details. */
export function weatherCardHtml(hass: HassStates | undefined, home: Home, hourly: ForecastEntry[], daily: ForecastEntry[]) {
  const { state = '', attributes: a = {} } = stateObj(hass, home.weather) ?? {};
  const facts = [
    windText(a, a),
    Number.isFinite(a.humidity) && say('{n}% humidity', { n: Math.round(Number(a.humidity)) }),
  ].filter(Boolean).join(' · ');
  const next = hourly.filter(({ datetime }) => Date.parse(datetime) > Date.now() - 1800e3).slice(0, 8);
  const hours = hoursHtml(home, next, a);
  const days = daysHtml(home, daily.slice(0, 5), a);
  return [
    `<div class="wx-now" data-more="${esc(home.weather)}">${haIcon(weatherIcon(state))}`,
    `<div class="wx-t">${degrees(outsideReading(hass, home).temp)}</div>`,
    `<div class="rc-grow"><div class="wx-c">${esc(weatherName(state))}</div><div class="rc-s">${esc(facts)}</div></div></div>`,
    hours && `<div class="wx-hrs">${hours}</div>`,
    days && `<div class="wx-days">${days}</div>`,
  ].join('');
}

/** What waits for a second tap when a robot is to clean everywhere: this and its ID. */
export const EVERYWHERE = 'everywhere ';

/** A button per robot: "Vacuum everywhere", or "Send vacuum home" while it cleans. `armed` waits for a second tap. */
export function vacuumsHtml(hass: HassStates | undefined, home: Home, pressed: (vacuum: Vacuum) => string, armed: string | null) {
  const vacuums = devicesOf(home, 'vacuum');
  const several = vacuums.length > 1;
  return vacuums.map((vacuum) => {
    const { cleaning, battery, text } = readVacuum(hass, vacuum);
    const { name } = vacuum;
    const [look, to, hint, title, icon] = cleaning
      ? [' go', 'home', say('Send the vacuum home'), several ? say('Send {name} home', { name }) : say('Send vacuum home'), 'mdi:home-import-outline']
      : armed === EVERYWHERE + vacuum.id ? [' warn', 'all', say('Clean everywhere'), say('Tap again'), 'mdi:play']
        : ['', 'all', say('Clean everywhere'), several ? say('{name} everywhere', { name }) : say('Vacuum everywhere'), 'mdi:play'];
    const status = (pressed(vacuum) || text) + (battery == null ? '' : ` · ${Math.round(battery)}%`);
    return [
      `<button class="pb rc-vb${look}" data-vac="${to}" data-robot="${esc(vacuum.id)}" aria-label="${hint}">`,
      `<span class="rc-vi">${haIcon('mdi:robot-vacuum')}</span>`,
      `<span class="rc-grow"><span class="rc-vt">${esc(title)}</span><span class="rc-vs">${esc(status)}</span></span>`,
      `<ha-icon class="rc-vc" icon="${icon}"></ha-icon></button>`,
    ].join('');
  }).join('');
}

/** The home's buttons. A script that is running lights its button; `armed` waits for a second tap. */
export const actionsHtml = (hass: HassStates | undefined, home: Home, armed: string | null) =>
  actionsOn(home, 'map').map(({ run, name, short = name, icon = 'mdi:gesture-tap-button' }) => {
    const look = `${stateOf(hass, run) === 'on' ? ' run' : ''}${armed === run ? ' arm' : ''}`;
    return `<button class="abtn${look}" data-action="${esc(run)}">${haIcon(icon)}${armed === run ? say('Tap again') : esc(short)}</button>`;
  }).join('');
