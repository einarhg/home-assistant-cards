import type { HassStates } from '../../shared/ha.ts';
import type { ThermostatTargets } from '../../shared/dial.ts';
import type { HistoryResult } from '../../shared/history.ts';
import type { PlayerHass } from '../../shared/music/model.ts';
import type { clock as readClock } from '../../shared/time.ts';
import type { ForecastEntry } from '../../shared/weather.ts';
import type { OverviewConfig } from './config.ts';
import type { readHealth } from './model.ts';
import { findings } from '../../shared/health.ts';

type States = HassStates | undefined;
// HTML for each section of the page. Pure functions: data in, HTML string out.
// Controls carry data-a="<action>" (handled in index.ts) and data-e="<entity>" where needed.

import { freshNumber, outsideReading } from '../../shared/outside.ts';
import { attrOf, isMissing, numberOf, stateObj, stateOf } from '../../shared/ha.ts';
import { dialSvg, readThermostat } from '../../shared/dial.ts';
import { readRoom } from '../../shared/house.ts';
import { playerHtml } from '../../shared/music.ts';
import { oneDecimal } from '../../shared/num.ts';
import { u } from '../../shared/styles.ts';
import { cap, esc } from '../../shared/text.ts';
import { readVacuum, robotBody } from '../../shared/vacuum.ts';
import { opCode, secondsLeft, timeLeft } from '../../shared/washer.ts';
import { weatherIcon, weatherName } from '../../shared/weather.ts';

/** Red banner while the smoke detector goes off. */
export const alertSection = (hass: States, c: OverviewConfig) =>
  stateOf(hass, c.smoke) === 'on' ? '<div class="smoke"><ha-icon icon="mdi:fire-alert"></ha-icon><b>Smoke detected</b></div>' : '';

/** Greeting, clock and date; weather now; chips for lights, door, washer, who is home, guest mode. x: { clock, lights } */
export function headSection(hass: States, c: OverviewConfig, x: { clock: ReturnType<typeof readClock>; lights: number }) {
  const { clock, lights } = x;
  const greeting = clock.hour < 5 ? 'Good night' : clock.hour < 12 ? 'Good morning' : clock.hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = String(attrOf(hass, c.person, 'friendly_name') || '').split(' ')[0];
  const weather = stateOf(hass, c.weather);
  const { temp, humidity, fallback, humidityFallback } = outsideReading(hass, c);
  const chip = (icon: string, text: string, cls: string, action?: string) => `<div class="chip ${cls || ''}" ${action ? `data-a="${action}"` : ''}><ha-icon icon="${icon}"></ha-icon>${esc(text)}</div>`;

  const chips = [chip(lights ? 'mdi:lightbulb-on' : 'mdi:lightbulb-outline', lights + (lights === 1 ? ' light on' : ' lights on'), '')];
  const lock = stateOf(hass, c.lock);
  if (lock === 'unlocked') chips.push(chip('mdi:lock-open-variant', 'Door unlocked · tap to lock', 'warn', 'lock'));
  else if (lock === 'locked') chips.push(chip('mdi:lock', 'Door locked · tap to unlock', '', 'unlock'));
  else if (lock === 'jammed') chips.push(`<div class="chip warn" data-a="info" data-e="${esc(c.lock)}"><ha-icon icon="mdi:lock-alert"></ha-icon>Lock jammed</div>`);
  else if (!isMissing(lock)) chips.push(chip('mdi:lock-clock', cap(lock) + '…', ''));
  if (stateOf(hass, c.door) === 'on') chips.push(chip('mdi:door-open', c.labels.entry + ' open', 'warn'));

  const op = opCode(hass, c.washer.op);
  const left = timeLeft(secondsLeft(hass, c.washer.remaining));
  if (op === 'run') chips.push(chip('mdi:washing-machine', left ? `Washing · ${left} left` : 'Washing', 'live'));
  else if (op === 'pause') chips.push(chip('mdi:pause-circle', 'Washer paused', ''));
  else if (op === 'error' || op === 'actionrequired') chips.push(chip('mdi:alert', op === 'error' ? 'Washer error' : 'Washer needs you', 'warn'));
  else if (stateOf(hass, c.laundry) === 'on') chips.push(chip('mdi:basket-unfill', 'Laundry waiting · tap when emptied', 'warn', 'emptied'));
  else if (op === 'finished') chips.push(chip('mdi:check-circle', 'Wash done', 'good'));

  const person = stateOf(hass, c.person);
  if (!isMissing(person)) chips.push(chip('mdi:account', person === 'home' ? 'Home' : person === 'not_home' ? 'Away' : cap(person), person === 'home' ? 'good' : ''));
  if (c.guest) chips.push(
    stateOf(hass, c.guest) === 'on' ? chip('mdi:account-group', 'Guest mode on', 'live', 'guest') : chip('mdi:account-group-outline', 'Guest mode off', '', 'guest'),
  );

  if (!c.weather && !c.outside_temp) return `<div><div class="h1">${esc(clock.time)}</div><div class="h2">${esc(clock.date)}</div></div><div class="chips">${chips.join('')}</div>`;
  return `<div><div class="h1">${esc(clock.time)}</div><div class="h2">${esc(clock.date)}</div></div><div class="hsep"></div><div class="sum"${c.weather ? ` data-a="info" data-e="${esc(c.weather)}"` : ''}><div class="s1">${esc(greeting)}${firstName ? ', ' + esc(firstName) : ''}</div><div class="s2"><ha-icon icon="${weatherIcon(weather)}"></ha-icon>${temp != null && Number.isFinite(temp) ? Math.round(temp) : '–'}°${fallback && temp != null ? ' forecast' : ''} · ${esc(weatherName(weather))}${humidity != null ? ' · ' + Math.round(Number(humidity)) + '% humidity' + (humidityFallback ? ' (forecast)' : '') : ''}</div></div> <div class="chips">${chips.join('')}</div>`;
}

