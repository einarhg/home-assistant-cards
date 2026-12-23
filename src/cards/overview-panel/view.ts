// HTML for each section of the page. Pure functions: data in, HTML string out.
// Controls carry data-a="<action>" (handled in index.ts) and data-e="<entity>" where needed.

import { attrOf, freshNumber, isMissing, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import type { HistoryResult } from '../../core/history.ts';
import { oneDecimal } from '../../core/num.ts';
import { cap, esc } from '../../core/text.ts';
import { dateText, greeting, timeText } from '../../core/time.ts';
import type { clock as readClock } from '../../core/time.ts';
import { readThermostat } from '../../devices/climate/thermostat.ts';
import type { Target, ThermostatTargets } from '../../devices/climate/thermostat.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import { robotBody } from '../../devices/vacuum/drawing.ts';
import { cleanedWords, readVacuum, vacuumColour } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { dialSvg } from '../../features/climate/dial.ts';
import { findings } from '../../features/health/health.ts';
import { roomTile } from '../../features/lights/tile.ts';
import { playerHtml } from '../../features/music/music.ts';
import { greetedName, homeFacts } from '../../features/warnings/facts.ts';
import type { Fact } from '../../features/warnings/facts.ts';
import { weatherIcon, weatherName } from '../../devices/weather.ts';
import type { ForecastEntry } from '../../devices/weather.ts';
import { actionsOn, devicesOf, mainPlayer } from '../../home/home.ts';
import type { Home, Room } from '../../home/home.ts';
import { outsideReading } from '../../home/rooms.ts';
import { u } from '../../ui/styles.ts';
import type { readHealth } from './model.ts';

type States = HassStates | undefined;

/** Red banner while a smoke detector goes off. */
export function alertSection(hass: States, home: Home) {
  const smoke = devicesOf(home, 'smoke').filter(({ entity }) => stateOf(hass, entity) === 'on');
  const where = smoke.map(({ room }) => room?.name).filter(Boolean).join(', ');
  return smoke.length ? `<div class="smoke"><ha-icon icon="mdi:fire-alert"></ha-icon><b>Smoke detected${where && devicesOf(home, 'smoke').length > 1 ? ` · ${esc(where)}` : ''}</b></div>` : '';
}

/** A fact as a chip. */
function chip({ icon, text, tone, hint, tap }: Fact) {
  const act = !tap ? '' : tap.do === 'emptied' ? `data-a="emptied" data-w="${esc(tap.appliance.id)}"` : `data-a="${tap.do}" data-e="${esc(tap.entity)}"`;
  return `<div class="chip ${tone}" ${act}><ha-icon icon="${icon}"></ha-icon>${esc(text)}${hint ? ' · ' + hint : ''}</div>`;
}

/** Greeting, clock and date; weather now; chips for what goes on in the home, and guest mode. */
export function headSection(hass: States, home: Home, clock: ReturnType<typeof readClock>) {
  const guests = stateOf(hass, home.guestMode) === 'on';
  const guestMode = home.guestMode
    ? `<div class="chip ${guests ? 'live' : ''}" data-a="guest"><ha-icon icon="mdi:account-group${guests ? '' : '-outline'}"></ha-icon>Guest mode ${guests ? 'on' : 'off'}</div>` : '';
  const time = `<div><div class="h1">${esc(clock.time)}</div><div class="h2">${esc(clock.date)}</div></div>`;
  const chips = `<div class="chips">${homeFacts(hass, home).map(chip).join('')}${guestMode}</div>`;
  if (!home.weather && !home.outside?.temperature) return time + chips;

  const name = greetedName(hass, home);
  const weather = stateOf(hass, home.weather);
  const { temp, humidity, fallback, humidityFallback } = outsideReading(hass, home);
  const degrees = temp != null && Number.isFinite(temp) ? Math.round(temp) : '–';
  const damp = humidity == null ? '' : ` · ${Math.round(Number(humidity))}% humidity${humidityFallback ? ' (forecast)' : ''}`;
  return [
    time, '<div class="hsep"></div>',
    `<div class="sum"${home.weather ? ` data-a="info" data-e="${esc(home.weather)}"` : ''}>`,
    `<div class="s1">${greeting(clock.hour)}${name ? ', ' + esc(name) : ''}</div>`,
    `<div class="s2"><ha-icon icon="${weatherIcon(weather)}"></ha-icon>`,
    `${degrees}°${fallback && temp != null ? ' forecast' : ''} · ${esc(weatherName(weather))}${damp}</div></div>`,
    chips,
  ].join('');
}

/** One thermostat dial. `target` overrides the thermostat's target (one just set, not yet confirmed). */
function dial(hass: States, home: Home, { name, climate }: Room, target: Target | null) {
  const t = readThermostat(hass, climate, home, target);
  const step = (by: number, sign: string, label: string) =>
    `<button class="rb${t.target == null ? ' dis' : ''}" data-a="tstep" data-e="${esc(climate)}" data-d="${by}" aria-label="${label}">${sign}</button>`;
  return [
    `<div class="dc ${t.off ? 'off' : ''}"><div class="dn" data-a="info" data-e="${esc(climate)}">${esc(name)}</div>`,
    `<div class="dial">${dialSvg(t, climate)}</div>`,
    `<div class="dctl">${step(-1, '−', 'Lower')}${step(1, '+', 'Raise')}</div></div>`,
  ].join('');
}

/** Thermostat dials. `targets`: entity → target just set. */
export const climateSection = (hass: States, home: Home, targets: ThermostatTargets) =>
  `<div class="ttl"><span><ha-icon icon="mdi:thermostat"></ha-icon>Climate</span><span>drag a ring to set</span></div><div class="dials">${home.rooms.filter((room) => room.climate).map((room) => dial(hass, home, room, targets.get(room.climate!))).join('')}</div>`;

/** Room tiles: tap to toggle the light. */
export const roomsSection = (hass: States, home: Home) => [
  '<div class="ttl"><span><ha-icon icon="mdi:floor-plan"></ha-icon>Rooms</span><span>tap to toggle lights</span></div>',
  `<div class="rooms">${home.lit.map((room) => roomTile(hass, room, `data-a="light" data-e="${esc(room.light)}"`)).join('')}</div>`,
].join('');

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
    if (v.cleaning) line.push(...cleanedWords(v, home.units));
    const id = esc(vacuum.entity);
    return `<div class="vac"><svg class="bot ${v.cleaning ? 'on' : ''}" viewBox="0 0 64 64" data-a="info" data-e="${id}"><circle cx="32" cy="34" r="30" fill="${colour}" opacity="${v.cleaning ? '.3' : '.14'}"/>${robotBody(colour)}</svg> <div class="vt" data-a="info" data-e="${id}"><div class="big" style="color:${colour}">${esc(busy(vacuum) || v.text)}</div><div class="sub">${esc(line.join(' · '))}</div></div> <button class="pb ${v.cleaning ? '' : 'go'}" data-a="vgo" data-v="${esc(vacuum.id)}"><ha-icon icon="${v.cleaning ? 'mdi:home-import-outline' : 'mdi:play'}"></ha-icon>${v.cleaning ? 'Stop &amp; go home' : 'Start cleanup'}</button></div>`;
  });
  const open = home.pages.vacuum ? `<button class="pill sm" data-a="nav" data-p="${esc(home.pages.vacuum)}">Open</button>` : '';
  return `<div class="ttl"><span><ha-icon icon="mdi:robot-vacuum"></ha-icon>${vacuums.length > 1 ? 'Robot vacuums' : 'Robot vacuum'}</span>${open}</div> ${rows.join('')}`;
}

