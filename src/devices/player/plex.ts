// Plex, on a TV that says which app it shows.

import { runs } from './player.ts';
import type { FilmModule } from './types.ts';

export const plex: FilmModule = {
  kind: 'film', id: 'plex', name: 'Plex', icon: 'mdi:plex',
  // A disconnected Plex client can keep its last playing state indefinitely, so the TV has to show Plex too.
  shows: (source, state) => source === 'Plex' && runs(state),
};
