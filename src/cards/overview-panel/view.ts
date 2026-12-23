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
import type { Device, Home, Room } from '../../home/home.ts';
import { outsideReading } from '../../home/rooms.ts';
import { haIcon } from '../../ui/icon.ts';
import { u } from '../../ui/styles.ts';
import type { readHealth } from './model.ts';

type States = HassStates | undefined;

const on = (hass: States) => ({ entity }: { entity: string }) => stateOf(hass, entity) === 'on';
/** The head of a section. `right` is HTML. */
const title = (icon: string, text: string, right = '') => `<div class="ttl"><span>${haIcon(`mdi:${icon}`)}${text}</span>${right}</div>`;
/** A tap opens the entity's details. */
const info = (entity?: string) => `data-a="info" data-e="${esc(entity)}"`;

/** Red banner while a smoke detector goes off. */
export function alertSection(hass: States, home: Home) {
  const detectors = devicesOf(home, 'smoke');
  const smoke = detectors.filter(on(hass));
  if (!smoke.length) return '';
  const where = detectors.length > 1 ? smoke.map(({ room }) => room?.name).filter(Boolean).join(', ') : '';
  return `<div class="smoke">${haIcon('mdi:fire-alert')}<b>Smoke detected${where && ` · ${esc(where)}`}</b></div>`;
}

/** A fact as a chip. */
function chip({ icon, text, tone, hint, tap }: Fact) {
  const act = !tap ? '' : tap.do === 'emptied' ? `data-a="emptied" data-w="${esc(tap.appliance.id)}"` : `data-a="${tap.do}" data-e="${esc(tap.entity)}"`;
  return `<div class="chip ${tone}" ${act}>${haIcon(icon)}${esc(text)}${hint ? ' · ' + hint : ''}</div>`;
}

/** Greeting, clock and date; weather now; chips for what goes on in the home, and guest mode. */
export function headSection(hass: States, home: Home, clock: ReturnType<typeof readClock>) {
  const [look, icon, state] = stateOf(hass, home.guestMode) === 'on' ? ['live', 'mdi:account-group', 'on'] : ['', 'mdi:account-group-outline', 'off'];
  const guestMode = home.guestMode ? `<div class="chip ${look}" data-a="guest">${haIcon(icon)}Guest mode ${state}</div>` : '';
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
    `<div class="sum"${home.weather ? ` ${info(home.weather)}` : ''}>`,
    `<div class="s1">${greeting(clock.hour)}${name ? ', ' + esc(name) : ''}</div>`,
    `<div class="s2">${haIcon(weatherIcon(weather))}`,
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
    `<div class="dc ${t.off ? 'off' : ''}"><div class="dn" ${info(climate)}>${esc(name)}</div>`,
    `<div class="dial">${dialSvg(t, climate)}</div>`,
    `<div class="dctl">${step(-1, '−', 'Lower')}${step(1, '+', 'Raise')}</div></div>`,
  ].join('');
}

/** Thermostat dials. `targets`: entity → target just set. */
export function climateSection(hass: States, home: Home, targets: ThermostatTargets) {
  const dials = home.rooms.filter((room) => room.climate).map((room) => dial(hass, home, room, targets.get(room.climate!)));
  return `${title('thermostat', 'Climate', '<span>drag a ring to set</span>')}<div class="dials">${dials.join('')}</div>`;
}

/** Room tiles: tap to toggle the light. */
export function roomsSection(hass: States, home: Home) {
  const tiles = home.lit.map((room) => roomTile(hass, room, `data-a="light" data-e="${esc(room.light)}"`));
  return `${title('floor-plan', 'Rooms', '<span>tap to toggle lights</span>')}<div class="rooms">${tiles.join('')}</div>`;
}

/** Quick action buttons; a running script lights up. `armed`: the first tap on a button that needs two. */
export function actionsSection(hass: States, home: Home, armed: string | null) {
  const buttons = actionsOn(home, 'overview').map(({ run, name, icon = 'mdi:gesture-tap-button', colour = '#fff' }) => {
    const look = `${stateOf(hass, run) === 'on' ? 'run' : ''}${armed === run ? ' arm' : ''}`;
    return [
      `<button class="abtn ${look}" style="--ac:${esc(colour)}" data-a="action" data-e="${esc(run)}">`,
      `${haIcon(icon)}${armed === run ? 'Tap again' : esc(name)}</button>`,
    ].join('');
  });
  return `${title('gesture-tap-button', 'Quick actions')}<div class="grid2">${buttons.join('')}</div>`;
}