/** The home's main speaker: the shared player (a card of its own). */
export const musicSection = (hass: PlayerHass | undefined, home: Home) => playerHtml(hass, home, mainPlayer(home)?.entity);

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
  const days = (forecast || [])
    .slice(0, 5)
    .map((d) => {
      return `<div class="fd"><span>${esc(dateText(d.datetime, home, { weekday: 'short' }))}</span><ha-icon icon="${weatherIcon(d.condition ?? '')}"></ha-icon><b>${d.temperature != null ? Math.round(d.temperature) + '°' : '–'}</b><i>${d.templow != null ? Math.round(d.templow) + '°' : ''}</i></div>`;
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
  return `<div class="ttl"><span><ha-icon icon="mdi:heart-pulse"></ha-icon>Home health</span>${detail}</div> ${line('mdi:lightbulb-group', `<b>${h.li}</b> ${h.li === 1 ? 'light' : 'lights'} on`)}${line('mdi:toggle-switch', `<b>${h.sw}</b> ${h.sw === 1 ? 'switch' : 'switches'} on`)} ${line('mdi:robot', `<b>${h.au}</b> of ${h.aut} automations active`)}${line('mdi:package-up', `<b>${h.up}</b> ${h.up === 1 ? 'update' : 'updates'} pending`, h.up ? 'warn' : '')} ${connectivity} ${line(h.low.length ? 'mdi:battery-alert' : 'mdi:battery-check', h.low.length ? '<b>Low battery:</b> ' + esc(h.low.join(', ')) : 'All batteries healthy', h.low.length ? 'warn' : '')} ${locks.join('')} ${smoke.join('')}`;
}

/**
 * Temperature chart of the last 24 hours, with a legend of the current temperatures.
 * `hist`: { r: HA's history answer, start, end (ms), err } or null while loading.
 */
export function historySection(hass: States, { chart, ...when }: Pick<Home, 'chart' | 'timeZone' | 'units'>, hist?: HistoryResult | null) {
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
    for (const { at, state } of hist.r[h.entity] ?? []) {
      const v = parseFloat(state);
      if (Number.isFinite(v)) pts.push([Math.max(at, hist.start), v]);
    }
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
  const step = hi - lo > 40 ? 10 : hi - lo > 16 ? 5 : hi - lo > 8 ? 2 : 1;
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
    .map((h) => `<span>${h === 24 ? 'now' : timeText(hist.start + 36e5 * h, when)}</span>`)
    .join('');
  return `${title}<div class="chart">${labels}<svg viewBox="0 0 1000 300" preserveAspectRatio="none">${grid}${lines}</svg></div><div class="xl">${hours}</div>${legend}`;
}
