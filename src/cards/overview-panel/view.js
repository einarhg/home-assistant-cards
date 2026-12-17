// HTML for each section of the page. Pure functions: data in, HTML string out.
// Controls carry data-a="<action>" (handled in index.js) and data-e="<entity>" where needed.

import { attrOf, isMissing, numberOf, stateObj, stateOf } from '../../shared/ha.js';
import { arcPath, polar, readThermostat } from '../../shared/dial.js';
import { readRoom } from '../../shared/house.js';
import { ICONS, eqBars, readPlayer } from '../../shared/music.js';
import { clamp, oneDecimal } from '../../shared/num.js';
import { u } from '../../shared/styles.js';
import { cap, esc } from '../../shared/text.js';
import { readVacuum, robotBody } from '../../shared/vacuum.js';
import { opCode, secondsLeft, timeLeft } from '../../shared/washer.js';

const WEATHER_ICONS = {
  'clear-night': 'mdi:weather-night',
  cloudy: 'mdi:weather-cloudy',
  exceptional: 'mdi:alert-circle-outline',
  fog: 'mdi:weather-fog',
  hail: 'mdi:weather-hail',
  lightning: 'mdi:weather-lightning',
  'lightning-rainy': 'mdi:weather-lightning-rainy',
  partlycloudy: 'mdi:weather-partly-cloudy',
  pouring: 'mdi:weather-pouring',
  rainy: 'mdi:weather-rainy',
  snowy: 'mdi:weather-snowy',
  'snowy-rainy': 'mdi:weather-snowy-rainy',
  sunny: 'mdi:weather-sunny',
  windy: 'mdi:weather-windy',
  'windy-variant': 'mdi:weather-windy-variant',
};
const WEATHER_NAMES = {
  'clear-night': 'Clear',
  cloudy: 'Cloudy',
  fog: 'Foggy',
  hail: 'Hail',
  lightning: 'Thunder',
  'lightning-rainy': 'Thunderstorm',
  partlycloudy: 'Partly cloudy',
  pouring: 'Pouring',
  rainy: 'Rainy',
  snowy: 'Snowy',
  'snowy-rainy': 'Sleet',
  sunny: 'Sunny',
  windy: 'Windy',
  'windy-variant': 'Windy',
  exceptional: 'Exceptional',
};
const weatherIcon = (state) => WEATHER_ICONS[state] || 'mdi:weather-cloudy';

/** Red banner while the smoke detector goes off. */
export const alertSection = (hass, c) =>
  stateOf(hass, c.smoke) === 'on' ? '<div class="smoke"><ha-icon icon="mdi:fire-alert"></ha-icon>Smoke detected</div>' : '';

