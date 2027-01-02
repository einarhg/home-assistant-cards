// Whether what a player shows is what was started on it.

import { stateObj } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { filmModule } from '../../devices/player/film.ts';
import type { FilmSetup, ShelfItem } from '../../devices/player/types.ts';

const plain = (text: unknown) => (typeof text === 'string' ? text.toLowerCase().replace(/ \(\d{4}\)$/, '').trim() : '');
const numberIn = (value: unknown) => (value == null || value === '' || !Number.isFinite(Number(value)) ? undefined : Number(value));

/** By its ID where the app says it, then by the number of the episode, and only then by its name. A player that says nothing may have it. */
export function isSame(hass: HassStates, setup: FilmSetup, player: string, item: ShelfItem) {
  const said = stateObj(hass, player)?.attributes ?? {};
  let known: boolean | undefined;
  try { known = filmModule(setup).has?.(item, said); } catch { /* the home's own module: Home settings says why */ }
  if (known !== undefined) return known;
  const pairs = [[item.season, numberIn(said.media_season)], [item.episode, numberIn(said.media_episode)]] as const;
  if (pairs.some(([wanted, now]) => wanted !== undefined && now !== undefined && wanted !== now)) return false;
  const names = [item.title, item.series].map(plain).filter(Boolean), title = plain(said.media_title), series = plain(said.media_series_title);
  const isNamed = (one: string) => names.some((name) => name === one || name.startsWith(`${one} - `) || name.endsWith(` - ${one}`));
  if (!title && !series) return true;
  // Another episode has the same series.
  const isThatOne = item.episode === undefined || pairs.every(([wanted, now]) => wanted === now) || !title;
  return (!!title && isNamed(title)) || (!!series && isThatOne && isNamed(series));
}