/** One thermostat dial. `target` overrides the thermostat's target (one just set, not yet confirmed). */
function dial(hass: States, room: OverviewConfig['climates'][number], target: number | null) {
  const t = readThermostat(hass, room.entity, target);
  return `<div class="dc ${t.off ? 'off' : ''}"><div class="dn" data-a="info" data-e="${esc(room.entity)}">${esc(room.name)}</div><div class="dial">${dialSvg(t, room.entity)}</div><div class="dctl"><button class="rb" data-a="tstep" data-e="${esc(room.entity)}" data-d="-1" aria-label="Lower">−</button><button class="rb" data-a="tstep" data-e="${esc(room.entity)}" data-d="1" aria-label="Raise">+</button></div></div>`;
}

/** Thermostat dials. `targets`: entity → target just set. */
export const climateSection = (hass: States, c: OverviewConfig, targets: ThermostatTargets) =>
  `<div class="ttl"><span><ha-icon icon="mdi:thermostat"></ha-icon>Climate</span><span>drag a ring to set</span></div><div class="dials">${c.climates.map((room) => dial(hass, room, room.entity ? targets.get(room.entity) : null)).join('')}</div>`;

/** Room tiles: tap to toggle the light. */
export function roomsSection(hass: States, c: OverviewConfig) {
  const tiles = c.rooms
    .map((room) => {
      const r = readRoom(hass, room);
      const bulb = `<svg viewBox="0 0 64 64" class="bulb">${r.on ? `<circle cx="32" cy="27" r="27" fill="${r.glow}" opacity="${(0.18 + 0.22 * r.level).toFixed(2)}"/>` : ''}<path d="M32 6 C20 6 12 15 12 26 c0 7 4 11 8 15 c2 2 3 4 3 7 h18 c0 -3 1 -5 3 -7 c4 -4 8 -8 8 -15 C52 15 44 6 32 6z" fill="${r.on ? r.glow : 'none'}" ${r.on ? `style="filter:drop-shadow(0 0 6px ${r.glow})"` : ''} stroke="#fff" stroke-width="2.4" opacity="${r.on ? 1 : 0.45}"/><rect x="23" y="52" width="18" height="4" rx="2" fill="#fff" opacity=".5"/><rect x="26" y="58" width="12" height="3" rx="1.5" fill="#fff" opacity=".5"/></svg>`;
      return `<div class="rt ${r.on ? 'on' : ''}" style="--g:${r.glow}" data-a="light" data-e="${esc(room.light)}" role="button"><div class="ic"><ha-icon icon="${esc(room.icon || 'mdi:home')}"></ha-icon></div>${bulb}<div class="rn">${esc(room.name)}</div> <div class="rm">${r.temp != null ? `<span>${oneDecimal(r.temp)}°</span>` : ''}${r.humidity != null ? `<span>${Math.round(r.humidity)}%</span>` : ''}${r.bulbsOn != null ? `<span>${r.bulbsOn}/${r.bulbs} on</span>` : ''}</div></div>`;
    })
    .join('');
  return `<div class="ttl"><span><ha-icon icon="mdi:floor-plan"></ha-icon>Rooms</span><span>tap to toggle lights</span></div><div class="rooms">${tiles}</div>`;
}

