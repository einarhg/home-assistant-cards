// What the settings leave open and the cards decide: the room that opens first, the main speaker, the TV for films, the tabs. Another order, a room
// less or a first light can change these without anybody having touched them.

import type { Word } from '../../core/languages.ts';
import { say } from '../../core/say.ts';
import { filmTv } from '../../devices/player/film.ts';
import { mainPlayer, readHome } from '../../home/home.ts';
import type { Home, Surroundings } from '../../home/home.ts';
import type { Settings } from '../../home/settings.ts';
import { tabsOf } from '../../home/tabs.ts';
import { HOME } from './fields/home-labels.ts';

/** `is`: the ID of what counts, or several. `set`: the settings say so themselves, and the cards decide nothing. */
export interface Implied { what: 'main_room' | 'main_player' | 'film_tv' | 'tabs'; is: string | undefined; says: string; set: boolean }

export function impliedBy(settings: Settings, home: Home): Implied[] {
  const { main } = home, player = mainPlayer(home), tv = home.films && filmTv(home), own = home.collections?.map(({ id }) => id) ?? [];
  const tabs = home.floors.length ? tabsOf(home).filter((tab) => !own.includes(tab)) : [], names: Readonly<Record<string, Word>> = HOME.tabs.choices!;
  return [
    { what: 'main_room', is: main?.id, says: main?.name ?? '', set: !!settings.home?.main_room },
    { what: 'main_player', is: player?.id, says: player?.name ?? '', set: !!settings.devices?.some((one) => one.kind === 'player' && one.main) },
    { what: 'film_tv', is: tv?.id, says: tv?.name ?? '', set: !!settings.films?.tv },
    { what: 'tabs', is: tabs.join() || undefined, says: tabs.map((tab) => say(names[tab]!)).join(', '), set: !!settings.home?.tabs },
  ];
}

export interface ImpliedChange { what: Implied['what']; before: string; after: string }
/** What becomes another one without the settings saying so. Nothing while either of them has mistakes. */
export function impliedChanges(before: unknown, after: unknown, around?: Surroundings): ImpliedChange[] {
  const [old, now] = [before, after].map((settings) => {
    const { home } = readHome(settings, around);
    return home ? impliedBy(settings as Settings, home) : undefined;
  });
  if (!old || !now) return [];
  return now.flatMap(({ what, is, says, set }, i) => (set || is === old[i]!.is ? [] : [{ what, before: old[i]!.says, after: says }]));
}
