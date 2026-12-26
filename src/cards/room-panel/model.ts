// Reads HA states into what each page shows. No HTML here.

import { attrOf, isMissing, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { clock } from '../../core/time.ts';
import { readThermostat } from '../../devices/climate/thermostat.ts';
import type { Target } from '../../devices/climate/thermostat.ts';
import { lampState, roomLights } from '../../devices/light/lamps.ts';
import { brightnessPct, brightnessTargets, hasColorTemp, lightColor, lightMembers, lightRgb } from '../../devices/light/lights.ts';
import { roomScenes } from '../../devices/light/scenes.ts';
import { filmOn, filmSetup } from '../../devices/player/film.ts';
import { dangerOf, detectorsOf, wordsOf } from '../../devices/detector.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import { cleanRoomText, everywhereKey, everywhereText, mapChange, readVacuum, roomZones } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { lampsIn, lightRows } from '../../features/lights/model.ts';
import { readPlayer } from '../../features/music/music.ts';
import { applianceFacts } from '../../features/warnings/facts.ts';
import { weatherIcon } from '../../devices/weather.ts';
import { actionsOn, devicesOf, floorOf, mainPlayer } from '../../home/home.ts';
import type { Home, Room } from '../../home/home.ts';
import { outsideReading, roomReadings } from '../../home/rooms.ts';
import { skyGradient } from '../../ui/sky.ts';
import type { AlarmNow } from './alarm.ts';
import { readCovers } from './covers.ts';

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
 * The header chips, left to right: weather, the room's alarm, a leak, appliances while they have something to say, a detector that is
 * offline, and music while nothing is loaded (else the player is on the page).
 */
function chips(hass: States | undefined, home: Home, alarm: AlarmNow | null) {
  const out: HeaderChip[] = [];
  const { temp: outside, fallback } = outsideReading(hass, home);
  if (home.weather || home.outside?.temperature) {
    const temp = outside == null ? '–°' : `${Math.round(outside)}°`;
    const text = outside != null && fallback ? say('{temp} forecast', { temp }) : temp;
    out.push({ icon: weatherIcon(stateOf(hass, home.weather)), text, cls: fallback ? 'warn' : '', act: null });
  }
  if (alarm) {
    const { next, offline } = alarm;
    const text = offline ? say('{name} is offline', { name: say('Alarm') }) : next ?? say('Alarm off');
    out.push({ icon: next && !offline ? 'mdi:alarm' : 'mdi:alarm-off', text, cls: offline ? 'warn' : '', act: { act: 'nav', path: 'alarm' } });
  }
  // What is deadly covers the whole panel instead (backdrop).
  const detectors = detectorsOf(hass, home);
  for (const { icon, text, says, deadly, detector } of detectors) {
    if (says === 'danger' && !deadly) out.push({ icon, text, cls: 'bad', act: { act: 'more', ent: detector.entity } });
  }
  for (const { icon, text, tone, tap } of applianceFacts(hass, home, true)) {
    out.push(tap?.do === 'emptied' ? { icon, text, cls: tone + ' lwp', act: { act: 'emptied', id: tap.appliance.id } }
      : { icon, text, cls: tone, act: { act: 'more', ent: tap?.entity } });
  }
  // Of several of a kind that are offline one is enough here.
  const offline = new Map(detectors.filter(({ says }) => says === 'offline').map(({ detector, icon }) => [wordsOf(detector).offline, icon]));
  for (const [text, icon] of offline) out.push({ icon, text, cls: 'warn', act: null });
  const player = mainPlayer(home);
  if (player && readPlayer(hass, player.entity).idle) out.push({ icon: 'mdi:music', text: say('Music'), cls: '', act: { act: 'nav', path: 'music' } });
  return out;
}

/**
 * The room light: on, brightness 0–100, its colour (warm white when it has none; also as [r, g, b]), name, and what a drag sets.
 * Without a group for all of them the room's lights are one here, as everywhere else.
 */
function light(hass: HassStates | undefined, room: Room) {
  if (room.light && room.moreLights.length) {
    const lights = [room.light, ...room.moreLights];
    const { on, na, pct, rgb } = lampState(hass, { lights });
    const dimmable = brightnessTargets(hass, lights).length > 0;
    const { ids: target } = roomLights(hass, lights.map((id) => ({ lights: [id] })));
    return { on, offline: !!na, dimmable, pct, color: `rgb(${rgb.join(',')})`, rgb, name: room.name, target };
  }
  const state = stateOf(hass, room.light);
  const offline = state !== 'on' && state !== 'off';
  return {
    on: state === 'on',
    offline,
    dimmable: !offline && !!room.light && brightnessTargets(hass, [room.light]).length > 0,
    pct: brightnessPct(hass, room.light ? [room.light] : []),
    color: lightColor(hass, room.light),
    rgb: lightRgb(hass, room.light),
    name: attrOf(hass, room.light, 'friendly_name') || room.name,
    target: room.light,
  };
}

/** The room's lamps, the same as on the Home Map, then lamps elsewhere whose bulbs are all in its group (a hallway lamp, say). */
function roomLamps(hass: HassStates | undefined, home: Home, room: Room) {
  const inGroup = new Set(lightMembers(hass, room.light ? [room.light] : []));
  const rooms = home.floors.flatMap((floor) => floor.rooms);
  const row = lightRows(home).find(({ id }) => id === room.id);
  const own = row ? lampsIn(hass ?? {}, row, home) : [];
  const elsewhere = rooms.filter(({ id }) => id !== room.id).flatMap(({ lamps }) => lamps)
    .filter((lamp) => lightMembers(hass, lamp.lights).every((id) => inGroup.has(id)));
  return [...own, ...elsewhere].map(({ name, icon = 'mdi:lightbulb', lights, colours }) =>
    ({ name, icon, ids: lights, dimmable: brightnessTargets(hass, lights).length > 0, ...lampState(hass, { lights, colours }) }));
}

/** What the button for all lamps switches: the room's light as one, so that its bulbs change together, and each lamp that isn't in it. */
export function allLamps(hass: HassStates | undefined, room: Room, lamps: readonly { ids: string[] }[]) {
  const own = room.light ? [room.light, ...room.moreLights] : [];
  const covered = new Set(lightMembers(hass, own));
  const beside = lamps.filter(({ ids }) => !lightMembers(hass, ids).every((id) => covered.has(id)));
  return [...(own.length ? [{ lights: own }] : []), ...beside.map(({ ids }) => ({ lights: ids }))];
}

/** Behind and over every page: the sky, and what is deadly. */
const backdrop = (hass: HassStates | undefined, home: Home) => ({
  background: skyGradient(attrOf(hass, home.sun, 'elevation')),
  danger: dangerOf(hass, home),
});

/** Which zone of a robot this room is, if it can clean the room on its own. */
export const zoneOf = (hass: HassStates | undefined, home: Home, room: Room, vacuum: Vacuum) =>
  roomZones(hass, home, vacuum)[room.id];

/** Everything the home page shows. `pending` is a target temperature just set here; `history` the humidity line; `alarm` the room's, if it has one. */
export function homePage(
  hass: States | undefined, home: Home, room: Room, pending: Target | null,
  history: number[] | null | undefined, pressed: (vacuum: Vacuum) => string, armed: string | null, alarm: AlarmNow | null,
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
    chips: chips(hass, home, alarm),
    climate: room.climate,
    thermostat: readThermostat(hass, room.climate, home, pending),
    hasLight: !!room.light,
    light: light(hass, room),
    lamps: roomLamps(hass, home, room),
    scenes: room.favourites,
    covers: readCovers(hass, home, room),
    films: home.films && (home.films.name ?? say('Movie night')),
    vacuums: vacuums.filter((vacuum) => {
      const change = mapChange(hass, vacuum);
      return !change || readVacuum(hass, vacuum).cleaning || (!change.another && !change.gone.includes(room.id));
    }).map((vacuum) => {
      const state = readVacuum(hass, vacuum);
      const zone = zoneOf(hass, home, room, vacuum);
      return {
        id: vacuum.id, cleaning: state.cleaning, offline: state.offline,
        name: state.cleaning ? say('Stop & go home') : state.paused ? say('Resume')
          : zone == null ? everywhereText(home, vacuum, say('Vacuum everywhere')) : cleanRoomText(hass, home, vacuum, zone),
        /** It cleans everywhere, which takes a second tap. */
        twoTaps: zone == null && !state.cleaning && !state.paused, armed: armed === everywhereKey(vacuum),
        text: pressed(vacuum) || (state.offline && isMissing(stateOf(hass, vacuum.entities?.status)) ? '–' : state.text),
      };
    }),
    actions: actionsOn(home, 'room-panel', room).map(({ run, key, name, icon = 'mdi:gesture-tap-button', confirm: twoTaps }) =>
      ({ key, icon, name, twoTaps, on: stateOf(hass, run) === 'on', armed: armed === key })),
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
    warmth: ids.length ? { ids, lo, hi, value: Math.round(kelvin), level: Math.round(((kelvin - lo) / (hi - lo || 1)) * 100) } : null,
    scenes: hass ? roomScenes(hass, room) : [],
  };
}

/** The page with each curtain or blind of the room. */
export const readCoverPage = (hass: States | undefined, home: Home, room: Room) =>
  ({ page: 'covers' as const, ...backdrop(hass, home), covers: readCovers(hass, home, room) });

/** The page that sets the room's alarm. */
export const readAlarmPage = (hass: States | undefined, home: Home, room: Room, alarm: AlarmNow) =>
  ({ page: 'alarm' as const, ...backdrop(hass, home), name: room.name, alarm, covers: readCovers(hass, home, room) });

/** The films page: the shared menu draws itself. */
export const readMovie = (hass: States | undefined, home: Home) => ({ page: 'movie' as const, ...backdrop(hass, home) });

/** The music page: the speaker's cover art (the shared player reads the rest), or the film while one is on. */
export const readMusic = (hass: States | undefined, home: Home) =>
  ({ page: 'music' as const, ...backdrop(hass, home), art: readPlayer(hass, mainPlayer(home)?.entity).art, film: filmOn(hass, filmSetup(home)) ?? null });
