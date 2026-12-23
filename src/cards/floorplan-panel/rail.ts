import type { HassStates } from '../../core/ha.ts';
import { stateObj } from '../../core/ha.ts';
import type { MapConfig } from './config.ts';
import type { ForecastEntry } from '../../features/weather/weather.ts';
// The side panel's own cards as HTML: weather, the vacuum button and three more. The music card is the shared
// player (music.ts).
// The card puts each into the panel and redraws it only when its HTML changes.

import { stateOf } from '../../core/ha.ts';
import { outsideReading } from '../../features/weather/outside.ts';
import { humanize, esc } from '../../core/text.ts';
import { weatherIcon, weatherName } from '../../features/weather/weather.ts';
import { vacuumBusy } from '../../devices/vacuum/vacuum.ts';
import { vacuumJob } from './vacuum.ts';

const WIND_DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** Weather: now (our own thermometer's temperature), the next 8 hours and the next 5 days. Tap the top row for HA's weather details. */
export function weatherCardHtml(hass: HassStates | undefined, c: MapConfig, hourly: ForecastEntry[], daily: ForecastEntry[]) {
  const wxs = stateObj(hass, c.weather);
  const wa = (wxs && wxs.attributes) || {};
  const wc = wxs ? String(wxs.state) : '';
  const tf = (d: string | number, o: Intl.DateTimeFormatOptions) => {
    try {
      return new Date(d).toLocaleString('en-GB', Object.assign({ timeZone: c.time_zone }, o));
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
  return `<div class="wx-now" data-more="${esc(c.weather)}"><ha-icon icon="${weatherIcon(wc)}"></ha-icon><div class="wx-t">${dg(outsideReading(hass, c).temp)}</div><div class="rc-grow"><div class="wx-c">${esc(weatherName(wc))}</div><div class="rc-s">${esc([wind, Number.isFinite(wa.humidity) ? `${Math.round(Number(wa.humidity))}% humidity` : ''].filter(Boolean).join(' · '))}</div></div></div>${hrs ? `<div class="wx-hrs">${hrs}</div>` : ''}${days ? `<div class="wx-days">${days}</div>` : ''}`;
}

/** Vacuum: one button, "Vacuum everywhere", or "Send vacuum home" while it cleans. */
export function vacuumCardHtml(hass: HassStates | undefined, c: MapConfig, pending: string) {
  const vs = stateOf(hass, c.vacuum_status);
  const battery = parseFloat(stateOf(hass, c.vacuum_battery));
  const busy = vacuumBusy(stateOf(hass, c.vacuum), vs);
  return `<button class="pb rc-vb${busy ? ' go' : ''}" data-vac="${busy ? 'home' : 'all'}" aria-label="${busy ? 'Send the vacuum home' : 'Clean everywhere'}"><span class="rc-vi"><ha-icon icon="mdi:robot-vacuum"></ha-icon></span><span class="rc-grow"><span class="rc-vt">${busy ? 'Send vacuum home' : 'Vacuum everywhere'}</span><span class="rc-vs">${esc((pending || vacuumJob(hass, c, vs) || humanize(vs)) + (Number.isFinite(battery) ? ` · ${Math.round(battery)}%` : ''))}</span></span><ha-icon class="rc-vc" icon="${busy ? 'mdi:home-import-outline' : 'mdi:play'}"></ha-icon></button>`;
}

/** Goodnight, every light off, and the downstairs door. A script that is running lights its button. */
export function actionsHtml(hass: HassStates | undefined, c: MapConfig) {
  const script = (id: string | undefined, name: string, icon: string) => id
    ? `<button class="abtn${stateOf(hass, id) === 'on' ? ' run' : ''}" data-script="${esc(id)}"><ha-icon icon="mdi:${icon}"></ha-icon>${esc(name)}</button>` : '';
  return script(c.goodnight, c.labels.night, 'weather-night')
    + (c.rooms.some((r) => r.fixtures.length) ? '<button class="abtn" data-aoff><ha-icon icon="mdi:power"></ha-icon>All off</button>' : '')
    + script(c.downstairs, 'Downstairs', 'door-open');
}
