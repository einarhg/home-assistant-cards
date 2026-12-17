// Reads HA states into what the two pages show. No HTML here.

import { tempColor } from '../../shared/dial.js';
import { attrOf, numberOf, stateObj, stateOf, stateText } from '../../shared/ha.js';
import { readPlayer } from '../../shared/music.js';
import { clamp } from '../../shared/num.js';
import { skyGradient, skyPhase } from '../../shared/sky.js';
import { clock } from '../../shared/time.js';
import { isCleaning } from '../../shared/vacuum.js';
import { WASHER, readWasher, secondsLeft, timeLeft } from '../../shared/washer.js';
import { weatherIcon } from '../../shared/weather.js';

/**
 * The header chips, left to right: weather, washer, door lock, music. Each { icon, text, cls, act }, where
 * act is what a tap does: { act, ent } or { act, path }, or null.
 */
function chips(hass, c) {
  const out = [];
  const outside = numberOf(hass, c.outside_temp);
  out.push({ icon: weatherIcon(stateOf(hass, c.weather)), text: `${outside == null ? '–' : Math.round(outside)}°`, cls: '', act: null });

  const w = readWasher(hass, { ...WASHER, op: c.washer });
  const left = timeLeft(secondsLeft(hass, c.washer_remaining));
  const more = { act: 'more', ent: c.washer };
  const washer = (icon, text, cls, act = more) => out.push({ icon, text, cls, act });
  if (w.run) washer('mdi:washing-machine', `Washing${left ? ` · ${left}` : ''}`, 'live');
  else if (stateOf(hass, c.laundry) === 'on') washer('mdi:washing-machine-alert', 'Laundry waiting', 'warn lwp', { act: 'laundry' });
  else if (w.finished) washer('mdi:washing-machine', 'Wash done', 'good');
  else if (w.pause) washer('mdi:pause-circle', 'Washer paused', 'warn');
  else if (w.error) washer('mdi:washing-machine-alert', 'Washer error', 'warn');
  else if (w.op === 'actionrequired') washer('mdi:washing-machine-alert', 'Washer needs you', 'warn');
  else if (w.op === 'delayedstart') washer('mdi:timer-outline', 'Wash scheduled', '');
  else if (w.op === 'ready') washer('mdi:washing-machine', 'Washer on', '');
  else washer('mdi:washing-machine-off', 'Washer off', '');

  const lock = stateOf(hass, c.lock);
  const tapLock = { act: 'lock' };
  if (lock === 'unlocked') out.push({ icon: 'mdi:lock-open-variant', text: 'Door unlocked', cls: 'warn', act: tapLock });
  else if (lock === 'locked') out.push({ icon: 'mdi:lock', text: 'Door locked', cls: '', act: tapLock });
  else if (lock === 'locking' || lock === 'unlocking') out.push({ icon: 'mdi:lock-clock', text: lock === 'locking' ? 'Locking…' : 'Unlocking…', cls: 'live', act: null });
  else if (lock === 'jammed') out.push({ icon: 'mdi:lock-alert', text: 'Lock jammed', cls: 'warn', act: tapLock });

  const player = stateObj(hass, c.player);
  const toMusic = { act: 'nav', path: 'music' };
  if (player && player.state === 'playing') out.push({ icon: 'mdi:music', text: (player.attributes.media_title || 'Playing').slice(0, 22), cls: 'live', act: toMusic });
  else out.push({ icon: 'mdi:music', text: 'Music', cls: '', act: toMusic });
  return out;
}

/** The thermostat: current and target temperature (`pending` while a new target is on its way), mode. */
function thermostat(hass, c, pending) {
  const st = stateObj(hass, c.climate);
  const a = st ? st.attributes : {};
  const current = a.current_temperature != null ? parseFloat(a.current_temperature) : null;
  const target = pending != null ? pending : a.temperature != null ? parseFloat(a.temperature) : null;
  const mode = st ? st.state : 'unavailable';
  return {
    current,
    target,
    mode,
    heating: a.hvac_action === 'heating',
    off: mode === 'off' || mode === 'unavailable',
    color: tempColor(current),
    modes: (a.hvac_modes || c.hvac_modes).filter((m) => c.hvac_modes.indexOf(m) > -1),
  };
}