/** Greeting, clock and date; weather now; chips for lights, door, washer, who is home, guest mode. x: { clock, lights } */
export function headSection(hass, c, x) {
  const { clock, lights } = x;
  const greeting = clock.hour < 5 ? 'Good night' : clock.hour < 12 ? 'Good morning' : clock.hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = String(attrOf(hass, c.person, 'friendly_name') || '').split(' ')[0];
  const weather = stateOf(hass, c.weather);
  const outside = numberOf(hass, c.outside_temp);
  const temp = outside != null ? outside : parseFloat(attrOf(hass, c.weather, 'temperature'));
  const humidity = numberOf(hass, c.outside_hum) != null ? numberOf(hass, c.outside_hum) : attrOf(hass, c.weather, 'humidity');
  const chip = (icon, text, cls, action) => `<div class="chip ${cls || ''}" ${action ? `data-a="${action}"` : ''}><ha-icon icon="${icon}"></ha-icon>${esc(text)}</div>`;

  const chips = [chip(lights ? 'mdi:lightbulb-on' : 'mdi:lightbulb-outline', lights + (lights === 1 ? ' light on' : ' lights on'), '')];
  const lock = stateOf(hass, c.lock);
  if (lock === 'unlocked') chips.push(chip('mdi:lock-open-variant', 'Door unlocked · tap to lock', 'warn', 'lock'));
  else if (lock === 'locked') chips.push(chip('mdi:lock', 'Door locked', '', 'unlock'));
  else if (lock === 'jammed') chips.push(`<div class="chip warn" data-a="info" data-e="${esc(c.lock)}"><ha-icon icon="mdi:lock-alert"></ha-icon>Lock jammed</div>`);
  else if (!isMissing(lock)) chips.push(chip('mdi:lock-clock', cap(lock) + '…', ''));
  if (stateOf(hass, c.door) === 'on') chips.push(chip('mdi:door-open', 'Front door open', 'warn'));

  const op = opCode(hass, c.washer.op);
  const left = timeLeft(secondsLeft(hass, c.washer.remaining));
  if (op === 'run') chips.push(chip('mdi:washing-machine', left ? `Washing · ${left} left` : 'Washing', 'live'));
  else if (op === 'pause') chips.push(chip('mdi:pause-circle', 'Washer paused', ''));
  else if (op === 'error' || op === 'actionrequired') chips.push(chip('mdi:alert', op === 'error' ? 'Washer error' : 'Washer needs you', 'warn'));
  else if (stateOf(hass, c.laundry) === 'on') chips.push(chip('mdi:basket-unfill', 'Laundry waiting · tap when emptied', 'warn', 'emptied'));
  else if (op === 'finished') chips.push(chip('mdi:check-circle', 'Wash done', 'good'));

  const person = stateOf(hass, c.person);
  if (!isMissing(person)) chips.push(chip('mdi:account', person === 'home' ? 'Home' : person === 'not_home' ? 'Away' : cap(person), person === 'home' ? 'good' : ''));
  chips.push(
    stateOf(hass, c.guest) === 'on' ? chip('mdi:account-group', 'Guest mode on', 'live', 'guest') : chip('mdi:account-group-outline', 'Guest mode off', '', 'guest'),
  );

  return `<div><div class="greet">${esc(greeting)}${firstName ? ', ' + esc(firstName) : ''}</div><div class="clk">${esc(clock.time)}</div><div class="dt">${esc(clock.date)}</div></div> <div class="hr"><div class="wxn" data-a="info" data-e="${esc(c.weather)}"><ha-icon icon="${weatherIcon(weather)}"></ha-icon><div><b>${Number.isFinite(temp) ? Math.round(temp) : '–'}°</b><span>${esc(WEATHER_NAMES[weather] || cap(String(weather).replace(/-/g, ' ')))}${humidity != null ? ' · ' + Math.round(humidity) + '% humidity' : ''}</span></div></div> <div class="chips">${chips.join('')}</div></div>`;
}

// Dial ring: -130° to 130°, showing 10–30 °C.
export const DIAL_FROM = -130;
export const DIAL_TO = 130;
export const dialAngle = (t) => DIAL_FROM + 260 * clamp((t - 10) / 20, 0, 1);

