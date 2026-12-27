// What plays a film on the TV: an app with a player of its own in Home Assistant, or the TV itself.

import { attrOf, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import type { Word } from '../../core/languages.ts';
import { sayWord } from '../../core/say.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { moduleFinder } from '../registry.ts';

export interface FilmModule {
  kind: 'film';
  id: string;
  /** As the cards call it in English, such as in "Follow Plex". */
  name: string;
  icon: string;
  /** Whether what the player reports is what the TV shows. `source` is the TV's input or app. */
  shows(source: unknown): boolean;
}

const general: FilmModule = { kind: 'film', id: 'general', name: 'the film' satisfies Word, icon: 'mdi:movie-open-outline', shows: () => true };
/** A disconnected Plex client can keep its last playing state indefinitely, so the TV has to show Plex too. */
const plex: FilmModule = { kind: 'film', id: 'plex', name: 'Plex', icon: 'mdi:plex', shows: (source) => source === 'Plex' };

/** The project's modules. A new app is a line here. */
export const filmModules: readonly FilmModule[] = [plex];
const find = moduleFinder('film', filmModules, general);
export interface FilmSetup { player?: string | undefined; module?: string | undefined; tv?: string | undefined }
export function filmModule(setup: FilmSetup): FilmModule {
  const module = find(setup.module);
  return { ...module, name: sayWord(module.name) };
}
/** The TV that shows them: the one the settings name, or else the first. */
export function filmTv(home: Home) {
  const tvs = devicesOf(home, 'tv');
  return tvs.find(({ id }) => id === home.films?.tv) ?? tvs[0];
}
/** The home's player for films and the TV it is on. */
export function filmSetup(home: Home): FilmSetup {
  const { films } = home;
  return { player: films?.player, module: films?.module, tv: filmTv(home)?.entity };
}

const active = (hass: HassStates | undefined, id?: string) => ['playing', 'paused'].includes(stateOf(hass, id));

/** The player of the film that is on now, or undefined. */
export function filmOn(hass: HassStates | undefined, setup: FilmSetup) {
  const { player, tv } = setup;
  if (!player || !active(hass, player)) return undefined;
  if (tv && tv !== player && !(filmModule(setup).shows(attrOf(hass, tv, 'source')) && active(hass, tv))) return undefined;
  return player;
}