/** Robot vacuums: state, battery, this clean's area and time; start, or stop and go home. `busy`: short text after a press. */
export function vacuumSection(hass: States, home: Home, busy: (vacuum: Vacuum) => string) {
  const vacuums = devicesOf(home, 'vacuum');
  const rows = vacuums.map((vacuum) => {
    const v = readVacuum(hass, vacuum);
    const colour = vacuumColour(v);
    const line = [
      vacuums.length > 1 && vacuum.name, v.battery != null && `${Math.round(v.battery)}% battery`, ...(v.cleaning ? cleanedWords(v, home.units) : []),
    ].filter(Boolean).join(' · ');
    const [look, icon, text] = v.cleaning ? ['', 'mdi:home-import-outline', 'Stop &amp; go home'] : ['go', 'mdi:play', 'Start cleanup'];
    return [
      `<div class="vac"><svg class="bot ${v.cleaning ? 'on' : ''}" viewBox="0 0 64 64" ${info(vacuum.entity)}>`,
      `<circle cx="32" cy="34" r="30" fill="${colour}" opacity="${v.cleaning ? '.3' : '.14'}"/>${robotBody(colour)}</svg>`,
      `<div class="vt" ${info(vacuum.entity)}><div class="big" style="color:${colour}">${esc(busy(vacuum) || v.text)}</div>`,
      `<div class="sub">${esc(line)}</div></div>`,
      `<button class="pb ${look}" data-a="vgo" data-v="${esc(vacuum.id)}">${haIcon(icon)}${text}</button></div>`,
    ].join('');
  });
  const open = home.pages.vacuum ? `<button class="pill sm" data-a="nav" data-p="${esc(home.pages.vacuum)}">Open</button>` : '';
  return title('robot-vacuum', vacuums.length > 1 ? 'Robot vacuums' : 'Robot vacuum', open) + rows.join('');
}

/** The home's main speaker: the shared player (a card of its own). */
export const musicSection = (hass: PlayerHass | undefined, home: Home) => playerHtml(hass, home, mainPlayer(home)?.entity);

/** A lock as a button. It locks an unlocked door, else it opens the lock's details. */
function lockButton(hass: States, { entity, name }: Device<'lock'>, named: boolean) {
  const lock = stateOf(hass, entity);
  const [look, act, icon, word, hint] = lock === 'unlocked' ? ['warn', 'lock', 'mdi:lock-open-variant', 'Unlocked', 'Tap to lock']
    : lock === 'locked' ? ['good', 'info', 'mdi:lock', 'Locked', 'Unlock…'] : ['warn', 'info', 'mdi:lock-clock', cap(lock), 'Smart lock'];
  return [
    `<button class="lockb ${look}" data-a="${act}" data-e="${esc(entity)}">${haIcon(icon)}`,
    `<div><b>${esc(word)}</b><span>${named ? `${esc(name)} · ` : ''}${hint}</span></div></button>`,
  ].join('');
}

/** What a sensor's states look like: a class, an icon and a word. */
type Looks = Record<'on' | 'off' | 'unknown', readonly [look: string, icon: string, word: string]>;
const DOOR: Looks = {
  on: ['bad', 'mdi:door-open', 'Open'], off: ['', 'mdi:door-closed', 'Closed'], unknown: ['warn', 'mdi:help-circle', 'Offline'],
};
const SMOKE: Looks = {
  on: ['bad', 'mdi:fire-alert', 'SMOKE'], off: ['', 'mdi:smoke-detector-variant', 'Clear'], unknown: ['warn', 'mdi:smoke-detector-variant', 'Offline'],
};
function sensorTile(hass: States, entity: string, name: string, looks: Looks) {
  const state = stateOf(hass, entity);
  const [look, icon, word] = looks[state === 'on' || state === 'off' ? state : 'unknown'];
  return `<div class="st ${look}" ${info(entity)}>${haIcon(icon)}<div><b>${word}</b>${esc(name)}</div></div>`;
}

/** A curtain or blind: how far it is open, and its three buttons. */
function coverRow(hass: States, { entity, name }: Device<'cover'>) {
  const position = attrOf(hass, entity, 'current_position');
  const state = stateOf(hass, entity);
  const open = position == null ? cap(state) : Number(position) >= 99 ? 'Open' : Number(position) <= 1 ? 'Closed' : `${String(position)}% open`;
  const button = (service: string, label: string, icon: string) =>
    `<button class="rb" data-a="cover" data-s="${service}" data-e="${esc(entity)}" aria-label="${label}">${haIcon(`mdi:${icon}`)}</button>`;
  return [
    `<div class="cur">${haIcon(state === 'closed' ? 'mdi:curtains-closed' : 'mdi:curtains')}`,
    `<div class="cn" ${info(entity)}>${esc(name)}<small>${esc(open)}</small></div>`,
    button('open_cover', 'Open', 'arrow-expand-horizontal'), button('stop_cover', 'Stop', 'pause'),
    button('close_cover', 'Close', 'arrow-collapse-horizontal'), '</div>',
  ].join('');
}

