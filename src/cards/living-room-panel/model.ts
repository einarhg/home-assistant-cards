// Reads HA states into what the two pages show. No HTML here.

import { outsideReading } from '../../shared/outside.ts';
import { readThermostat } from '../../shared/dial.ts';
import { attrOf, stateObj, stateOf, stateText } from '../../shared/ha.ts';
import type { HassStates } from '../../shared/ha.ts';
import type { PlayerHass } from '../../shared/music/model.ts';
import type { LivingConfig } from './config.ts';
import { roomReadings } from '../../shared/house.ts';
import { brightnessPct, brightnessTargets, lightColor, lightRgb } from '../../shared/lights.ts';
import { readPlayer } from '../../shared/music.ts';
import { skyGradient, skyPhase } from '../../shared/sky.ts';
import { clock } from '../../shared/time.ts';
import { isCleaning } from '../../shared/vacuum.ts';
import { WASHER, readWasher, secondsLeft, timeLeft } from '../../shared/washer.ts';
import { weatherIcon } from '../../shared/weather.ts';

/**
 * The header chips, left to right: weather, washer, door lock, music. Each { icon, text, cls, act }, where
 * act is what a tap does: { act, ent } or { act, path }, or null.
 */
type LivingStates = PlayerHass & { locale?: { language?: string } };
interface ChipAction {
  act: string;
  ent?: string | undefined;
  path?: string;
}
interface HeaderChip {
  icon: string;
  text: string;
  cls: string;
  act: ChipAction | null;
}

function chips(hass: LivingStates | undefined, c: LivingConfig) {
  const out: HeaderChip[] = [];
  const { temp: outside, fallback } = outsideReading(hass, c);
  if (c.weather || c.outside_temp) out.push({ icon: weatherIcon(stateOf(hass, c.weather)), text: `${outside == null ? '–' : Math.round(outside)}°${fallback && outside != null ? ' forecast' : ''}`, cls: fallback ? 'warn' : '', act: null });

  const w = readWasher(hass, { ...WASHER, op: c.washer });
  const left = timeLeft(secondsLeft(hass, c.washer_remaining));
  const more = { act: 'more', ent: c.washer };
  const washer = (icon: string, text: string, cls: string, act: ChipAction = more) => c.washer && out.push({ icon, text, cls, act });
  if (w.run) washer('mdi:washing-machine', `Washing${left ? ` · ${left}` : ''}`, 'live');
  else if (stateOf(hass, c.laundry) === 'on') washer('mdi:washing-machine-alert', 'Laundry waiting', 'warn lwp', { act: 'laundry' });
  else if (w.finished) washer('mdi:washing-machine', 'Wash done', 'good');
  else if (w.pause) washer('mdi:pause-circle', 'Washer paused', 'warn');
  else if (w.error) washer('mdi:washing-machine-alert', 'Washer error', 'warn');
  else if (w.op === 'actionrequired') washer('mdi:washing-machine-alert', 'Washer needs you', 'warn');
  else if (w.op === 'delayedstart') washer('mdi:timer-outline', 'Wash scheduled', '');
  else if (w.op === 'ready') washer('mdi:washing-machine', 'Washer on', '');
  else if (w.op === 'unavailable' || w.op === 'unknown') washer('mdi:washing-machine-alert', 'Washer offline', 'warn');
  else washer('mdi:washing-machine-off', 'Washer off', '');

  const lock = stateOf(hass, c.lock);
  if (lock === 'unlocked') out.push({ icon: 'mdi:lock-open-variant', text: 'Tap to lock', cls: 'warn', act: { act: 'lock' } });
  else if (lock === 'locked') out.push({ icon: 'mdi:lock', text: 'Tap to unlock', cls: '', act: { act: 'unlock' } });
  else if (lock === 'locking' || lock === 'unlocking') out.push({ icon: 'mdi:lock-clock', text: lock === 'locking' ? 'Locking…' : 'Unlocking…', cls: 'live', act: null });
  else if (lock === 'jammed') out.push({ icon: 'mdi:lock-alert', text: 'Lock jammed', cls: 'warn', act: { act: 'more', ent: c.lock } });
  else if (c.lock) out.push({ icon: 'mdi:lock-alert', text: 'Lock offline', cls: 'warn', act: null });
  if (c.smoke && !['on', 'off'].includes(stateOf(hass, c.smoke))) out.push({ icon: 'mdi:smoke-detector-alert', text: 'Smoke detector offline', cls: 'warn', act: null });

  const player = stateObj(hass, c.player);
  const toMusic = { act: 'nav', path: 'music' };
  if (player && player.state === 'playing') out.push({ icon: 'mdi:music', text: String(player.attributes?.media_title || 'Playing').slice(0, 22), cls: 'live', act: toMusic });
  else if (c.player) out.push({ icon: 'mdi:music', text: 'Music', cls: '', act: toMusic });
  return out;
}