/** One thermostat dial. `target` overrides the thermostat's target (one just set, not yet confirmed). */
function dial(hass, room, target) {
  const t = readThermostat(hass, room.entity);
  if (target != null) t.target = target;
  let ticks = '';
  for (let deg = 10; deg <= 30; deg += 2) {
    const a = dialAngle(deg);
    const p1 = polar(100, 100, 86, a);
    const p2 = polar(100, 100, deg % 10 == 0 ? 74 : 79, a);
    ticks += `<line x1="${p1[0].toFixed(1)}" y1="${p1[1].toFixed(1)}" x2="${p2[0].toFixed(1)}" y2="${p2[1].toFixed(1)}" stroke="#fff" stroke-width="${deg % 10 == 0 ? 2.2 : 1.3}" opacity=".35"/>`;
  }
  const dot = polar(100, 100, 96, dialAngle(t.target ?? 10));
  const end = t.current != null ? Math.max(dialAngle(t.current), -129) : -129;
  const ring = arcPath(100, 100, 96, DIAL_FROM, DIAL_TO);
  return `<div class="dc ${t.off ? 'off' : ''}"><div class="dn" data-a="info" data-e="${esc(room.entity)}">${esc(room.name)}</div><div class="dial"><svg viewBox="0 0 200 200"> ${t.heating ? `<circle class="halo" cx="100" cy="100" r="92" fill="${t.color}" opacity=".2"/>` : ''} <path d="${ring}" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity=".14"/> ${t.current != null ? `<path d="${arcPath(100, 100, 96, DIAL_FROM, end)}" fill="none" stroke="${t.color}" stroke-width="13" stroke-linecap="round" style="filter:drop-shadow(0 0 6px ${t.color})"/>` : ''} ${ticks}${t.target != null ? `<circle class="mk" cx="${dot[0].toFixed(1)}" cy="${dot[1].toFixed(1)}" r="8" fill="#fff" stroke="${t.color}" stroke-width="4"/>` : ''} <text x="100" y="112" text-anchor="middle" font-size="46" font-weight="200" fill="#fff">${t.current == null ? '–' : oneDecimal(t.current)}<tspan font-size="20" dy="-17">°</tspan></text> <text class="tg" x="100" y="136" text-anchor="middle" font-size="15" fill="#fff" opacity=".75">${t.off ? 'OFF' : t.target != null ? 'target ' + oneDecimal(t.target) + '°' : ''}</text> <path class="hit" data-e="${esc(room.entity)}" d="${ring}" fill="none" stroke="transparent" stroke-width="36" stroke-linecap="round" pointer-events="stroke"/> </svg></div><div class="dctl"><button class="rb" data-a="tstep" data-e="${esc(room.entity)}" data-d="-1" aria-label="Lower">−</button><button class="rb" data-a="tstep" data-e="${esc(room.entity)}" data-d="1" aria-label="Raise">+</button></div></div>`;
}

/** Thermostat dials. `targets`: entity → target just set. */
export const climateSection = (hass, c, targets) =>
  `<div class="ttl"><span><ha-icon icon="mdi:thermostat"></ha-icon>Climate</span><span>drag a ring to set</span></div><div class="dials">${c.climates.map((room) => dial(hass, room, targets[room.entity] ? targets[room.entity].v : null)).join('')}</div>`;

