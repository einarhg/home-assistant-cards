// HTML for each section of the page. Pure functions: data in, HTML string out.
// Controls carry data-a="<action>" (handled in index.ts) and data-e="<entity>" where needed.

import { attrOf, freshNumber, isMissing, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import type { HistoryResult } from '../../core/history.ts';
import { oneDecimal } from '../../core/num.ts';
import { cap, esc } from '../../core/text.ts';
import { greeting } from '../../core/time.ts';
import type { clock as readClock } from '../../core/time.ts';
import { isWaiting, noteOf, readAppliance } from '../../devices/appliance/index.ts';
import { readThermostat } from '../../devices/climate/thermostat.ts';
import type { ThermostatTargets } from '../../devices/climate/thermostat.ts';
import { whereabouts } from '../../devices/person.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import { robotBody } from '../../devices/vacuum/drawing.ts';
import { cleanedWords, readVacuum, vacuumColour } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { dialSvg } from '../../features/climate/dial.ts';
import { findings } from '../../features/health/health.ts';
import { playerHtml } from '../../features/music/music.ts';
import { weatherIcon, weatherName } from '../../devices/weather.ts';
import type { ForecastEntry } from '../../devices/weather.ts';
import { actionsOn, devicesOf, mainPlayer } from '../../home/home.ts';
import type { Home, Room } from '../../home/home.ts';
import { outsideReading, readRoom } from '../../home/rooms.ts';
import { u } from '../../ui/styles.ts';
import type { readHealth } from './model.ts';

type States = HassStates | undefined;

/** Red banner while a smoke detector goes off. */
export function alertSection(hass: States, home: Home) {
  const smoke = devicesOf(home, 'smoke').filter(({ entity }) => stateOf(hass, entity) === 'on');
  const where = smoke.map(({ room }) => room?.name).filter(Boolean).join(', ');
  return smoke.length ? `<div class="smoke"><ha-icon icon="mdi:fire-alert"></ha-icon><b>Smoke detected${where && devicesOf(home, 'smoke').length > 1 ? ` · ${esc(where)}` : ''}</b></div>` : '';
}

/** Greeting, clock and date; weather now; chips for lights, doors, appliances, who is home, guest mode. */
export function headSection(hass: States, home: Home, x: { clock: ReturnType<typeof readClock>; lights: number }) {
  const { clock, lights } = x;
  const people = devicesOf(home, 'person');
  // One person is greeted by name.
  const firstName = people.length === 1 ? String(attrOf(hass, people[0]!.entity, 'friendly_name') || '').split(' ')[0] : '';
  const weather = stateOf(hass, home.weather);
  const { temp, humidity, fallback, humidityFallback } = outsideReading(hass, home);
  const chip = (icon: string, text: string, cls: string, action = '', entity = '') =>
    `<div class="chip ${cls}" ${action ? `data-a="${action}"` : ''}${entity ? ` data-e="${esc(entity)}"` : ''}><ha-icon icon="${icon}"></ha-icon>${esc(text)}</div>`;

  const chips = [chip(lights ? 'mdi:lightbulb-on' : 'mdi:lightbulb-outline', lights + (lights === 1 ? ' light on' : ' lights on'), '')];
  const locks = devicesOf(home, 'lock');
  for (const { entity, name } of locks) {
    const lock = stateOf(hass, entity);
    const door = locks.length > 1 ? name : 'Door';
    if (lock === 'unlocked') chips.push(chip('mdi:lock-open-variant', `${door} unlocked · tap to lock`, 'warn', 'lock', entity));
    else if (lock === 'locked') chips.push(chip('mdi:lock', `${door} locked`, '', 'info', entity));
    else if (lock === 'jammed') chips.push(chip('mdi:lock-alert', `${locks.length > 1 ? name : 'Lock'} jammed`, 'warn', 'info', entity));
    else if (!isMissing(lock)) chips.push(chip('mdi:lock-clock', cap(lock) + '…', ''));
  }
  for (const { entity, name } of devicesOf(home, 'door')) if (stateOf(hass, entity) === 'on') chips.push(chip('mdi:door-open', name + ' open', 'warn'));

  for (const appliance of devicesOf(home, 'appliance')) {
    const note = noteOf(appliance, readAppliance(hass, appliance), isWaiting(hass, appliance));
    if (!note || note.quiet) continue;
    const emptied = note.act === 'emptied';
    chips.push(`<div class="chip ${note.tone}" ${emptied ? `data-a="emptied" data-w="${esc(appliance.id)}"` : `data-a="info" data-e="${esc(appliance.entity)}"`}><ha-icon icon="${note.icon}"></ha-icon>${esc(note.text)}${emptied ? ' · tap when emptied' : ''}</div>`);
  }

  for (const { entity, name } of people) {
    const where = whereabouts(hass, entity);
    if (where) chips.push(chip('mdi:account', people.length > 1 ? `${name} · ${where.toLowerCase()}` : where, where === 'Home' ? 'good' : ''));
  }
  if (home.guestMode) chips.push(
    stateOf(hass, home.guestMode) === 'on' ? chip('mdi:account-group', 'Guest mode on', 'live', 'guest') : chip('mdi:account-group-outline', 'Guest mode off', '', 'guest'),
  );

  const time = `<div><div class="h1">${esc(clock.time)}</div><div class="h2">${esc(clock.date)}</div></div>`;
  if (!home.weather && !home.outside?.temperature) return `${time}<div class="chips">${chips.join('')}</div>`;
  return `${time}<div class="hsep"></div><div class="sum"${home.weather ? ` data-a="info" data-e="${esc(home.weather)}"` : ''}><div class="s1">${greeting(clock.hour)}${firstName ? ', ' + esc(firstName) : ''}</div><div class="s2"><ha-icon icon="${weatherIcon(weather)}"></ha-icon>${temp != null && Number.isFinite(temp) ? Math.round(temp) : '–'}°${fallback && temp != null ? ' forecast' : ''} · ${esc(weatherName(weather))}${humidity != null ? ' · ' + Math.round(Number(humidity)) + '% humidity' + (humidityFallback ? ' (forecast)' : '') : ''}</div></div> <div class="chips">${chips.join('')}</div>`;
}

/** One thermostat dial. `target` overrides the thermostat's target (one just set, not yet confirmed). */
function dial(hass: States, { name, climate }: Room, target: number | null) {
  const t = readThermostat(hass, climate, target);
  return `<div class="dc ${t.off ? 'off' : ''}"><div class="dn" data-a="info" data-e="${esc(climate)}">${esc(name)}</div><div class="dial">${dialSvg(t, climate)}</div><div class="dctl"><button class="rb" data-a="tstep" data-e="${esc(climate)}" data-d="-1" aria-label="Lower">−</button><button class="rb" data-a="tstep" data-e="${esc(climate)}" data-d="1" aria-label="Raise">+</button></div></div>`;
}

/** Thermostat dials. `targets`: entity → target just set. */
export const climateSection = (hass: States, home: Home, targets: ThermostatTargets) =>
  `<div class="ttl"><span><ha-icon icon="mdi:thermostat"></ha-icon>Climate</span><span>drag a ring to set</span></div><div class="dials">${home.rooms.filter((room) => room.climate).map((room) => dial(hass, room, targets.get(room.climate!))).join('')}</div>`;

/** Room tiles: tap to toggle the light. */
export function roomsSection(hass: States, home: Home) {
  const tiles = home.lit
    .map((room) => {
      const r = readRoom(hass, room);
      const bulb = `<svg viewBox="0 0 64 64" class="bulb">${r.on ? `<circle cx="32" cy="27" r="27" fill="${r.glow}" opacity="${(0.18 + 0.22 * r.level).toFixed(2)}"/>` : ''}<path d="M32 6 C20 6 12 15 12 26 c0 7 4 11 8 15 c2 2 3 4 3 7 h18 c0 -3 1 -5 3 -7 c4 -4 8 -8 8 -15 C52 15 44 6 32 6z" fill="${r.on ? r.glow : 'none'}" ${r.on ? `style="filter:drop-shadow(0 0 6px ${r.glow})"` : ''} stroke="#fff" stroke-width="2.4" opacity="${r.on ? 1 : 0.45}"/><rect x="23" y="52" width="18" height="4" rx="2" fill="#fff" opacity=".5"/><rect x="26" y="58" width="12" height="3" rx="1.5" fill="#fff" opacity=".5"/></svg>`;
      return `<div class="rt ${r.on ? 'on' : ''}" style="--g:${r.glow}" data-a="light" data-e="${esc(room.light)}" role="button"><div class="ic"><ha-icon icon="${esc(room.icon || 'mdi:home')}"></ha-icon></div>${bulb}<div class="rn">${esc(room.name)}</div> <div class="rm">${r.temp != null ? `<span>${oneDecimal(r.temp)}°</span>` : ''}${r.humidity != null ? `<span>${Math.round(r.humidity)}%</span>` : ''}${r.bulbsOn != null ? `<span>${r.bulbsOn}/${r.bulbs} on</span>` : ''}</div></div>`;
    })
    .join('');
  return `<div class="ttl"><span><ha-icon icon="mdi:floor-plan"></ha-icon>Rooms</span><span>tap to toggle lights</span></div><div class="rooms">${tiles}</div>`;
}

/** Quick action buttons; a running script lights up. `armed`: the first tap on a button that needs two. */
export function actionsSection(hass: States, home: Home, armed: string | null) {
  const buttons = actionsOn(home, 'overview')
    .map(({ run, name, icon = 'mdi:gesture-tap-button', colour = '#fff' }) =>
      `<button class="abtn ${stateOf(hass, run) === 'on' ? 'run' : ''}${armed === run ? ' arm' : ''}" style="--ac:${esc(colour)}" data-a="action" data-e="${esc(run)}"><ha-icon icon="${esc(icon)}"></ha-icon>${armed === run ? 'Tap again' : esc(name)}</button>`)
    .join('');
  return `<div class="ttl"><span><ha-icon icon="mdi:gesture-tap-button"></ha-icon>Quick actions</span></div><div class="grid2">${buttons}</div>`;
}

/** Robot vacuums: state, battery, this clean's area and time; start, or stop and go home. `busy`: short text after a press. */
export function vacuumSection(hass: States, home: Home, busy: (vacuum: Vacuum) => string) {
  const vacuums = devicesOf(home, 'vacuum');
  const rows = vacuums.map((vacuum) => {
    const v = readVacuum(hass, vacuum);
    const colour = vacuumColour(v);
    const line = [];
    if (vacuums.length > 1) line.push(vacuum.name);
    if (v.battery != null) line.push(Math.round(v.battery) + '% battery');
    if (v.cleaning) line.push(...cleanedWords(v));
    const id = esc(vacuum.entity);
    return `<div class="vac"><svg class="bot ${v.cleaning ? 'on' : ''}" viewBox="0 0 64 64" data-a="info" data-e="${id}"><circle cx="32" cy="34" r="30" fill="${colour}" opacity="${v.cleaning ? '.3' : '.14'}"/>${robotBody(colour)}</svg> <div class="vt" data-a="info" data-e="${id}"><div class="big" style="color:${colour}">${esc(busy(vacuum) || v.text)}</div><div class="sub">${esc(line.join(' · '))}</div></div> <button class="pb ${v.cleaning ? '' : 'go'}" data-a="vgo" data-v="${esc(vacuum.id)}"><ha-icon icon="${v.cleaning ? 'mdi:home-import-outline' : 'mdi:play'}"></ha-icon>${v.cleaning ? 'Stop &amp; go home' : 'Start cleanup'}</button></div>`;
  });
  const open = home.pages.vacuum ? `<button class="pill sm" data-a="nav" data-p="${esc(home.pages.vacuum)}">Open</button>` : '';
  return `<div class="ttl"><span><ha-icon icon="mdi:robot-vacuum"></ha-icon>${vacuums.length > 1 ? 'Robot vacuums' : 'Robot vacuum'}</span>${open}</div> ${rows.join('')}`;
}

/** The home's main speaker: the shared player (a card of its own). */
export const musicSection = (hass: PlayerHass | undefined, home: Home) => playerHtml(hass, mainPlayer(home)?.entity);

/** Lock buttons, doors, smoke detectors and curtains. */
export function securitySection(hass: States, home: Home) {
  const locks = devicesOf(home, 'lock').map(({ entity, name }, _, all) => {
    const lock = stateOf(hass, entity);
    const label = (title: string, hint: string) => `<div><b>${esc(title)}</b><span>${all.length > 1 ? esc(name) + ' · ' : ''}${hint}</span></div></button>`;
    if (lock === 'unlocked') return `<button class="lockb warn" data-a="lock" data-e="${esc(entity)}"><ha-icon icon="mdi:lock-open-variant"></ha-icon>${label('Unlocked', 'Tap to lock')}`;
    if (lock === 'locked') return `<button class="lockb good" data-a="info" data-e="${esc(entity)}"><ha-icon icon="mdi:lock"></ha-icon>${label('Locked', 'Unlock…')}`;
    return `<button class="lockb warn" data-a="info" data-e="${esc(entity)}"><ha-icon icon="mdi:lock-clock"></ha-icon>${label(cap(lock), 'Smart lock')}`;
  }).join('');
  const sensor = (entity: string, cls: string, icon: string, title: string, name: string) =>
    `<div class="st ${cls}" data-a="info" data-e="${esc(entity)}"><ha-icon icon="${icon}"></ha-icon><div><b>${title}</b>${esc(name)}</div></div>`;
  const doors = devicesOf(home, 'door').map(({ entity, name }) => {
    const door = stateOf(hass, entity);
    return door === 'on' ? sensor(entity, 'bad', 'mdi:door-open', 'Open', name) : door === 'off' ? sensor(entity, '', 'mdi:door-closed', 'Closed', name) : sensor(entity, 'warn', 'mdi:help-circle', 'Offline', name);
  });
  const detectors = devicesOf(home, 'smoke').map(({ entity, room }, _, all) => {
    const smoke = stateOf(hass, entity);
    const name = all.length > 1 && room ? `Smoke · ${room.name}` : 'Smoke';
    return smoke === 'on' ? sensor(entity, 'bad', 'mdi:fire-alert', 'SMOKE', name) : sensor(entity, smoke === 'off' ? '' : 'warn', 'mdi:smoke-detector-variant', smoke === 'off' ? 'Clear' : 'Offline', name);
  });
  const covers = devicesOf(home, 'cover').map(({ entity, name }) => {
    const pos = attrOf(hass, entity, 'current_position');
    const state = stateOf(hass, entity);
    const button = (service: string, label: string, icon: string) =>
      `<button class="rb" data-a="cover" data-s="${service}" data-e="${esc(entity)}" aria-label="${label}"><ha-icon icon="${icon}"></ha-icon></button>`;
    return `<div class="cur"><ha-icon icon="${state === 'closed' ? 'mdi:curtains-closed' : 'mdi:curtains'}"></ha-icon><div class="cn" data-a="info" data-e="${esc(entity)}">${esc(name)}<small>${pos != null ? (Number(pos) >= 99 ? 'Open' : Number(pos) <= 1 ? 'Closed' : String(pos) + '% open') : esc(cap(state))}</small></div> ${button('open_cover', 'Open', 'mdi:arrow-expand-horizontal')} ${button('stop_cover', 'Stop', 'mdi:pause')} ${button('close_cover', 'Close', 'mdi:arrow-collapse-horizontal')}</div>`;
  }).join('');
  return `<div class="ttl"><span><ha-icon icon="mdi:shield-home"></ha-icon>Home &amp; security</span></div>${locks} <div class="grid2" style="margin-top:${u(1.4)}">${doors.join(' ')} ${detectors.join(' ')}</div>${covers}`;
}

/** Weather now (outside sensor first, else the forecast entity) and the next five days. */
export function weatherSection(hass: (HassStates & { locale?: { language?: string } }) | undefined, home: Home, forecast?: ForecastEntry[]) {
  const { weather, outside } = home;
  const state = stateOf(hass, weather);
  const a = stateObj(hass, weather)?.attributes ?? {};
  const { temp, humidity: hum, fallback, humidityFallback } = outsideReading(hass, home);
  const lang = hass?.locale?.language || 'en-GB';
  const days = (forecast || [])
    .slice(0, 5)
    .map((d) => {
      let day = '';
      try {
        day = new Intl.DateTimeFormat(lang, { weekday: 'short', timeZone: home.timeZone }).format(new Date(d.datetime));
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
  return `<div class="ttl"><span><ha-icon icon="mdi:weather-partly-cloudy"></ha-icon>Weather${fallback && outside?.temperature ? ` · ${esc(outside.name)} not reporting` : ''}</span></div> <div class="wnow" data-a="info" data-e="${esc(weather)}"><ha-icon icon="${weatherIcon(state)}"></ha-icon><div><b>${temp != null ? oneDecimal(temp) : a.temperature != null ? oneDecimal(parseFloat(String(a.temperature))) : '–'}°</b><span>${esc(weatherName(state))} ${fallback && temp != null ? 'forecast' : 'outside'}</span><small>${esc(details)}</small></div></div> ${days ? `<div class="fc">${days}</div>` : ''}`;
}

/** Home health lines. `h` from readHealth. */
export function healthSection(hass: States, home: Home, h: ReturnType<typeof readHealth>) {
  const line = (icon: string, html: string, cls?: string) => `<div class="li ${cls || ''}"><ha-icon icon="${icon}"></ha-icon><span>${html}</span></div>`;
  const path = home.pages.health;
  const groups = path && hass ? findings(hass, home) : [];
  const off = groups.filter(g => g.power).length;
  const unavailable = groups.filter(g => !g.power && g.issues.some(i => i.kind === 'offline')).length;
  const detail = path ? `<button class="pill" style="min-height:44px" data-a="nav" data-p="${esc(path)}">Details ↗</button>` : '';
  const connectivity = path
    ? line('mdi:lan-disconnect', `<b>${unavailable}</b> groups with unavailable entities${off ? ' · ' + off + ' powered off' : ''}`)
    : line('mdi:lan-disconnect', `<b>${h.un}</b> entities unavailable`, h.un > 50 ? 'warn' : '');
  const locks = devicesOf(home, 'lock').map(({ entity, name }, _, all) => {
    const lock = stateOf(hass, entity);
    const who = all.length > 1 ? esc(name) : 'Smart lock';
    return line(lock === 'unlocked' ? 'mdi:lock-open-variant' : 'mdi:lock', lock === 'locked' ? who + ' is secured' : who + ' is <b>' + esc(isMissing(lock) ? 'offline' : lock) + '</b>', lock === 'locked' ? '' : 'warn');
  });
  const smoke = devicesOf(home, 'smoke').map(({ entity, room }, _, all) => {
    const state = stateOf(hass, entity);
    const where = all.length > 1 && room ? ` · ${esc(room.name)}` : '';
    return line(state === 'on' ? 'mdi:fire-alert' : 'mdi:smoke-detector-variant', (state === 'on' ? '<b>Smoke detected</b>' : state === 'off' ? 'No smoke detected' : 'Smoke detector offline') + where, state === 'on' ? 'bad' : state === 'off' ? '' : 'warn');
  });
  return `<div class="ttl"><span><ha-icon icon="mdi:heart-pulse"></ha-icon>Home health</span>${detail}</div> ${line('mdi:lightbulb-group', `<b>${h.li}</b> lights on`)}${line('mdi:toggle-switch', `<b>${h.sw}</b> switches on`)} ${line('mdi:robot', `<b>${h.au}</b> of ${h.aut} automations active`)}${line('mdi:package-up', `<b>${h.up}</b> updates pending`, h.up ? 'warn' : '')} ${connectivity} ${line(h.low.length ? 'mdi:battery-alert' : 'mdi:battery-check', h.low.length ? '<b>Low battery:</b> ' + esc(h.low.join(', ')) : 'All batteries healthy', h.low.length ? 'warn' : '')} ${locks.join('')} ${smoke.join('')}`;
}

/**
 * Temperature chart of the last 24 hours, with a legend of the current temperatures.
 * `hist`: { r: HA's history answer, start, end (ms), err } or null while loading.
 */
export function historySection(hass: States, { chart, timeZone }: Pick<Home, 'chart' | 'timeZone'>, hist?: HistoryResult | null) {
  const title = '<div class="ttl"><span><ha-icon icon="mdi:chart-line"></ha-icon>Temperatures · last 24 h</span></div>';
  const legend = `<div class="leg">${chart
    .map((h) => {
      const now = freshNumber(hass, h.entity);
      return `<span data-a="info" data-e="${esc(h.entity)}" style="cursor:pointer"><i style="background:${h.colour}"></i>${esc(h.name)} <b>${now != null ? oneDecimal(now) + '°' : '–'}</b></span>`;
    })
    .join('')}</div>`;
  if (!hist) return title + '<div class="msg">Loading history…</div>' + legend;

  // Points [time, °C] per sensor; the line goes on to now at the last reading.
  const series = chart.map((h) => {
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
        ? `<polyline points="${s.pts.map((p) => (((p[0] - hist.start) / (hist.end - hist.start)) * 1e3).toFixed(1) + ',' + y(p[1])).join(' ')}" fill="none" stroke="${s.h.colour}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`
        : '',
    )
    .join('');
  const hours = [0, 6, 12, 18, 24]
    .map((h) => {
      let text = '';
      try {
        text = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(hist.start + 36e5 * h));
      } catch (e) {
        text = '';
      }
      return `<span>${h === 24 ? 'now' : esc(text)}</span>`;
    })
    .join('');
  return `${title}<div class="chart">${labels}<svg viewBox="0 0 1000 300" preserveAspectRatio="none">${grid}${lines}</svg></div><div class="xl">${hours}</div>${legend}`;
}
