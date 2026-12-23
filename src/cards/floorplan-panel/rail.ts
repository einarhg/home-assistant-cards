// The side panel's own cards as HTML: weather, a button per robot vacuum, and the home's buttons. The music card is the
// shared player (features/music/). The panel redraws each only when its HTML changes.

import { stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { esc } from '../../core/text.ts';
import { readVacuum } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { weatherIcon, weatherName } from '../../devices/weather.ts';
import type { ForecastEntry } from '../../devices/weather.ts';
import { actionsOn, devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { outsideReading } from '../../home/rooms.ts';

const WIND_DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** Weather: now (our own thermometer's temperature), the next 8 hours and the next 5 days. Tap the top row for HA's weather details. */
export function weatherCardHtml(hass: HassStates | undefined, home: Home, hourly: ForecastEntry[], daily: ForecastEntry[]) {
  const wxs = stateObj(hass, home.weather);
  const wa = (wxs && wxs.attributes) || {};
  const wc = wxs ? String(wxs.state) : '';
  const tf = (d: string | number, o: Intl.DateTimeFormatOptions) => {
    try {
      return new Date(d).toLocaleString('en-GB', Object.assign({ timeZone: home.timeZone }, o));
    } catch (e) {
      return '';
    }
  };
  const dg = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? `${Math.round(v) === 0 ? 0 : Math.round(v)}°` : '–');
  const fcH = hourly.filter((f) => Date.parse(f.datetime) > Date.now() - 1800e3).slice(0, 8);
  const fcD = daily.slice(0, 5);
  const wbr = Number.isFinite(wa.wind_bearing) ? WIND_DIRECTIONS[Math.round(Number(wa.wind_bearing) / 45) % 8] : '';
  const hrs = fcH
    .map(
      (f) =>
        `<div class="wx-h"><span>${esc(tf(f.datetime, { hour: '2-digit' }))}</span><ha-icon icon="${weatherIcon(f.condition ?? '')}"></ha-icon><b>${dg(f.temperature)}</b><i>${(f.precipitation || 0) >= 0.1 ? Math.round(Number(f.precipitation) * 10) / 10 : ''}</i></div>`,
    )
    .join('');
  let lo = Infinity;
  let hi = -Infinity;
  fcD.forEach((f) => {
    const l = Number.isFinite(f.templow) ? f.templow : f.temperature;
    lo = Math.min(lo, Number(l));
    hi = Math.max(hi, Number(f.temperature));
  });
  const sp = hi - lo || 1;
  const today = tf(Date.now(), { weekday: 'short', day: 'numeric' });
  const days = fcD
    .map((f) => {
      const l = Number.isFinite(f.templow) ? f.templow : f.temperature;
      const nm = tf(f.datetime, { weekday: 'short', day: 'numeric' }) === today ? 'Today' : tf(f.datetime, { weekday: 'short' });
      return `<div class="wx-d"><span>${esc(nm)}</span><ha-icon icon="${weatherIcon(f.condition ?? '')}"></ha-icon><span class="wx-lo">${dg(l)}</span><span class="wx-bar"><i style="left:${(((Number(l) - lo) / sp) * 100).toFixed(0)}%;right:${(((hi - Number(f.temperature)) / sp) * 100).toFixed(0)}%"></i></span><span class="wx-hi">${dg(f.temperature)}</span></div>`;
    })
    .join('');
  const wind = Number.isFinite(wa.wind_speed) ? `Wind ${Math.round(Number(wa.wind_speed))} ${wa.wind_speed_unit || 'm/s'}${wbr ? ` ${wbr}` : ''}` : '';
  return `<div class="wx-now" data-more="${esc(home.weather)}"><ha-icon icon="${weatherIcon(wc)}"></ha-icon><div class="wx-t">${dg(outsideReading(hass, home).temp)}</div><div class="rc-grow"><div class="wx-c">${esc(weatherName(wc))}</div><div class="rc-s">${esc([wind, Number.isFinite(wa.humidity) ? `${Math.round(Number(wa.humidity))}% humidity` : ''].filter(Boolean).join(' · '))}</div></div></div>${hrs ? `<div class="wx-hrs">${hrs}</div>` : ''}${days ? `<div class="wx-days">${days}</div>` : ''}`;
}

/** A button per robot: "Vacuum everywhere", or "Send vacuum home" while it cleans. */
export const vacuumsHtml = (hass: HassStates | undefined, home: Home, pressed: (vacuum: Vacuum) => string) => devicesOf(home, 'vacuum').map((vacuum, _, all) => {
  const v = readVacuum(hass, vacuum);
  const name = all.length > 1 ? vacuum.name : 'Vacuum';
  return `<button class="pb rc-vb${v.cleaning ? ' go' : ''}" data-vac="${v.cleaning ? 'home' : 'all'}" data-robot="${esc(vacuum.id)}" aria-label="${v.cleaning ? 'Send the vacuum home' : 'Clean everywhere'}"><span class="rc-vi"><ha-icon icon="mdi:robot-vacuum"></ha-icon></span><span class="rc-grow"><span class="rc-vt">${v.cleaning ? `Send ${esc(all.length > 1 ? name : 'vacuum')} home` : `${esc(name)} everywhere`}</span><span class="rc-vs">${esc((pressed(vacuum) || v.text) + (v.battery != null ? ` · ${Math.round(v.battery)}%` : ''))}</span></span><ha-icon class="rc-vc" icon="${v.cleaning ? 'mdi:home-import-outline' : 'mdi:play'}"></ha-icon></button>`;
}).join('');

/** The home's buttons. A script that is running lights its button; `armed` waits for a second tap. */
export const actionsHtml = (hass: HassStates | undefined, home: Home, armed: string | null) => actionsOn(home, 'map').map(({ run, name, short = name, icon = 'mdi:gesture-tap-button' }) =>
  `<button class="abtn${stateOf(hass, run) === 'on' ? ' run' : ''}${armed === run ? ' arm' : ''}" data-action="${esc(run)}"><ha-icon icon="${esc(icon)}"></ha-icon>${armed === run ? 'Tap again' : esc(short)}</button>`).join('');
