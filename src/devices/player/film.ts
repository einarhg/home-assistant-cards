// What plays a film on the TV: an app with a player of its own in Home Assistant, or the TV itself.

import { attrOf, isMissing, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import type { Word } from '../../core/languages.ts';
import { sayWord } from '../../core/say.ts';
import { HOUR } from '../../core/time.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { moduleFinder } from '../registry.ts';

export interface FilmModule {
  kind: 'film';
  id: string;
  /** As the cards call it in English, such as in "Follow Plex". */
  name: string;
  icon: string;
  /** Whether what the player reports is what the TV shows. `source` is the TV's input or app, and `state` what the TV says of itself. */
  shows(source: unknown, state: string): boolean;
}

/** Something is on: it plays, waits, or loads. */
const RUNS = ['playing', 'paused', 'buffering'];
const runs = (state: string) => RUNS.includes(state);
/** What a player says that it plays when there is nothing to see. */
const SOUNDS = ['music', 'podcast', 'track', 'album', 'artist', 'radio', 'audiobook'];
/** Many TVs only say that they are on, whatever they show. */
const general: FilmModule = {
  kind: 'film', id: 'general', name: 'the film' satisfies Word, icon: 'mdi:movie-open-outline',
  shows: (_source, state) => !isMissing(state) && !['off', 'standby'].includes(state),
};
/** A disconnected Plex client can keep its last playing state indefinitely, so the TV has to show Plex too. */
const plex: FilmModule = { kind: 'film', id: 'plex', name: 'Plex', icon: 'mdi:plex', shows: (source, state) => source === 'Plex' && runs(state) };

/** The project's modules. A new app is a line here. */
export const filmModules: readonly FilmModule[] = [plex];
const find = moduleFinder('film', filmModules, general);
/** `tvs`: with several, and nobody has said which one shows films, any of them may. */
export interface FilmSetup { player?: string | undefined; module?: string | undefined; tv?: string | undefined; tvs?: string[] }
export function filmModule(setup: FilmSetup): FilmModule {
  const module = find(setup.module);
  return { ...module, name: sayWord(module.name) };
}
/** The TV that shows them: the one the settings name, or else the only one, or the only one in the room for films. */
export function filmTv(home: Home) {
  const tvs = devicesOf(home, 'tv'), { tv, room } = home.films ?? {}, there = tvs.filter((one) => room && one.room?.id === room);
  return tvs.find(({ id }) => id === tv) ?? (tvs.length === 1 ? tvs[0] : there.length === 1 ? there[0] : undefined);
}
/** The home's player for films and the TV it is on. */
export function filmSetup(home: Home): FilmSetup {
  const { films } = home, tv = filmTv(home)?.entity, tvs = tv ? [] : devicesOf(home, 'tv').map(({ entity }) => entity);
  return { player: films?.player, module: films?.module, tv, ...(tvs.length && { tvs }) };
}

/** A film that is paused for longer than this was left, if the TV doesn't say that it is still there. */
const LEFT = 3 * HOUR;
/** Why no film shows: nobody has said what plays it, that is offline or has nothing on, or the TV is off, shows something else, or was left. */
export type NoFilm = 'unset' | 'offline' | 'idle' | 'tv-off' | 'tv-other' | 'left';

/** The player of the film that is on now, or why there is none. */
export function readFilm(hass: HassStates | undefined, setup: FilmSetup, now = Date.now()): { on: string; why?: undefined } | { on?: undefined; why: NoFilm } {
  const { player, tv, tvs = [] } = setup, state = stateOf(hass, player);
  if (!player) return { why: 'unset' };
  if (isMissing(state)) return { why: 'offline' };
  if (!runs(state) || SOUNDS.includes(String(attrOf(hass, player, 'media_content_type')))) return { why: 'idle' };
  if (tvs.length && !tvs.includes(player)) {
    const each = tvs.map((one) => readFilm(hass, { ...setup, tv: one, tvs: [] }, now));
    return each.find(({ on }) => on) ?? each.find(({ why }) => why !== 'tv-off') ?? each[0]!;
  }
  if (!tv || tv === player) return { on: player };
  const screen = stateOf(hass, tv);
  if (isMissing(screen) || screen === 'off' || screen === 'standby') return { why: 'tv-off' };
  if (!filmModule(setup).shows(attrOf(hass, tv, 'source'), screen)) return { why: 'tv-other' };
  const since = Date.parse(stateObj(hass, player)?.last_changed ?? '');
  return state === 'paused' && !runs(screen) && now - since > LEFT ? { why: 'left' } : { on: player };
}
/** The player of the film that is on now, or undefined. */
export const filmOn = (hass: HassStates | undefined, setup: FilmSetup) => readFilm(hass, setup).on;
/** It plays, or loads what comes next. */
export const isRunning = (hass: HassStates | undefined, player?: string) => ['playing', 'buffering'].includes(stateOf(hass, player));
