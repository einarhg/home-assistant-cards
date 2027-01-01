// The home as settings that aren't saved yet would make it. Its devices use the private modules that run now.

import { readHome } from '../../home/home.ts';
import type { Surroundings } from '../../home/home.ts';
import { shareModules } from '../../home/modules.ts';
import { homeStore } from '../../home/store.ts';

/** Nothing while there is a mistake in them. */
export function draftHome(settings: unknown, around: Surroundings) {
  const { home } = readHome(settings, around);
  return home && shareModules(homeStore.home, home);
}
