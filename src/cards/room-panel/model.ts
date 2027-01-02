// Reads HA states into what each page shows. No HTML here.

import { attrOf, isMissing, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { clock } from '../../core/time.ts';
import { readThermostat } from '../../devices/climate/thermostat.ts';
import type { Target } from '../../devices/climate/thermostat.ts';
import { emptiedKey } from '../../devices/appliance/index.ts';
import { lampState, roomLights } from '../../devices/light/lamps.ts';
import { brightnessOf, brightnessTargets, hasColorTemp, lightTree } from '../../devices/light/lights.ts';
import { lampsIn, lightRow } from '../../devices/light/room-lights.ts';
import type { LightRow } from '../../devices/light/room-lights.ts';
import { roomScenes } from '../../devices/light/scenes.ts';
import { filmOn, filmSetup } from '../../devices/player/film.ts';
import { dangerOf, detectorsOf, wordsOf } from '../../devices/detector.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import { cleanRoomText, everywhereKey, everywhereText, mapChange, readVacuum, roomZones, settleStart } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { actionKey, settleActions } from '../../features/actions/actions.ts';
import { together } from '../../features/lights/model.ts';
import { readPlayer } from '../../features/music/music.ts';
import { applianceFacts } from '../../features/warnings/facts.ts';
import { outsideNow } from '../../devices/weather.ts';
import { actionsOn, devicesOf, floorOf, mainPlayer } from '../../home/home.ts';
import type { Home, Room } from '../../home/home.ts';
import { roomReadings } from '../../home/rooms.ts';
import type { ConfirmTap } from '../../ui/confirm-tap.ts';
import { pageSky } from '../../ui/sky.ts';
import type { AlarmNow } from './alarm.ts';
import { readCovers } from './covers.ts';

type States = PlayerHass & { locale?: { language?: string } };
interface ChipAction { act: string; ent?: string | undefined; path?: string; id?: string; /** It takes two taps, and this is the second. */ armed?: boolean }
interface HeaderChip {
  icon: string;
  text: string;
  cls: string;
  /** What a tap does. */
  act: ChipAction | null;
}

/** Before the page is made: what waits for a second tap and would do something else by now no longer waits. */
export function settleHome(hass: States | undefined, home: Home, confirm: ConfirmTap) {
  settleActions(hass, home.actions, confirm);
  for (const vacuum of devicesOf(home, 'vacuum')) settleStart(hass, vacuum, confirm);
}

/**
 * The header chips, left to right: weather, the room's alarm, a leak, appliances while they have something to say, a detector that is
 * offline, and music while nothing is loaded (else the player is on the page).
 */
function chips(hass: States | undefined, home: Home, alarm: AlarmNow | null, armed: string | null) {
  const outside = outsideNow(hass, home);
  const out: HeaderChip[] = outside ? [{ icon: outside.icon, text: outside.text, cls: outside.forecast ? 'warn' : '', act: null }] : [];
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
    if (tap?.do === 'emptied') {
      const { appliance } = tap;
      out.push({ icon, text, cls: tone + ' lwp', act: { act: 'emptied', id: appliance.id, armed: armed === emptiedKey(appliance) } });
    } else out.push({ icon, text, cls: tone, act: { act: 'more', ent: tap?.entity } });
  }
  // Of several of a kind that are offline one is enough here. A single one says where it is.
  const silent = detectors.filter(({ says }) => says === 'offline');
  const offline = new Map(silent.map(({ detector, text, icon }) =>
    [silent.filter((one) => one.detector.kind === detector.kind).length > 1 ? wordsOf(detector).offline : text, icon]));
  for (const [text, icon] of offline) out.push({ icon, text, cls: 'warn', act: null });
  const player = mainPlayer(home);
  if (player && readPlayer(hass, player.entity).idle) out.push({ icon: 'mdi:music', text: say('Music'), cls: '', act: { act: 'nav', path: 'music' } });
  return out;
}

/**
 * The room's light: on, brightness 0–100, its colour (warm white when it has none; also as [r, g, b]), name, and what a drag sets.
 * All its lamps are one here, except the ones that its power button leaves alone.
 */
function light(hass: HassStates | undefined, { name, lamps, groups }: LightRow, fresh: Fresh) {
  const { on, na, rgb } = lampState(hass, { lights: lamps.flatMap(({ lights }) => lights) });
  const { lit, level, rgb: colour = rgb } = together(hass, lamps);
  const { ids: target } = roomLights(hass, { lamps, groups });
  return {
    on, offline: !!na, dimmable: brightnessTargets(hass, target).length > 0, pct: lit ? level : 0, awaited: awaitsLevel(hass, target, fresh),
    color: `rgb(${colour.join(',')})`, rgb: colour, name, target,
  };
}