/** Room tiles: tap to toggle the light. */
export function roomsSection(hass, c) {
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
export function actionsSection(hass, c) {
  const buttons = c.actions
    .map(
      (a) =>
        `<button class="abtn ${stateOf(hass, a.script) === 'on' ? 'run' : ''}" style="--ac:${esc(a.color || '#fff')}" data-a="script" data-e="${esc(a.script)}" data-n="${esc(a.name)}" data-c="${a.confirm ? 1 : 0}"><ha-icon icon="${esc(a.icon)}"></ha-icon>${esc(a.name)}</button>`,
    )
    .join('');
  return `<div class="ttl"><span><ha-icon icon="mdi:gesture-tap-button"></ha-icon>Quick actions</span></div><div class="grid2">${buttons}</div>`;
}

/** Robot vacuum: state, battery, this clean's area and time; start, or stop and go home. `busy`: short text after a press. */
export function vacuumSection(hass, c, busy) {
  const v = readVacuum(hass, c.vacuum, c.vacuum_status);
  const battery = numberOf(hass, c.vacuum_battery);
  const area = numberOf(hass, c.vacuum_area);
  const time = numberOf(hass, c.vacuum_time);
  const line = [];
  if (battery != null) line.push(Math.round(battery) + '% battery');
  if (v.cleaning && area != null) line.push((area / 100).toFixed(1) + ' m²');
  if (v.cleaning && time != null) line.push(Math.max(1, Math.round(time / 60)) + ' min');
  return `<div class="ttl"><span><ha-icon icon="mdi:robot-vacuum"></ha-icon>Robot vacuum</span><button class="lnk" data-a="nav" data-p="${esc(c.vacuum_path)}">Open</button></div> <div class="vac"><svg class="bot ${v.cleaning ? 'on' : ''}" viewBox="0 0 64 64" data-a="info" data-e="${esc(c.vacuum)}"><circle cx="32" cy="34" r="30" fill="${v.color}" opacity="${v.cleaning ? '.3' : '.14'}"/>${robotBody(v.color)}</svg> <div class="vt" data-a="info" data-e="${esc(c.vacuum)}"><div class="big" style="color:${v.color}">${esc(busy || v.text)}</div><div class="sub">${esc(line.join(' · '))}</div></div> <button class="pb ${v.cleaning ? 'home' : 'go'}" data-a="vgo"><ha-icon icon="${v.cleaning ? 'mdi:home-import-outline' : 'mdi:play'}"></ha-icon>${v.cleaning ? 'Stop &amp; go home' : 'Start cleanup'}</button></div>`;
}

/** Now playing, player buttons and volume. */
export function musicSection(hass, c) {
  const p = readPlayer(hass, c.player);
  return `${p.art ? `<div class="artbg" style="background-image:url('${esc(p.art)}')"></div>` : ''} <div class="ttl" style="position:relative"><span>${p.playing ? `<span class="eq">${eqBars()}</span>` : '<ha-icon icon="mdi:music"></ha-icon>'}${esc(c.player_name)} music</span><button class="lnk" data-a="nav" data-p="/living-room/music">Panel</button></div> <div class="mrow"><div class="art" data-a="lib">${p.art ? `<img src="${esc(p.art)}" alt="">` : '<ha-icon icon="mdi:music"></ha-icon>'}</div> <div class="vt" data-a="info" data-e="${esc(c.player)}"><div class="big">${esc(p.title)}</div><div class="sub">${esc(p.subtitle)}</div></div> <button class="libb" data-a="lib"><ha-icon icon="mdi:music-box-multiple"></ha-icon>Choose music</button></div> <div class="mctl"><button class="rb" data-a="mp" data-s="media_previous_track" aria-label="Previous">${ICONS.prev}</button> <button class="rb big" data-a="mp" data-s="media_play_pause" aria-label="Play or pause">${p.playing ? ICONS.pause : ICONS.play}</button> <button class="rb" data-a="mp" data-s="media_next_track" aria-label="Next">${ICONS.next}</button> <div class="vol"><button class="rb" data-a="mute" aria-label="Mute">${p.muted ? ICONS.muted : ICONS.sound}</button> <input class="sl vsl" type="range" min="0" max="100" step="1" value="${p.volume ?? 0}" style="--p:${p.volume ?? 0}%" ${p.volume == null ? 'disabled' : ''} aria-label="Volume"></div></div>`;
}

/** Lock button, front door, smoke detector and curtains. */
export function securitySection(hass, c) {
  const lock = stateOf(hass, c.lock);
  // The lock button says "Tap twice to unlock", but one tap unlocks (kept as it was).
  const lockButton =
    lock === 'unlocked'
      ? '<button class="lockb un" data-a="lock"><ha-icon icon="mdi:lock-open-variant"></ha-icon><div><b>Unlocked</b><span>Tap to lock</span></div></button>'
      : lock === 'locked'
        ? '<button class="lockb " data-a="unlock"><ha-icon icon="mdi:lock"></ha-icon><div><b>Locked</b><span>Tap twice to unlock</span></div></button>'
        : `<button class="lockb un" data-a="info" data-e="${esc(c.lock)}"><ha-icon icon="mdi:lock-clock"></ha-icon><div><b>${esc(cap(lock))}</b><span>Smart lock</span></div></button>`;
  const door = stateOf(hass, c.door) === 'on';
  const smoke = stateOf(hass, c.smoke) === 'on';
  const curtains = c.curtains
    .map((cur) => {
      const pos = attrOf(hass, cur.entity, 'current_position');
      const state = stateOf(hass, cur.entity);
      const button = (service, label, icon) =>
        `<button class="rb" data-a="cover" data-s="${service}" data-e="${esc(cur.entity)}" aria-label="${label}"><ha-icon icon="${icon}"></ha-icon></button>`;
      return `<div class="cur"><ha-icon icon="${state === 'closed' ? 'mdi:curtains-closed' : 'mdi:curtains'}"></ha-icon><div class="cn" data-a="info" data-e="${esc(cur.entity)}">${esc(cur.name)}<small>${pos != null ? (pos >= 99 ? 'Open' : pos <= 1 ? 'Closed' : pos + '% open') : esc(cap(state))}</small></div> ${button('open_cover', 'Open', 'mdi:arrow-expand-horizontal')} ${button('stop_cover', 'Stop', 'mdi:pause')} ${button('close_cover', 'Close', 'mdi:arrow-collapse-horizontal')}</div>`;
    })
    .join('');
  return `<div class="ttl"><span><ha-icon icon="mdi:shield-home"></ha-icon>Home &amp; security</span></div>${lockButton} <div class="grid2" style="margin-top:${u(1.4)}"><div class="st ${door ? 'warn' : ''}" data-a="info" data-e="${esc(c.door)}"><ha-icon icon="${door ? 'mdi:door-open' : 'mdi:door-closed'}"></ha-icon><div><b>${door ? 'Open' : 'Closed'}</b>Front door</div></div> <div class="st ${smoke ? 'warn' : ''}" data-a="info" data-e="${esc(c.smoke)}"><ha-icon icon="${smoke ? 'mdi:fire-alert' : 'mdi:smoke-detector-variant'}"></ha-icon><div><b>${smoke ? 'SMOKE' : 'Clear'}</b>Smoke</div></div></div>${curtains}`;
}

/** Weather now (outside sensor first, else the forecast entity) and the next five days. */
export function weatherSection(hass, c, forecast) {
  const state = stateOf(hass, c.weather);
  const a = (stateObj(hass, c.weather) || {}).attributes || {};
  const temp = numberOf(hass, c.outside_temp);
  const hum = numberOf(hass, c.outside_hum);
  const lang = (hass.locale && hass.locale.language) || 'en-GB';
  const days = (forecast || [])
    .slice(0, 5)
    .map((d) => {
      let day = '';
      try {
        day = new Intl.DateTimeFormat(lang, { weekday: 'short', timeZone: c.time_zone }).format(new Date(d.datetime));
      } catch (e) {
        day = '';
      }
      return `<div class="fd"><span>${esc(day)}</span><ha-icon icon="${weatherIcon(d.condition)}"></ha-icon><b>${d.temperature != null ? Math.round(d.temperature) + '°' : '–'}</b><i>${d.templow != null ? Math.round(d.templow) + '°' : ''}</i></div>`;
    })
    .join('');
  const details = [
    a.wind_speed != null ? `Wind ${Math.round(a.wind_speed)} ${a.wind_speed_unit || 'm/s'}` : '',
    hum != null ? `Humidity ${Math.round(hum)}%` : a.humidity != null ? `Humidity ${Math.round(a.humidity)}%` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return `<div class="ttl"><span><ha-icon icon="mdi:weather-partly-cloudy"></ha-icon>Weather</span></div> <div class="wnow" data-a="info" data-e="${esc(c.weather)}"><ha-icon icon="${weatherIcon(state)}"></ha-icon><div><b>${temp != null ? oneDecimal(temp) : a.temperature != null ? oneDecimal(parseFloat(a.temperature)) : '–'}°</b><span>${esc(WEATHER_NAMES[state] || cap(state))} outside</span><small>${esc(details)}</small></div></div> ${days ? `<div class="fc">${days}</div>` : ''}`;
}

/** Home health lines. `h` from readHealth. */
export function healthSection(hass, c, h) {
  const lock = stateOf(hass, c.lock);
  const smoke = stateOf(hass, c.smoke) === 'on';
  const line = (icon, html, cls) => `<div class="hl ${cls || ''}"><ha-icon icon="${icon}"></ha-icon><span>${html}</span></div>`;
  return `<div class="ttl"><span><ha-icon icon="mdi:heart-pulse"></ha-icon>Home health</span></div> ${line('mdi:lightbulb-group', `<b>${h.li}</b> lights on`)}${line('mdi:toggle-switch', `<b>${h.sw}</b> switches on`)} ${line('mdi:robot', `<b>${h.au}</b> of ${h.aut} automations active`)}${line('mdi:package-up', `<b>${h.up}</b> updates pending`, h.up ? 'warn' : '')} ${line('mdi:lan-disconnect', `<b>${h.un}</b> entities unavailable`, h.un > 50 ? 'warn' : '')} ${line(h.low.length ? 'mdi:battery-alert' : 'mdi:battery-check', h.low.length ? '<b>Low battery:</b> ' + esc(h.low.join(', ')) : 'All batteries healthy', h.low.length ? 'warn' : '')} ${line(lock === 'unlocked' ? 'mdi:lock-open-variant' : 'mdi:lock', lock === 'unlocked' ? 'Smart lock is <b>unlocked</b>' : 'Smart lock is secured', lock === 'unlocked' ? 'warn' : '')} ${line(smoke ? 'mdi:fire-alert' : 'mdi:smoke-detector-variant', smoke ? '<b>Smoke detected</b>' : 'No smoke detected', smoke ? 'bad' : '')}`;
}

/**
 * Temperature chart of the last 24 hours, with a legend of the current temperatures.
 * `hist`: { r: HA's history answer, start, end (ms), err } or null while loading.
 */
export function historySection(hass, c, hist) {
  const title = '<div class="ttl"><span><ha-icon icon="mdi:chart-line"></ha-icon>Temperatures · last 24 h</span></div>';
  const legend = `<div class="leg">${c.history
    .map((h) => {
      const now = numberOf(hass, h.entity);
      return `<span data-a="info" data-e="${esc(h.entity)}" style="cursor:pointer"><i style="background:${h.color}"></i>${esc(h.name)} <b>${now != null ? oneDecimal(now) + '°' : '–'}</b></span>`;
    })
    .join('')}</div>`;
  if (!hist) return title + '<div class="msg">Loading history…</div>' + legend;

  // Points [time, °C] per sensor; the line goes on to now at the last reading.
  const series = c.history.map((h) => {
    const pts = [];
    ((hist.r && hist.r[h.entity]) || []).forEach((s) => {
      const v = parseFloat(s.s != null ? s.s : s.state);
      const t = s.lu != null ? 1e3 * s.lu : Date.parse(s.last_updated || s.last_changed);
      if (Number.isFinite(v) && Number.isFinite(t)) pts.push([Math.max(t, hist.start), v]);
    });
    if (numberOf(hass, h.entity) != null && pts.length) pts.push([hist.end, pts[pts.length - 1][1]]);
    return { h, pts };
  });
  const values = [];
  series.forEach((s) => s.pts.forEach((p) => values.push(p[1])));
  if (!values.length) return title + `<div class="msg">${hist.err ? 'History unavailable' : 'No history yet'}</div>` + legend;

  // Scale: whole degrees with a margin, at least 4 degrees tall; grid every 1, 2 or 5 degrees.
  let lo = Math.floor(Math.min.apply(null, values) - 1);
  let hi = Math.ceil(Math.max.apply(null, values) + 1);
  if (hi - lo < 4) {
    hi += 2;
    lo -= 2;
  }
  const y = (t) => (((hi - t) / (hi - lo)) * 300).toFixed(1);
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

