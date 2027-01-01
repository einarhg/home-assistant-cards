// What plays a film on the TV: an app with a player of its own in Home Assistant, or the TV itself.

import { attrOf, isMissing, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import type { Word } from '../../core/languages.ts';
import { sayWord } from '../../core/say.ts';
import { HOUR } from '../../core/time.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { moduleScope } from '../../home/modules.ts';
import { moduleFinder } from '../registry.ts';
import { runs } from './player.ts';
import { plex } from './plex.ts';
import type { FilmModule, FilmSetup, LibraryHass, ShelfItem } from './types.ts';
import type { Call } from '../facts.ts';

export type { FilmSetup } from './types.ts';

/** What a player says that it plays when there is nothing to see. */
const SOUNDS = ['music', 'podcast', 'track', 'album', 'artist', 'radio', 'audiobook'];
/** Many TVs only say that they are on, whatever they show. */
const general: FilmModule = {
  kind: 'film', id: 'general', name: 'the film' satisfies Word, icon: 'mdi:movie-open-outline',
  shows: (_source, state) => !isMissing(state) && !['off', 'standby'].includes(state),
};

/** The project's modules. A new app is a line here. */
export const filmModules: readonly FilmModule[] = [plex];
const find = moduleFinder('film', filmModules, general);
/** The capabilities available during inspection without resolving or running private modules. */
export function builtInFilm(id: string | undefined) {
  return !id || id === general.id ? general : filmModules.find((module) => module.id === id);
}

export function filmModule(setup: FilmSetup): FilmModule {
  const module = find(setup);
  return { ...module, name: sayWord(module.name) };
}
/** The TV that shows them: the one the settings name, or else the only one, or the only one in the room for films. */
export function filmTv(home: Home) {
  const tvs = devicesOf(home, 'tv'), { tv, room } = home.films ?? {}, there = tvs.filter((one) => room && one.room?.id === room);
  return tvs.find(({ id }) => id === tv) ?? (tvs.length === 1 ? tvs[0] : there.length === 1 ? there[0] : undefined);
}
/** The home's player for films and the TV it is on. */
export function filmSetup(home: Home): FilmSetup {
  const { films } = home, one = filmTv(home), any = one ? [] : devicesOf(home, 'tv'), tvs = any.map(({ entity }) => entity);
  const others = (one ? [one] : any).flatMap(({ also = [] }) => also).filter((id) => id !== films?.player);
  return { ...moduleScope(home), player: films?.player, module: films?.module, tv: one?.entity, ...(tvs.length && { tvs }), ...(others.length && { others }),
    ...(films?.start_script && { script: films.start_script }) };
}
/**
 * What tells the home's script to start this in the app of the TV, and to leave what it was starting before. `lights`: the script that sets the
 * lights once the app has taken it. Nothing in a home without such a script, or where nothing needs an app.
 */
export function scriptStart(hass: LibraryHass | undefined, setup: FilmSetup, item: ShelfItem, lights?: string): Call[] | undefined {
  const { script, tv, player } = setup, { open, inScript } = filmModule(setup);
  if (!script || isMissing(stateOf(hass, script)) || !tv || !player || !inScript || !open?.(hass, setup)) return undefined;
  const { source, search } = inScript(hass), { media_content_id, media_content_type } = item;
  return [['script', 'turn_off', { entity_id: script }], ['script', 'turn_on', { entity_id: script, variables: {
    tv, player, source, media_content_id, media_content_type, ...(search && { search }), ...(lights && { lights }) } }]];
}
/** Every player that says something about the film. */
export const filmPlayers = ({ player, tv, tvs = [], others = [] }: FilmSetup) => [player, tv, ...tvs, ...others];

/** A film that is paused for longer than this was left, if the TV doesn't say that it is still there. */
const LEFT = 3 * HOUR;
/** Why no film shows: nobody has said what plays it, that is offline or has nothing on, or the TV is off, shows something else, or was left. */
export type NoFilm = 'unset' | 'offline' | 'idle' | 'tv-off' | 'tv-other' | 'left';

type Film = { on: string; why?: undefined } | { on?: undefined; why: NoFilm };

/** The player of the film that is on now, or why there is none. */
export function readFilm(hass: HassStates | undefined, setup: FilmSetup, now = Date.now()): Film {
  const film = ofPlayer(hass, setup, now), { app } = filmModule(setup);
  // The app may run on another player of the TV, while its own player isn't there.
  const other = !film.on && app && setup.others?.find((id) => runs(stateOf(hass, id)) && attrOf(hass, id, 'app_name') === app && !isSound(hass, id));
  return other ? { on: other } : film;
}
const isSound = (hass: HassStates | undefined, id: string) => SOUNDS.includes(String(attrOf(hass, id, 'media_content_type')));

function ofPlayer(hass: HassStates | undefined, setup: FilmSetup, now: number): Film {
  const { player, tv, tvs = [] } = setup, state = stateOf(hass, player);
  if (!player) return { why: 'unset' };
  if (isMissing(state)) return { why: 'offline' };
  if (!runs(state) || isSound(hass, player)) return { why: 'idle' };
  if (tvs.length && !tvs.includes(player)) {
    const each = tvs.map((one) => ofPlayer(hass, { ...setup, tv: one, tvs: [] }, now));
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
/** Which episode it is: "S1 · E2". */
export const episodeText = ({ season, episode }: { season?: unknown; episode?: unknown }) =>
  [season != null && `S${String(season)}`, episode != null && `E${String(episode)}`].filter(Boolean).join(' · ');
/** It plays, or loads what comes next. */
export const isRunning = (hass: HassStates | undefined, player?: string) => ['playing', 'buffering'].includes(stateOf(hass, player));