/** Something was tapped a moment ago, and hasn't answered yet. */
type Fresh = (id: string) => boolean;
/** They were turned on a moment ago, and nobody knows yet how bright they are. */
const awaitsLevel = (hass: HassStates | undefined, ids: readonly string[], fresh: Fresh) =>
  brightnessOf(hass, ids) === undefined && lightTree(hass, ids).leaves.some(fresh);

/** The room's lamps, the same as on the Home Map. */
const readLamps = (hass: HassStates | undefined, row: LightRow, fresh: Fresh) => lampsIn(row).map(({ name, icon = 'mdi:lightbulb', lights, colours }, n) => ({
  name, icon, ids: lights, apart: n >= row.lamps.length, ...lampState(hass, { lights, colours }),
  dimmable: brightnessTargets(hass, lights).length > 0, awaited: awaitsLevel(hass, lights, fresh),
}));

/** Behind and over every page: the sky, and what is deadly. */
const backdrop = (hass: HassStates | undefined, home: Home) => ({
  background: pageSky(hass, home),
  danger: dangerOf(hass, home),
});

/** Which zone of a robot this room is, if it can clean the room on its own. */
export const zoneOf = (hass: HassStates | undefined, home: Home, room: Room, vacuum: Vacuum) =>
  roomZones(hass, home, vacuum)[room.id];

/** Everything the home page shows. `pending` is a target temperature just set here; `history` the humidity line; `alarm` the room's, if it has one;
 * `fresh` what was tapped a moment ago. */
export function homePage(
  hass: States | undefined, home: Home, room: Room, pending: Target | null,
  history: number[] | null | undefined, pressed: (vacuum: Vacuum) => string, armed: string | null, alarm: AlarmNow | null,
  fresh: Fresh,
) {
  const player = mainPlayer(home)?.entity;
  const row = lightRow(hass, home, room);
  // Of several robots, the ones that can clean this room, else the ones on this floor.
  const all = devicesOf(home, 'vacuum');
  const vacuums = [
    all.filter((vacuum) => zoneOf(hass, home, room, vacuum) != null),
    all.filter((vacuum) => floorOf(home, vacuum) === floorOf(home, { room })),
  ].find((some) => some.length) ?? all;
  return {
    page: 'home' as const,
    name: room.name,
    ...backdrop(hass, home),
    clock: clock(home),
    chips: chips(hass, home, alarm, armed),
    climate: room.climate,
    thermostat: readThermostat(hass, room.climate, home, pending),
    hasLight: lampsIn(row).length > 0,
    /** The home has taken every lamp out of the room's button, so there is none. */
    allApart: !row.lamps.length,
    light: light(hass, row, fresh),
    lamps: readLamps(hass, row, fresh),
    scenes: room.favourites.map((scene) => ({ ...scene, picked: fresh(scene.entity) })),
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
        twoTaps: zone == null && !state.cleaning && !state.paused, armed: armed === everywhereKey(vacuum) && !state.cleaning && !state.paused,
        text: pressed(vacuum) || (state.offline && isMissing(stateOf(hass, vacuum.entities?.status)) ? '–' : state.text),
      };
    }),
    actions: actionsOn(home, 'room-panel', room).map((action) => {
      const { run, key, name, icon = 'mdi:gesture-tap-button', confirm: twoTaps } = action, on = stateOf(hass, run) === 'on';
      return { key, icon, name: run.startsWith('script.') && on ? say('Stop {name}', { name }) : name, twoTaps, on, armed: armed === actionKey(hass, action) };
    }),
    // the player while something is loaded, in the humidity's place
    player: player && !readPlayer(hass, player).idle ? player : null,
    humidity: roomReadings(hass, room).humidity,
    hasHumidity: !!room.humidity,
    history: history || [],
  };
}

/** The Lights page: every lamp, the warmth of the lit ones that have it, and all the room's scenes. */
export function readLights(hass: States | undefined, home: Home, room: Room, fresh: Fresh) {
  const lamps = readLamps(hass, lightRow(hass, home, room), fresh);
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
    scenes: hass ? roomScenes(hass, room).map((scene) => ({ ...scene, picked: fresh(scene.id) })) : [],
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