/** Lock buttons, doors, smoke detectors and curtains. */
export function securitySection(hass: States, home: Home) {
  const locks = devicesOf(home, 'lock').map((lock, _, all) => lockButton(hass, lock, all.length > 1));
  const doors = devicesOf(home, 'door').map(({ entity, name }) => sensorTile(hass, entity, name, DOOR));
  const detectors = devicesOf(home, 'smoke').map(({ entity, room }, _, all) =>
    sensorTile(hass, entity, all.length > 1 && room ? `Smoke · ${room.name}` : 'Smoke', SMOKE));
  const covers = devicesOf(home, 'cover').map((cover) => coverRow(hass, cover));
  return [
    title('shield-home', 'Home &amp; security'), ...locks,
    `<div class="grid2" style="margin-top:${u(1.4)}">${doors.join('')}${detectors.join('')}</div>`, ...covers,
  ].join('');
}

/** Weather now (outside sensor first, else the forecast entity) and the next five days. */
export function weatherSection(hass: States, home: Home, forecast: ForecastEntry[] = []) {
  const { weather, outside } = home;
  const state = stateOf(hass, weather);
  const a = stateObj(hass, weather)?.attributes ?? {};
  const { temp, humidity, fallback, humidityFallback } = outsideReading(hass, home);
  const degrees = (value: number | null | undefined, none: string) => (value == null ? none : `${Math.round(value)}°`);
  const days = forecast.slice(0, 5).map((day) => [
    `<div class="fd"><span>${esc(dateText(day.datetime, home, { weekday: 'short' }))}</span>${haIcon(weatherIcon(day.condition ?? ''))}`,
    `<b>${degrees(day.temperature, '–')}</b><i>${degrees(day.templow, '')}</i></div>`,
  ].join(''));
  const damp = humidity ?? a.humidity;
  const details = [
    a.wind_speed != null && `Wind ${Math.round(Number(a.wind_speed))} ${String(a.wind_speed_unit || 'm/s')}`,
    damp != null && `Humidity ${Math.round(Number(damp))}%${humidity != null && humidityFallback ? ' (forecast)' : ''}`,
  ].filter(Boolean).join(' · ');
  const now = temp ?? (a.temperature == null ? null : parseFloat(String(a.temperature)));
  const silent = fallback && outside?.temperature ? ` · ${esc(outside.name)} not reporting` : '';
  return [
    title('weather-partly-cloudy', `Weather${silent}`),
    `<div class="wnow" ${info(weather)}>${haIcon(weatherIcon(state))}<div><b>${now == null ? '–' : oneDecimal(now)}°</b>`,
    `<span>${esc(weatherName(state))} ${fallback && temp != null ? 'forecast' : 'outside'}</span><small>${esc(details)}</small></div></div>`,
    days.length ? `<div class="fc">${days.join('')}</div>` : '',
  ].join('');
}

/** Home health lines. `h` from readHealth. */
export function healthSection(hass: States, home: Home, h: ReturnType<typeof readHealth>) {
  const line = (icon: string, html: string, look = '') => `<div class="li ${look}">${haIcon(`mdi:${icon}`)}<span>${html}</span></div>`;
  const count = (icon: string, n: number, one: string, many: string, look = '') => line(icon, `<b>${n}</b> ${n === 1 ? one : many}`, look);
  const path = home.pages.health;
  const groups = path && hass ? findings(hass, home) : [];
  const off = groups.filter((g) => g.power).length;
  const unavailable = groups.filter((g) => !g.power && g.issues.some((i) => i.kind === 'offline')).length;
  const locks = devicesOf(home, 'lock').map(({ entity, name }, _, all) => {
    const lock = stateOf(hass, entity);
    const who = all.length > 1 ? esc(name) : 'Smart lock';
    if (lock === 'locked') return line('lock', `${who} is secured`);
    return line(lock === 'unlocked' ? 'lock-open-variant' : 'lock', `${who} is <b>${esc(isMissing(lock) ? 'offline' : lock)}</b>`, 'warn');
  });
  const smoke = devicesOf(home, 'smoke').map(({ entity, room }, _, all) => {
    const state = stateOf(hass, entity);
    const where = all.length > 1 && room ? ` · ${esc(room.name)}` : '';
    if (state === 'on') return line('fire-alert', `<b>Smoke detected</b>${where}`, 'bad');
    return line('smoke-detector-variant', (state === 'off' ? 'No smoke detected' : 'Smoke detector offline') + where, state === 'off' ? '' : 'warn');
  });
  return [
    title('heart-pulse', 'Home health', path && `<button class="pill" style="min-height:44px" data-a="nav" data-p="${esc(path)}">Details ↗</button>`),
    count('lightbulb-group', h.li, 'light on', 'lights on'), count('toggle-switch', h.sw, 'switch on', 'switches on'),
    line('robot', `<b>${h.au}</b> of ${h.aut} automations active`), count('package-up', h.up, 'update pending', 'updates pending', h.up ? 'warn' : ''),
    path ? line('lan-disconnect', `<b>${unavailable}</b> groups with unavailable entities${off ? ` · ${off} powered off` : ''}`)
      : line('lan-disconnect', `<b>${h.un}</b> entities unavailable`, h.un > 50 ? 'warn' : ''),
    h.low.length ? line('battery-alert', `<b>Low battery:</b> ${esc(h.low.join(', '))}`, 'warn') : line('battery-check', 'All batteries healthy'),
    ...locks, ...smoke,
  ].join('');
}