/** Quick action buttons (scripts); a running script lights up. */
export function actionsSection(hass: States, c: OverviewConfig) {
  const buttons = c.actions
    .map(
      (a) =>
        `<button class="abtn ${stateOf(hass, a.script) === 'on' ? 'run' : ''}" style="--ac:${esc(a.color || '#fff')}" data-a="script" data-e="${esc(a.script)}" data-n="${esc(a.name)}"><ha-icon icon="${esc(a.icon)}"></ha-icon>${esc(a.name)}</button>`,
    )
    .join('');
  return `<div class="ttl"><span><ha-icon icon="mdi:gesture-tap-button"></ha-icon>Quick actions</span></div><div class="grid2">${buttons}</div>`;
}

/** Robot vacuum: state, battery, this clean's area and time; start, or stop and go home. `busy`: short text after a press. */
export function vacuumSection(hass: States, c: OverviewConfig, busy: string) {
  const v = readVacuum(hass, c.vacuum, c.vacuum_status);
  const battery = numberOf(hass, c.vacuum_battery);
  const area = numberOf(hass, c.vacuum_area);
  const time = numberOf(hass, c.vacuum_time);
  const line = [];
  if (battery != null) line.push(Math.round(battery) + '% battery');
  if (v.cleaning && area != null) line.push((area / 100).toFixed(1) + ' m²');
  if (v.cleaning && time != null) line.push(Math.max(1, Math.round(time / 60)) + ' min');
  return `<div class="ttl"><span><ha-icon icon="mdi:robot-vacuum"></ha-icon>Robot vacuum</span><button class="pill sm" data-a="nav" data-p="${esc(c.vacuum_path)}">Open</button></div> <div class="vac"><svg class="bot ${v.cleaning ? 'on' : ''}" viewBox="0 0 64 64" data-a="info" data-e="${esc(c.vacuum)}"><circle cx="32" cy="34" r="30" fill="${v.color}" opacity="${v.cleaning ? '.3' : '.14'}"/>${robotBody(v.color)}</svg> <div class="vt" data-a="info" data-e="${esc(c.vacuum)}"><div class="big" style="color:${v.color}">${esc(busy || v.text)}</div><div class="sub">${esc(line.join(' · '))}</div></div> <button class="pb ${v.cleaning ? '' : 'go'}" data-a="vgo"><ha-icon icon="${v.cleaning ? 'mdi:home-import-outline' : 'mdi:play'}"></ha-icon>${v.cleaning ? 'Stop &amp; go home' : 'Start cleanup'}</button></div>`;
}

/** The living room speaker: the shared player (a card of its own). */
export const musicSection = (hass: PlayerHass | undefined, c: OverviewConfig) => playerHtml(hass, c.player);

