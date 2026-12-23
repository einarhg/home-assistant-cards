// One line about what matters in the home right now.

import { stateObj } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { greeting } from '../../core/time.ts';
import { readAppliance, timeLeft } from '../../devices/appliance/index.ts';
import { readHeater } from '../../devices/heater.ts';
import { readVacuum } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { outsideReading } from '../../home/rooms.ts';
import { weatherName } from '../../devices/weather.ts';
import type { ForecastEntry } from '../../devices/weather.ts';
import type { Warning } from './warnings.ts';

/** "12 min", "1 h 5 min". */
const duration = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
};

/**
 * The one most useful thing right now, in this order: a problem, something going on (vacuum, appliances, heater), rain,
 * snow or wind in the next 12 hours, sunset or sunrise within the hour, late lights, the morning weather, else all
 * quiet. Returns { text, outside } (outside: "-2°").
 */
export function summaryLine(hass: HassStates | undefined, home: Home, x: {
  hour: number;
  warnings: Warning[];
  /** Lamps on. */
  lights: number;
  /** Hour by hour. */
  forecast: ForecastEntry[];
  /** The room a robot is in, or ''. */
  roomOf(vacuum: Vacuum): string;
}) {
  const now = Date.now();
  const greet = greeting(x.hour);
  const wx = stateObj(hass, home.weather);
  const wa = (wx && wx.attributes) || {};
  const { temp: ot, fallback } = outsideReading(hass, home);
  const outside = ot != null ? `${Math.round(ot) === 0 ? 0 : Math.round(ot)}°${fallback ? ' forecast' : ''}` : '';
  const say = (text: string) => ({ text, outside });
  const at = (t: string) => {
    try {
      return new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: home.timeZone });
    } catch (e) {
      return '';
    }
  };
  // 1. problems
  const [worst, ...others] = x.warnings;
  if (worst) {
    const cold = / open$/.test(worst.text) && outside ? `, ${outside} outside` : '';
    return say(`${worst.text}${cold}${others.length ? ` (+${others.length} more)` : ''}.`);
  }
  // 2. things happening
  const vacuums = devicesOf(home, 'vacuum');
  for (const vacuum of vacuums) {
    const v = readVacuum(hass, vacuum);
    const who = vacuums.length > 1 ? vacuum.name : 'Vacuum';
    const room = x.roomOf(vacuum);
    if (v.cleaning) return say(`${who} is cleaning${room ? ` the ${room.toLowerCase()}` : ''}.`);
    if (v.returning) return say(`${who} is heading home.`);
  }
  for (const appliance of devicesOf(home, 'appliance')) {
    const state = readAppliance(hass, appliance);
    if (state.running) {
      const left = timeLeft(state.secondsLeft);
      return say(left ? `${appliance.name} running, ${left} left.` : `${appliance.name} running.`);
    }
    if (state.finished) {
      const since = Date.parse(stateObj(hass, appliance.entity)?.last_changed || '');
      return say(Number.isFinite(since) ? `${appliance.name} done ${duration(now - since)} ago.` : `${appliance.name} done.`);
    }
  }
  const heating = devicesOf(home, 'heater').find((heater) => readHeater(hass, heater).heating);
  if (heating) return say(`${heating.name} is heating.`);
  // 3. heads-ups from the hourly forecast, next 12 h
  const fc = x.forecast.filter((f) => {
    const t = Date.parse(f.datetime);
    return t > now - 1800e3 && t < now + 12 * 3600e3;
  });
  const wetWord = (cd?: string | null) => /rain|pour|snow|hail/.test(cd || '');
  const wet = (f: ForecastEntry) => wetWord(f.condition) || (f.precipitation || 0) >= 0.3;
  const kind = (cd?: string | null) => (/snowy-rainy/.test(cd || '') ? 'Sleet' : /snow/.test(cd || '') ? 'Snow' : 'Rain');
  if (fc.length) {
    if (wx && wetWord(wx.state)) {
      const f = fc.find((h) => Date.parse(h.datetime) > now && !wet(h));
      if (f) return say(`${kind(wx.state)} until ${at(f.datetime)}.`);
    } else {
      const f = fc.find((h) => Date.parse(h.datetime) > now && wet(h));
      if (f) return say(`${greet}. ${kind(f.condition)} from ${at(f.datetime)}.`);
    }
    const unit = wa.wind_speed_unit || 'm/s';
    const toMs = unit === 'km/h' ? 1 / 3.6 : unit === 'mph' ? 0.447 : unit === 'kn' ? 0.514 : 1;
    let windiest: (ForecastEntry & { wind_speed: number }) | undefined;
    for (const h of fc) {
      const speed = h.wind_speed;
      if (speed != null && Number.isFinite(speed) && (!windiest || speed > windiest.wind_speed)) windiest = { ...h, wind_speed: speed };
    }
    if (windiest && windiest.wind_speed * toMs >= 15) return say(`Strong wind ahead, ${Math.round(windiest.wind_speed * toMs)} m/s around ${at(windiest.datetime)}.`);
  }
  // 4. time of day
  const sun = stateObj(hass, home.sun)?.attributes || {};
  const sets = Date.parse(String(sun.next_setting));
  const rises = Date.parse(String(sun.next_rising));
  if (Number.isFinite(sets) && sets > now && sets - now < 3600e3) return say(`Sunset in ${duration(sets - now)}.`);
  if (Number.isFinite(rises) && rises > now && rises - now < 3600e3) return say(`Sunrise in ${duration(rises - now)}.`);
  if ((x.hour >= 23 || x.hour < 5) && x.lights >= 3) return say(`Late. ${x.lights} lights still on.`);
  if (x.hour >= 5 && x.hour < 12 && wx) return say(`Good morning. ${outside ? `${outside} and ` : ''}${weatherName(String(wx.state)).toLowerCase()}.`);
  // 5. nothing going on
  return say(`${greet}. All quiet.`);
}