/** The room light: on, brightness 0–100, its colour (warm white when it has none), name. */
function light(hass, c) {
  const st = stateObj(hass, c.light);
  const on = !!st && st.state === 'on';
  const a = st ? st.attributes : {};
  const color = a.rgb_color && a.rgb_color.length === 3 ? `rgb(${a.rgb_color.join(',')})` : '#ffc861';
  return {
    on,
    pct: on ? (a.brightness != null ? Math.round((a.brightness / 255) * 100) : 100) : 0,
    color,
    name: attrOf(hass, c.light, 'friendly_name') || 'Living room',
  };
}

/** What the big idle clock shows below the time. */
export function readIdle(hass, c) {
  const inside = attrOf(hass, c.climate, 'current_temperature');
  return {
    clock: clock(c.time_zone, hass),
    weatherIcon: weatherIcon(stateOf(hass, c.weather)),
    outside: numberOf(hass, c.outside_temp),
    inside: inside != null ? parseFloat(inside) : null,
    laundry: stateOf(hass, c.laundry) === 'on',
  };
}

/** Everything the home page shows. `pending` is a target temperature just set here; `history` the humidity line. */
export function readHome(hass, c, pending, history) {
  const sw = (id) => stateOf(hass, id) === 'on';
  return {
    clock: clock(c.time_zone, hass),
    background: skyGradient(skyPhase(attrOf(hass, c.sun, 'elevation'))),
    chips: chips(hass, c),
    thermostat: thermostat(hass, c, pending),
    light: light(hass, c),
    scenes: c.scenes || [],
    scooter: c.scooter ? { on: sw(c.scooter), name: attrOf(hass, c.scooter, 'friendly_name') || 'Charge scooter' } : null,
    cleaning: isCleaning(hass, c.vacuum, c.vacuum_status),
    vacuumText: stateText(stateOf(hass, c.vacuum_status)),
    goodnight: { on: sw(c.goodnight), name: attrOf(hass, c.goodnight, 'friendly_name') || 'Goodnight' },
    humidity: numberOf(hass, c.humidity),
    history: history || [],
    smoke: sw(c.smoke),
  };
}

/** Everything the music page shows. */
export function readMusic(hass, c) {
  const p = readPlayer(hass, c.player);
  const a = (stateObj(hass, c.player) || {}).attributes || {};
  const duration = parseFloat(a.media_duration);
  const position = parseFloat(a.media_position);
  return {
    ...p,
    background: skyGradient(skyPhase(attrOf(hass, c.sun, 'elevation'))),
    duration,
    position,
    progress: Number.isFinite(duration) && Number.isFinite(position) && duration > 0 ? clamp((position / duration) * 100, 0, 100) : 0,
    name: a.friendly_name || 'Speaker',
    stateText: stateText(p.state),
    pick: p.state !== 'playing' && p.state !== 'paused', // offer "Choose music"
    smoke: stateOf(hass, c.smoke) === 'on',
  };
}

/** Where the track is now (seconds): its reported position plus the time since, while playing. Null when unknown. */
export function playPosition(hass, id) {
  const a = (stateObj(hass, id) || {}).attributes || {};
  const duration = parseFloat(a.media_duration);
  let position = parseFloat(a.media_position);
  if (!Number.isFinite(duration) || !Number.isFinite(position)) return null;
  if (stateOf(hass, id) === 'playing' && a.media_position_updated_at) {
    const since = (Date.now() - Date.parse(a.media_position_updated_at)) / 1e3;
    if (Number.isFinite(since) && since > 0) position += since;
  }
  return { position: clamp(position, 0, duration), duration };
}