/** Lock button, front door, smoke detector and curtains. */
export function securitySection(hass: States, c: OverviewConfig) {
  const lock = stateOf(hass, c.lock);
  const lockButton =
    lock === 'unlocked'
      ? '<button class="lockb warn" data-a="lock"><ha-icon icon="mdi:lock-open-variant"></ha-icon><div><b>Unlocked</b><span>Tap to lock</span></div></button>'
      : lock === 'locked'
        ? '<button class="lockb good" data-a="unlock"><ha-icon icon="mdi:lock"></ha-icon><div><b>Locked</b><span>Tap to unlock</span></div></button>'
        : `<button class="lockb warn" data-a="info" data-e="${esc(c.lock)}"><ha-icon icon="mdi:lock-clock"></ha-icon><div><b>${esc(cap(lock))}</b><span>Smart lock</span></div></button>`;
  const door = stateOf(hass, c.door);
  const smoke = stateOf(hass, c.smoke);
  const curtains = c.curtains
    .map((cur) => {
      const pos = attrOf(hass, cur.entity, 'current_position');
      const state = stateOf(hass, cur.entity);
      const button = (service: string, label: string, icon: string) =>
        `<button class="rb" data-a="cover" data-s="${service}" data-e="${esc(cur.entity)}" aria-label="${label}"><ha-icon icon="${icon}"></ha-icon></button>`;
      return `<div class="cur"><ha-icon icon="${state === 'closed' ? 'mdi:curtains-closed' : 'mdi:curtains'}"></ha-icon><div class="cn" data-a="info" data-e="${esc(cur.entity)}">${esc(cur.name)}<small>${pos != null ? (Number(pos) >= 99 ? 'Open' : Number(pos) <= 1 ? 'Closed' : String(pos) + '% open') : esc(cap(state))}</small></div> ${button('open_cover', 'Open', 'mdi:arrow-expand-horizontal')} ${button('stop_cover', 'Stop', 'mdi:pause')} ${button('close_cover', 'Close', 'mdi:arrow-collapse-horizontal')}</div>`;
    })
    .join('');
  const contact = c.door ? `<div class="st ${door === 'on' ? 'bad' : door === 'off' ? '' : 'warn'}" data-a="info" data-e="${esc(c.door)}"><ha-icon icon="${door === 'on' ? 'mdi:door-open' : door === 'off' ? 'mdi:door-closed' : 'mdi:help-circle'}"></ha-icon><div><b>${door === 'on' ? 'Open' : door === 'off' ? 'Closed' : 'Offline'}</b>${esc(c.labels.entry)}</div></div>` : '';
  const detector = c.smoke ? `<div class="st ${smoke === 'on' ? 'bad' : smoke === 'off' ? '' : 'warn'}" data-a="info" data-e="${esc(c.smoke)}"><ha-icon icon="${smoke === 'on' ? 'mdi:fire-alert' : 'mdi:smoke-detector-variant'}"></ha-icon><div><b>${smoke === 'on' ? 'SMOKE' : smoke === 'off' ? 'Clear' : 'Offline'}</b>Smoke</div></div>` : '';
  return `<div class="ttl"><span><ha-icon icon="mdi:shield-home"></ha-icon>Home &amp; security</span></div>${c.lock ? lockButton : ''} <div class="grid2" style="margin-top:${u(1.4)}">${contact} ${detector}</div>${curtains}`;
}