/** The thermostat: current and target temperature (`pending` while a new target is on its way), mode. */
function thermostat(hass: HassStates | undefined, c: LivingConfig, pending: number | null) {
  const st = stateObj(hass, c.climate);
  const reportedModes = st?.attributes?.hvac_modes;
  const modes = Array.isArray(reportedModes) ? reportedModes : c.hvac_modes;
  return {
    ...readThermostat(hass, c.climate, pending),
    mode: st ? st.state : 'unavailable',
    modes: modes.filter((mode: unknown): mode is string => typeof mode === 'string' && c.hvac_modes.includes(mode)),
  };
}

/** The room light: on, brightness 0–100, its colour (warm white when it has none; also as [r, g, b]), name. */
function light(hass: HassStates | undefined, c: LivingConfig) {
  const state = stateOf(hass, c.light);
  const offline = state !== 'on' && state !== 'off';
  return {
    on: state === 'on',
    offline,
    dimmable: !offline && !!c.light && brightnessTargets(hass, [c.light]).length > 0,
    pct: brightnessPct(hass, c.light),
    color: lightColor(hass, c.light),
    rgb: lightRgb(hass, c.light),
    name: attrOf(hass, c.light, 'friendly_name') || c.name,
  };
}

/** Everything the home page shows. `pending` is a target temperature just set here; `history` the humidity line. */
export function readHome(
  hass: LivingStates | undefined, c: LivingConfig, pending: number | null,
  history: number[] | null | undefined, vacuumPending: string,
) {
  const sw = (id?: string) => stateOf(hass, id) === 'on';
  return {
    clock: clock(c.time_zone, hass),
    background: skyGradient(skyPhase(attrOf(hass, c.sun, 'elevation'))),
    chips: chips(hass, c),
    thermostat: thermostat(hass, c, pending),
    light: light(hass, c),
    scenes: c.scenes || [],
    scooter: c.scooter ? { on: sw(c.scooter), name: attrOf(hass, c.scooter, 'friendly_name') || 'Charge scooter' } : null,
    cleaning: isCleaning(hass, c.vacuum, c.vacuum_status),
    vacuumText: vacuumPending || stateText(stateOf(hass, c.vacuum_status)),
    goodnight: { on: sw(c.goodnight), name: attrOf(hass, c.goodnight, 'friendly_name') || 'Goodnight' },
    humidity: roomReadings(hass, c).humidity,
    history: history || [],
    smoke: sw(c.smoke),
  };
}

/** Everything the music page shows. */
/** The music page: the speaker (the shared player reads the rest), the sky behind it, smoke. */
export function readMusic(hass: LivingStates | undefined, c: LivingConfig) {
  return {
    art: readPlayer(hass, c.player).art,
    background: skyGradient(skyPhase(attrOf(hass, c.sun, 'elevation'))),
    smoke: stateOf(hass, c.smoke) === 'on',
  };
}
