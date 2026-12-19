// The header's words: things that need a look (alerts), and one line about what matters right now.
// Also the bathroom's humidity, for the shower steam.

import { outsideReading } from '../../shared/outside.ts';
import { numberOf, stateOf } from '../../shared/ha.ts';
import { WASHER, readWasher, secondsLeft, timeLeft } from '../../shared/washer.js';
import { weatherName } from '../../shared/weather.js';
import { HOT_TUB_POWER, VACUUM_ROOM } from './config.js';
import { inPolygon } from './geometry.ts';
import { vacuumBusy } from '../../shared/vacuum.ts';

/**
 * Things that need a look, worst first: { sev 1–3, t (text), and what a tap opens: more (entity),
 * room (index) or wash }.
 */
export function alerts(hass, c) {
  const out = [];
  const now = Date.now();
  const on = (id) => id && stateOf(hass, id) === 'on';
  if (on(c.smoke)) out.push({ sev: 3, t: 'Smoke detected', more: c.smoke });
  if (on(c.door)) out.push({ sev: 2, t: `${c.labels?.entry || 'Front door'} open`, more: c.door });
  if (c.smoke && !['on', 'off'].includes(stateOf(hass, c.smoke))) out.push({ sev: 2, t: 'Smoke detector offline', more: c.smoke });
  if (c.door && !['on', 'off'].includes(stateOf(hass, c.door))) out.push({ sev: 2, t: 'Door sensor offline', more: c.door });
  if (c.outside_temp && outsideReading(hass, c).fallback) out.push({ sev: 2, t: `${c.labels?.outside || 'Outside'} temperature not reporting`, more: c.outside_temp });
  c.rooms.forEach((r, ri) => {
    const s = r.climate && hass.states[r.climate];
    if (!s) return;
    const a = s.attributes || {};
    const ss = a.specific_states || {};
    const lt = Date.parse(ss.last_temperature_datetime || '');
    // say which device is quiet: rooms without their own sensor read the temperature from the radiator valve
    if ((ss.unavailable_underlying_entities || []).length) out.push({ sev: 2, t: `${r.name} radiator offline`, room: ri });
    else if (s.state === 'unavailable') out.push({ sev: 2, t: `${r.name} thermostat offline`, room: ri });
    else if (Number.isFinite(lt) && now - lt > 6 * 3600e3)
      out.push({ sev: 2, t: `${r.name} ${r.temp ? 'temperature sensor' : 'radiator'} not responding for ${Math.floor((now - lt) / 3600e3)} h`, room: ri });
    else if ((a.safety_manager || {}).safety_state === 'on') out.push({ sev: 2, t: `${r.name} heating in safety mode`, room: ri });
  });
  if (c.vacuum && stateOf(hass, c.vacuum) === 'error') out.push({ sev: 2, t: 'Vacuum needs help', more: c.vacuum });
  if (on(c.laundry)) out.push({ sev: 1, t: 'Laundry waiting', wash: true });
  return out.sort((x, y) => y.sev - x.sev);
}

/**
 * The bathroom's humidity for the shower steam (shower.js): `here` the bathroom's, `rest` the average of the
 * other indoor rooms (null when unknown), `at` when the bathroom's reading was taken (ms).
 */
export function bathroomHumidity(hass, rooms) {
  const bath = rooms.find((r) => r.shower);
  const here = bath && bath.humidity ? numberOf(hass, bath.humidity) : null;
  const rest = rooms
    .filter((r) => r.humidity && r !== bath && !r.outdoor)
    .map((r) => numberOf(hass, r.humidity))
    .filter((v) => v != null);
  const s = bath && bath.humidity && hass && hass.states ? hass.states[bath.humidity] : null;
  const at = s ? Date.parse(s.last_updated || s.last_changed) : NaN;
  return {
    id: bath && bath.humidity,
    here,
    rest: rest.length ? rest.reduce((a, b) => a + b, 0) / rest.length : null,
    at: Number.isFinite(at) ? at : Date.now(),
  };
}

/** The room the vacuum is in: from its point on the plan, else from its own room sensor. */
export function vacuumRoom(hass, c, point) {
  if (point) for (const r of c.rooms) if (inPolygon(point, r.poly || [])) return r.name;
  const n = stateOf(hass, VACUUM_ROOM);
  return n && !/unknown|unavailable/.test(n) ? n : '';
}

/** The hour now (0–23) in the house's time zone. */
export function houseHour(timeZone) {
  try {
    return +new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone });
  } catch (e) {
    return new Date().getHours();
  }
}

