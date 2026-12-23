// Reads HA states into what each page shows. No HTML here.

import { attrOf, isMissing, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { clock } from '../../core/time.ts';
import { isWaiting, noteOf, readAppliance } from '../../devices/appliance/index.ts';
import { readThermostat } from '../../devices/climate/thermostat.ts';
import { lampState } from '../../devices/light/lamps.ts';
import { brightnessPct, brightnessTargets, hasColorTemp, lightColor, lightMembers, lightRgb } from '../../devices/light/lights.ts';
import { roomScenes } from '../../devices/light/scenes.ts';
import { filmOn, filmSetup } from '../../devices/player/film.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import { readVacuum, roomZones } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { readPlayer } from '../../features/music/music.ts';
import { weatherIcon } from '../../devices/weather.ts';
import { actionsOn, devicesOf, floorOf, mainPlayer } from '../../home/home.ts';
import type { Home, Room } from '../../home/home.ts';
import { outsideReading, roomReadings } from '../../home/rooms.ts';
import { skyGradient, skyPhase } from '../../ui/sky.ts';

type States = PlayerHass & { locale?: { language?: string } };
interface ChipAction { act: string; ent?: string | undefined; path?: string; id?: string }
interface HeaderChip {
  icon: string;
  text: string;
  cls: string;
  /** What a tap does. */
  act: ChipAction | null;
}

/**
 * The header chips, left to right: weather, appliances while they have something to say, a smoke detector that is
 * offline, and music while nothing is loaded (else the player is on the page).
 */
function chips(hass: States | undefined, home: Home) {
  const out: HeaderChip[] = [];
  const { temp: outside, fallback } = outsideReading(hass, home);
  if (home.weather || home.outside?.temperature) out.push({ icon: weatherIcon(stateOf(hass, home.weather)), text: `${outside == null ? '–' : Math.round(outside)}°${fallback && outside != null ? ' forecast' : ''}`, cls: fallback ? 'warn' : '', act: null });
  for (const appliance of devicesOf(home, 'appliance')) {
    const note = noteOf(appliance, readAppliance(hass, appliance), isWaiting(hass, appliance));
    if (!note) continue;
    const emptied = note.act === 'emptied';
    out.push({ icon: note.icon, text: note.text, cls: emptied ? note.tone + ' lwp' : note.tone, act: emptied ? { act: 'emptied', id: appliance.id } : { act: 'more', ent: appliance.entity } });
  }
  if (devicesOf(home, 'smoke').some(({ entity }) => !['on', 'off'].includes(stateOf(hass, entity)))) out.push({ icon: 'mdi:smoke-detector-alert', text: 'Smoke detector offline', cls: 'warn', act: null });
  const player = mainPlayer(home);
  if (player && readPlayer(hass, player.entity).idle) out.push({ icon: 'mdi:music', text: 'Music', cls: '', act: { act: 'nav', path: 'music' } });
  return out;
}

/** The thermostat: current and target temperature (`pending` while a new target is on its way), mode. */
function thermostat(hass: HassStates | undefined, { climateModes, units }: Home, id: string | undefined, pending: number | null) {
  const st = stateObj(hass, id);
  const reported = st?.attributes?.hvac_modes;
  const modes = Array.isArray(reported) ? reported : climateModes;
  return {
    ...readThermostat(hass, id, units, pending),
    mode: st ? st.state : 'unavailable',
    modes: modes.filter((mode: unknown): mode is string => typeof mode === 'string' && climateModes.includes(mode)),
  };
}

/** The room light: on, brightness 0–100, its colour (warm white when it has none; also as [r, g, b]), name. */
function light(hass: HassStates | undefined, room: Room) {
  const state = stateOf(hass, room.light);
  const offline = state !== 'on' && state !== 'off';
  return {
    on: state === 'on',
    offline,
    dimmable: !offline && !!room.light && brightnessTargets(hass, [room.light]).length > 0,
    pct: brightnessPct(hass, room.light),
    color: lightColor(hass, room.light),
    rgb: lightRgb(hass, room.light),
    name: attrOf(hass, room.light, 'friendly_name') || room.name,
  };
}

/**
 * The lamps a room's light group covers, as the floor plan knows them, each with what the Home Map shows for it:
 * the room's own lamps, then lamps elsewhere whose bulbs are all in the group (a hallway lamp, say).
 */
function roomLamps(hass: HassStates | undefined, home: Home, room: Room) {
  const inGroup = new Set(lightMembers(hass, room.light ? [room.light] : []));
  const rooms = home.floors.flatMap((floor) => floor.rooms);
  const own = rooms.filter(({ id }) => id === room.id).flatMap(({ lamps }) => lamps);
  const elsewhere = rooms.filter(({ id }) => id !== room.id).flatMap(({ lamps }) => lamps)
    .filter((lamp) => lightMembers(hass, lamp.lights).every((id) => inGroup.has(id)));
  return [...own, ...elsewhere].map(({ name, icon = 'mdi:lightbulb', lights }) =>
    ({ name, icon, ids: lights, dimmable: brightnessTargets(hass, lights).length > 0, ...lampState(hass, { lights }) }));
}

/** Behind and over every page: the sky, and the smoke warning. */
const backdrop = (hass: HassStates | undefined, home: Home) => ({
  background: skyGradient(skyPhase(attrOf(hass, home.sun, 'elevation'))),
  smoke: isSmoke(hass, home),
});
export const isSmoke = (hass: HassStates | undefined, home: Home) => devicesOf(home, 'smoke').some(({ entity }) => stateOf(hass, entity) === 'on');

/** Which zone of a robot this room is, if it can clean the room on its own. */
export const zoneOf = (hass: HassStates | undefined, home: Home, room: Room, vacuum: Vacuum) =>
  roomZones(hass, home, vacuum)[room.id];

/** Everything the home page shows. `pending` is a target temperature just set here; `history` the humidity line. */
export function homePage(
  hass: States | undefined, home: Home, room: Room, pending: number | null,
  history: number[] | null | undefined, pressed: (vacuum: Vacuum) => string, armed: string | null,
) {
  const player = mainPlayer(home)?.entity;
  // Of several robots, the ones that can clean this room, else the ones on this floor.
  const all = devicesOf(home, 'vacuum');
  const vacuums = [
    all.filter((vacuum) => zoneOf(hass, home, room, vacuum) != null),
    all.filter((vacuum) => floorOf(home, vacuum) === floorOf(home, { room })),
  ].find((some) => some.length) ?? all;
  return {
    page: 'home' as const,
    ...backdrop(hass, home),
    clock: clock(home),
    chips: chips(hass, home),
    climate: room.climate,
    thermostat: thermostat(hass, home, room.climate, pending),
    hasLight: !!room.light,
    light: light(hass, room),
    lamps: roomLamps(hass, home, room),
    scenes: room.favourites,
    films: home.films && (home.films.name ?? 'Movie night'),
    vacuums: vacuums.map((vacuum) => {
      const state = readVacuum(hass, vacuum);
      return {
        id: vacuum.id, cleaning: state.cleaning, single: zoneOf(hass, home, room, vacuum) != null,
        text: pressed(vacuum) || (state.offline && isMissing(stateOf(hass, vacuum.entities?.status)) ? '–' : state.text),
      };
    }),
    actions: actionsOn(home, 'room-panel').map(({ run, name, icon = 'mdi:gesture-tap-button' }) =>
      ({ run, icon, on: stateOf(hass, run) === 'on', name: armed === run ? 'Tap again' : name })),
    // the player while something is loaded, in the humidity's place
    player: player && !readPlayer(hass, player).idle ? player : null,
    humidity: roomReadings(hass, room).humidity,
    hasHumidity: !!room.humidity,
    history: history || [],
  };
}

/** The Lights page: every lamp, the warmth of the lit ones that have it, and all the room's scenes. */
export function readLights(hass: States | undefined, home: Home, room: Room) {
  const lamps = roomLamps(hass, home, room);
  const ids = lamps.flatMap((lamp) => lamp.ids).filter((id) => stateOf(hass, id) === 'on' && hasColorTemp(hass, id));
  const read = (name: string, fallback: number) => ids.map((id) => Number(attrOf(hass, id, name)) || fallback);
  const lo = Math.min(...read('min_color_temp_kelvin', 2000));
  const hi = Math.max(...read('max_color_temp_kelvin', 6500));
  const now = read('color_temp_kelvin', 0).filter((kelvin) => kelvin > 0);
  const kelvin = now.length ? now.reduce((sum, v) => sum + v, 0) / now.length : lo;
  return {
    page: 'lights' as const,
    ...backdrop(hass, home),
    name: room.name,
    lamps,
    warmth: ids.length ? { ids, lo, hi, level: Math.round(((kelvin - lo) / (hi - lo || 1)) * 100) } : null,
    scenes: hass ? roomScenes(hass, room) : [],
  };
}

/** The films page: the shared menu draws itself. */
export const readMovie = (hass: States | undefined, home: Home) => ({ page: 'movie' as const, ...backdrop(hass, home) });

/** The music page: the speaker's cover art (the shared player reads the rest), or the film while one is on. */
export const readMusic = (hass: States | undefined, home: Home) =>
  ({ page: 'music' as const, ...backdrop(hass, home), art: readPlayer(hass, mainPlayer(home)?.entity).art, film: filmOn(hass, filmSetup(home)) ?? null });
