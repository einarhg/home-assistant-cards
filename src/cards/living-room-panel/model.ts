// Reads HA states into what each page shows. No HTML here.

import { outsideReading } from '../../features/weather/outside.ts';
import { activePlex } from '../../features/films/plex.ts';
import { readThermostat } from '../../ui/dial.ts';
import { attrOf, isMissing, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import type { PlayerHass } from '../../features/music/model.ts';
import type { LivingConfig } from './config.ts';
import { roomReadings } from '../../home/house.ts';
import { brightnessPct, brightnessTargets, fixtureState, hasColorTemp, lightColor, lightMembers, lightRgb } from '../../devices/light/lights.ts';
import { readPlayer } from '../../features/music/music.ts';
import { profile } from '../../home/profile.ts';
import { roomScenes } from '../../devices/light/scenes.ts';
import { skyGradient, skyPhase } from '../../ui/sky.ts';
import { clock } from '../../core/time.ts';
import { isCleaning, statusWords } from '../../devices/vacuum/vacuum.ts';
import { WASHER, readWasher, secondsLeft, timeLeft } from '../../devices/appliance/washer.ts';
import { weatherIcon } from '../../features/weather/weather.ts';

/**
 * The header chips, left to right: weather, the washer while it has something to say, a smoke detector that is
 * offline, and music while nothing is loaded (else the player is on the page). Each { icon, text, cls, act },
 * where act is what a tap does: { act, ent } or { act, path }, or null.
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

  if (c.smoke && !['on', 'off'].includes(stateOf(hass, c.smoke))) out.push({ icon: 'mdi:smoke-detector-alert', text: 'Smoke detector offline', cls: 'warn', act: null });

  if (c.player && readPlayer(hass, c.player).idle) out.push({ icon: 'mdi:music', text: 'Music', cls: '', act: { act: 'nav', path: 'music' } });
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

/**
 * The lamps a room's light group covers, as the floor plan knows them, each with what the Home Map shows for it:
 * the room's own lamps, then lamps elsewhere whose bulbs are all in the group (a hallway lamp, say).
 */
function roomLamps(hass: HassStates | undefined, light?: string) {
  const inGroup = new Set(lightMembers(hass, light ? [light] : []));
  const own = Object.keys(profile.rooms).find((id) => profile.rooms[id]?.light === light);
  const lampsOf = (id: string) => (profile.plan.rooms[id]?.fixtures ?? []).filter((lamp) => lamp.ids.length);
  const elsewhere = Object.keys(profile.plan.rooms).filter((id) => id !== own).flatMap(lampsOf)
    .filter((lamp) => lightMembers(hass, lamp.ids).every((id) => inGroup.has(id)));
  return [...(own ? lampsOf(own) : []), ...elsewhere].map(({ name, icon = 'mdi:lightbulb', ids }) =>
    ({ name, icon, ids, dimmable: brightnessTargets(hass, ids).length > 0, ...fixtureState(hass, { ids }) }));
}

/** Behind and over every page: the sky, and the smoke warning. */
const backdrop = (hass: HassStates | undefined, c: LivingConfig) => ({
  background: skyGradient(skyPhase(attrOf(hass, c.sun, 'elevation'))),
  smoke: stateOf(hass, c.smoke) === 'on',
});

/** Everything the home page shows. `pending` is a target temperature just set here; `history` the humidity line. */
export function readHome(
  hass: LivingStates | undefined, c: LivingConfig, pending: number | null,
  history: number[] | null | undefined, vacuumPending: string,
) {
  const sw = (id?: string) => stateOf(hass, id) === 'on';
  const robot = stateOf(hass, c.vacuum_status);
  return {
    page: 'home' as const,
    ...backdrop(hass, c),
    clock: clock(c.time_zone, hass),
    chips: chips(hass, c),
    thermostat: thermostat(hass, c, pending),
    light: light(hass, c),
    lamps: roomLamps(hass, c.light),
    scenes: c.scenes || [],
    scooter: c.scooter ? { on: sw(c.scooter), name: attrOf(hass, c.scooter, 'friendly_name') || 'Charge scooter' } : null,
    cleaning: isCleaning(hass, c.vacuum, c.vacuum_status),
    vacuumText: vacuumPending || (isMissing(robot) ? '–' : statusWords(hass, c.vacuum, robot)),
    goodnight: { on: sw(c.goodnight), name: attrOf(hass, c.goodnight, 'friendly_name') || 'Goodnight' },
    // the player while something is loaded, in the humidity's place
    player: c.player && !readPlayer(hass, c.player).idle ? c.player : null,
    humidity: roomReadings(hass, c).humidity,
    history: history || [],
  };
}

/** The Lights page: every lamp, the warmth of the lit ones that have it, and all the room's scenes. */
export function readLights(hass: LivingStates | undefined, c: LivingConfig) {
  const lamps = roomLamps(hass, c.light);
  const ids = lamps.flatMap((lamp) => lamp.ids).filter((id) => stateOf(hass, id) === 'on' && hasColorTemp(hass, id));
  const read = (name: string, fallback: number) => ids.map((id) => Number(attrOf(hass, id, name)) || fallback);
  const lo = Math.min(...read('min_color_temp_kelvin', 2000));
  const hi = Math.max(...read('max_color_temp_kelvin', 6500));
  const now = read('color_temp_kelvin', 0).filter((kelvin) => kelvin > 0);
  const kelvin = now.length ? now.reduce((sum, v) => sum + v, 0) / now.length : lo;
  return {
    page: 'lights' as const,
    ...backdrop(hass, c),
    name: c.name,
    lamps,
    warmth: ids.length ? { ids, lo, hi, level: Math.round(((kelvin - lo) / (hi - lo || 1)) * 100) } : null,
    scenes: hass ? roomScenes(hass, { name: c.name, scenes: c.scene_prefix }) : [],
  };
}

/** The Movie night page: the shared menu draws itself. */
export const readMovie = (hass: LivingStates | undefined, c: LivingConfig) => ({ page: 'movie' as const, ...backdrop(hass, c) });

/** The music page: the speaker's cover art (the shared player reads the rest), or Plex while it plays on the TV. */
export const readMusic = (hass: LivingStates | undefined, c: LivingConfig) =>
  ({ page: 'music' as const, ...backdrop(hass, c), art: readPlayer(hass, c.player).art, plex: activePlex(hass, c.plex, c.tv) ?? null });