/** Weather now (outside sensor first, else the forecast entity) and the next five days. */
export function weatherSection(hass: (HassStates & { locale?: { language?: string } }) | undefined, c: OverviewConfig, forecast?: ForecastEntry[]) {
  const state = stateOf(hass, c.weather);
  const a = (stateObj(hass, c.weather) || {}).attributes || {};
  const { temp, humidity: hum, fallback, humidityFallback } = outsideReading(hass, c);
  const lang = hass?.locale?.language || 'en-GB';
  const days = (forecast || [])
    .slice(0, 5)
    .map((d) => {
      let day = '';
      try {
        day = new Intl.DateTimeFormat(lang, { weekday: 'short', timeZone: c.time_zone }).format(new Date(d.datetime));
      } catch (e) {
        day = '';
      }
      return `<div class="fd"><span>${esc(day)}</span><ha-icon icon="${weatherIcon(d.condition ?? '')}"></ha-icon><b>${d.temperature != null ? Math.round(d.temperature) + '°' : '–'}</b><i>${d.templow != null ? Math.round(d.templow) + '°' : ''}</i></div>`;
    })
    .join('');
  const details = [
    a.wind_speed != null ? `Wind ${Math.round(Number(a.wind_speed))} ${a.wind_speed_unit || 'm/s'}` : '',
    hum != null ? `Humidity ${Math.round(Number(hum))}%${humidityFallback ? ' (forecast)' : ''}` : a.humidity != null ? `Humidity ${Math.round(Number(a.humidity))}%` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return `<div class="ttl"><span><ha-icon icon="mdi:weather-partly-cloudy"></ha-icon>Weather${fallback ? ' · Balcony not reporting' : ''}</span></div> <div class="wnow" data-a="info" data-e="${esc(c.weather)}"><ha-icon icon="${weatherIcon(state)}"></ha-icon><div><b>${temp != null ? oneDecimal(temp) : a.temperature != null ? oneDecimal(parseFloat(String(a.temperature))) : '–'}°</b><span>${esc(weatherName(state))} ${fallback && temp != null ? 'forecast' : 'outside'}</span><small>${esc(details)}</small></div></div> ${days ? `<div class="fc">${days}</div>` : ''}`;
}

/** Home health lines. `h` from readHealth. */
export function healthSection(hass: States, c: OverviewConfig, h: ReturnType<typeof readHealth>) {
  const lock = stateOf(hass, c.lock);
  const smoke = stateOf(hass, c.smoke);
  const line = (icon: string, html: string, cls?: string) => `<div class="li ${cls || ''}"><ha-icon icon="${icon}"></ha-icon><span>${html}</span></div>`;
  const groups = c.health_path && hass ? findings(hass) : [];
  const off = groups.filter(g => g.power).length;
  const unavailable = groups.filter(g => !g.power && g.issues.some(i => i.kind === 'offline')).length;
  const detail = c.health_path ? `<button class="pill" style="min-height:44px" data-a="nav" data-p="${esc(c.health_path)}">Details ↗</button>` : '';
  const connectivity = c.health_path
    ? line('mdi:lan-disconnect', `<b>${unavailable}</b> groups with unavailable entities${off ? ' · ' + off + ' powered off' : ''}`)
    : line('mdi:lan-disconnect', `<b>${h.un}</b> entities unavailable`, h.un > 50 ? 'warn' : '');
  return `<div class="ttl"><span><ha-icon icon="mdi:heart-pulse"></ha-icon>Home health</span>${detail}</div> ${line('mdi:lightbulb-group', `<b>${h.li}</b> lights on`)}${line('mdi:toggle-switch', `<b>${h.sw}</b> switches on`)} ${line('mdi:robot', `<b>${h.au}</b> of ${h.aut} automations active`)}${line('mdi:package-up', `<b>${h.up}</b> updates pending`, h.up ? 'warn' : '')} ${connectivity} ${line(h.low.length ? 'mdi:battery-alert' : 'mdi:battery-check', h.low.length ? '<b>Low battery:</b> ' + esc(h.low.join(', ')) : 'All batteries healthy', h.low.length ? 'warn' : '')} ${!c.lock ? '' : line(lock === 'unlocked' ? 'mdi:lock-open-variant' : 'mdi:lock', lock === 'locked' ? 'Smart lock is secured' : 'Smart lock is <b>' + esc(isMissing(lock) ? 'offline' : lock) + '</b>', lock === 'locked' ? '' : 'warn')} ${!c.smoke ? '' : line(smoke === 'on' ? 'mdi:fire-alert' : 'mdi:smoke-detector-variant', smoke === 'on' ? '<b>Smoke detected</b>' : smoke === 'off' ? 'No smoke detected' : 'Smoke detector offline', smoke === 'on' ? 'bad' : smoke === 'off' ? '' : 'warn')}`;
}

/**
 * Temperature chart of the last 24 hours, with a legend of the current temperatures.
 * `hist`: { r: HA's history answer, start, end (ms), err } or null while loading.
 */
export function historySection(hass: States, c: OverviewConfig, hist?: HistoryResult | null) {
  const title = '<div class="ttl"><span><ha-icon icon="mdi:chart-line"></ha-icon>Temperatures · last 24 h</span></div>';
  const legend = `<div class="leg">${c.history
    .map((h) => {
      const now = freshNumber(hass, h.entity);
      return `<span data-a="info" data-e="${esc(h.entity)}" style="cursor:pointer"><i style="background:${h.color}"></i>${esc(h.name)} <b>${now != null ? oneDecimal(now) + '°' : '–'}</b></span>`;
    })
    .join('')}</div>`;
  if (!hist) return title + '<div class="msg">Loading history…</div>' + legend;

  // Points [time, °C] per sensor; the line goes on to now at the last reading.
  const series = c.history.map((h) => {
    const pts: [number, number][] = [];
    ((hist.r && hist.r[h.entity]) || []).forEach((s) => {
      const v = parseFloat(String(s.s ?? s.state));
      const t = s.lu != null ? 1e3 * s.lu : Date.parse(s.last_updated || s.last_changed || '');
      if (Number.isFinite(v) && Number.isFinite(t)) pts.push([Math.max(t, hist.start), v]);
    });
    if (freshNumber(hass, h.entity) != null && pts.length) pts.push([hist.end, pts[pts.length - 1]![1]]);
    return { h, pts };
  });
  const values: number[] = [];
  series.forEach((s) => s.pts.forEach((p) => values.push(p[1])));
  if (!values.length) return title + `<div class="msg">${hist.err ? 'History unavailable' : 'No history yet'}</div>` + legend;

  // Scale: whole degrees with a margin, at least 4 degrees tall; grid every 1, 2 or 5 degrees.
  let lo = Math.floor(Math.min.apply(null, values) - 1);
  let hi = Math.ceil(Math.max.apply(null, values) + 1);
  if (hi - lo < 4) {
    hi += 2;
    lo -= 2;
  }
  const y = (t: number) => (((hi - t) / (hi - lo)) * 300).toFixed(1);
  const step = hi - lo > 16 ? 5 : hi - lo > 8 ? 2 : 1;
  let grid = '';
  let labels = '';
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) {
    grid += `<line x1="0" x2="1000" y1="${y(t)}" y2="${y(t)}" stroke="#fff" stroke-opacity="${t === 0 ? 0.35 : 0.1}" vector-effect="non-scaling-stroke"/>`;
    labels += `<div class="yl" style="top:${(((hi - t) / (hi - lo)) * 100).toFixed(2)}%">${t}°</div>`;
  }
  const lines = series
    .map((s) =>
      s.pts.length
        ? `<polyline points="${s.pts.map((p) => (((p[0] - hist.start) / (hist.end - hist.start)) * 1e3).toFixed(1) + ',' + y(p[1])).join(' ')}" fill="none" stroke="${s.h.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`
        : '',
    )
    .join('');
  const hours = [0, 6, 12, 18, 24]
    .map((h) => {
      let text = '';
      try {
        text = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: c.time_zone }).format(new Date(hist.start + 36e5 * h));
      } catch (e) {
        text = '';
      }
      return `<span>${h === 24 ? 'now' : esc(text)}</span>`;
    })
    .join('');
  return `${title}<div class="chart">${labels}<svg viewBox="0 0 1000 300" preserveAspectRatio="none">${grid}${lines}</svg></div><div class="xl">${hours}</div>${legend}`;
}