/** The points [time, value] of each line in the chart. A line goes on to now at its last reading. */
const chartLines = (hass: States, chart: Home['chart'], hist: HistoryResult) => chart.map(({ entity, colour }) => {
  const points = (hist.r[entity] ?? []).map(({ at, state }) => [Math.max(at, hist.start), parseFloat(state)] as [number, number])
    .filter(([, value]) => Number.isFinite(value));
  const last = points[points.length - 1];
  if (last && freshNumber(hass, entity) != null) points.push([hist.end, last[1]]);
  return { colour, points };
});

/**
 * Temperature chart of the last 24 hours, with a legend of the current temperatures.
 * `hist`: { r: HA's history answer, start, end (ms), err } or null while loading.
 */
export function historySection(hass: States, { chart, ...when }: Pick<Home, 'chart' | 'timeZone' | 'units'>, hist?: HistoryResult | null) {
  const head = title('chart-line', 'Temperatures · last 24 h');
  const names = chart.map(({ entity, name, colour }) => {
    const now = freshNumber(hass, entity);
    const reading = now == null ? '–' : `${oneDecimal(now)}°`;
    return `<span ${info(entity)} style="cursor:pointer"><i style="background:${colour}"></i>${esc(name)} <b>${reading}</b></span>`;
  });
  const legend = `<div class="leg">${names.join('')}</div>`;
  const message = (text: string) => `${head}<div class="msg">${text}</div>${legend}`;
  if (!hist) return message('Loading history…');
  const series = chartLines(hass, chart, hist);
  const values = series.flatMap(({ points }) => points.map(([, value]) => value));
  if (!values.length) return message(hist.err ? 'History unavailable' : 'No history yet');

  // Whole degrees with a margin, at least 4 degrees tall, and a line every 1, 2, 5 or 10 degrees.
  const [least, most] = [Math.floor(Math.min(...values) - 1), Math.ceil(Math.max(...values) + 1)];
  const more = most - least < 4 ? 2 : 0;
  const [lo, hi] = [least - more, most + more];
  const step = hi - lo > 40 ? 10 : hi - lo > 16 ? 5 : hi - lo > 8 ? 2 : 1;
  const x = (time: number) => (((time - hist.start) / (hist.end - hist.start)) * 1e3).toFixed(1);
  const y = (value: number) => (((hi - value) / (hi - lo)) * 300).toFixed(1);
  let grid = '';
  let labels = '';
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) {
    grid += `<line x1="0" x2="1000" y1="${y(t)}" y2="${y(t)}" stroke="#fff" stroke-opacity="${t === 0 ? 0.35 : 0.1}" vector-effect="non-scaling-stroke"/>`;
    labels += `<div class="yl" style="top:${(((hi - t) / (hi - lo)) * 100).toFixed(2)}%">${t}°</div>`;
  }
  const lines = series.filter(({ points }) => points.length).map(({ colour, points }) => [
    `<polyline points="${points.map(([time, value]) => `${x(time)},${y(value)}`).join(' ')}" fill="none" stroke="${colour}" stroke-width="2.4"`,
    ' stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>',
  ].join(''));
  const hours = [0, 6, 12, 18, 24].map((h) => `<span>${h === 24 ? 'now' : timeText(hist.start + 36e5 * h, when)}</span>`);
  return [
    `${head}<div class="chart">${labels}<svg viewBox="0 0 1000 300" preserveAspectRatio="none">${grid}${lines.join('')}</svg></div>`,
    `<div class="xl">${hours.join('')}</div>${legend}`,
  ].join('');
}