export const greeting = (hour) => (hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');

/** "12 min", "1 h 5 min". */
const duration = (ms) => {
  const m = Math.max(1, Math.round(ms / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
};

/**
 * The header line: the one most useful thing right now, in this order: a problem, something going on
 * (vacuum, washer, hot tub), rain, snow or wind in the next 12 hours, sunset or sunrise within the
 * hour, late lights, the morning weather, else all quiet. Returns { text, outside } (outside: "-2°").
 * x: { hour, alerts, lights (number on), forecast (hourly), vacuumPoint }
 */
export function summaryLine(hass, c, x) {
  const now = Date.now();
  const greet = greeting(x.hour);
  const st = (id) => (id && hass.states[id] ? String(hass.states[id].state) : '');
  const num = (id) => {
    const v = parseFloat(st(id));
    return Number.isFinite(v) ? v : null;
  };
  const wx = hass.states[c.weather];
  const wa = (wx && wx.attributes) || {};
  const { temp: ot, fallback } = outsideReading(hass, c);
  const outside = ot != null ? `${Math.round(ot) === 0 ? 0 : Math.round(ot)}°${fallback ? ' forecast' : ''}` : '';
  const say = (text) => ({ text, outside });
  const at = (t) => {
    try {
      return new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: c.time_zone });
    } catch (e) {
      return '';
    }
  };
  // 1. problems
  const al = x.alerts;
  if (al.length) {
    let t = al[0].t;
    if (/door open/i.test(t) && outside) t += `, ${outside} outside`;
    return say(`${t}${al.length > 1 ? ` (+${al.length - 1} more)` : ''}.`);
  }
  // 2. things happening
  const vac = st(c.vacuum);
  if (vacuumBusy(vac, st(c.vacuum_status))) {
    const room = vacuumRoom(hass, c, x.vacuumPoint);
    return say(`Vacuum is cleaning${room ? ` the ${room.toLowerCase()}` : ''}.`);
  }
  if (vac === 'returning') return say('Vacuum is heading home.');
  const washer = readWasher(hass, { ...WASHER, op: c.washer });
  if (washer.run) {
    const left = timeLeft(secondsLeft(hass, c.washer_left));
    return say(left ? `Washer running, ${left} left.` : 'Washer running.');
  }
  if (washer.finished) {
    const lc = Date.parse((hass.states[c.washer] || {}).last_changed);
    return say(Number.isFinite(lc) ? `Washer done ${duration(now - lc)} ago.` : 'Washer done.');
  }
  const tubPower = num(c.hot_tub_power || HOT_TUB_POWER);
  if (st(c.hot_tub) === 'on' && tubPower != null && tubPower > c.hot_tub_threshold) return say('Hot tub is heating.');
  // 3. heads-ups from the hourly forecast, next 12 h
  const fc = x.forecast.filter((f) => {
    const t = Date.parse(f.datetime);
    return t > now - 1800e3 && t < now + 12 * 3600e3;
  });
  const wetWord = (cd) => /rain|pour|snow|hail/.test(cd || '');
  const wet = (f) => wetWord(f.condition) || (f.precipitation || 0) >= 0.3;
  const kind = (cd) => (/snowy-rainy/.test(cd || '') ? 'Sleet' : /snow/.test(cd || '') ? 'Snow' : 'Rain');
  if (fc.length) {
    if (wetWord(wx && wx.state)) {
      const f = fc.find((h) => Date.parse(h.datetime) > now && !wet(h));
      if (f) return say(`${kind(wx.state)} until ${at(f.datetime)}.`);
    } else {
      const f = fc.find((h) => Date.parse(h.datetime) > now && wet(h));
      if (f) return say(`${greet}. ${kind(f.condition)} from ${at(f.datetime)}.`);
    }
    const unit = wa.wind_speed_unit || 'm/s';
    const toMs = unit === 'km/h' ? 1 / 3.6 : unit === 'mph' ? 0.447 : unit === 'kn' ? 0.514 : 1;
    let windiest = null;
    fc.forEach((h) => {
      if (Number.isFinite(h.wind_speed) && (!windiest || h.wind_speed > windiest.wind_speed)) windiest = h;
    });
    if (windiest && windiest.wind_speed * toMs >= 15) return say(`Strong wind ahead, ${Math.round(windiest.wind_speed * toMs)} m/s around ${at(windiest.datetime)}.`);
  }
  // 4. time of day
  const sun = (hass.states[c.sun] || {}).attributes || {};
  const sets = Date.parse(sun.next_setting);
  const rises = Date.parse(sun.next_rising);
  if (Number.isFinite(sets) && sets > now && sets - now < 3600e3) return say(`Sunset in ${duration(sets - now)}.`);
  if (Number.isFinite(rises) && rises > now && rises - now < 3600e3) return say(`Sunrise in ${duration(rises - now)}.`);
  if ((x.hour >= 23 || x.hour < 5) && x.lights >= 3) return say(`Late. ${x.lights} lights still on.`);
  if (x.hour >= 5 && x.hour < 12 && wx) return say(`Good morning. ${outside ? `${outside} and ` : ''}${weatherName(String(wx.state)).toLowerCase()}.`);
  // 5. nothing going on
  return say(`${greet}. All quiet.`);
}
