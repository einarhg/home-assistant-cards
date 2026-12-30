// Plex, on a TV that says which app it shows. Its shelf and its films go through a Cast player: Plex's own player is only in Home Assistant while
// the app is open on the TV, and Home Assistant lets any Cast player look into the library.

import { fields, isMissing, stateOf } from '../../core/ha.ts';
import { mediaItems } from '../../core/media.ts';
import { askLibrary } from './library.ts';
import { isCast, runs } from './player.ts';
import type { FilmModule, FilmSetup, LibraryHass, ShelfItem } from './types.ts';

/** How many of each there are at most: begun, and new. */
const MOST = 6;
const [GO_ON, NEW] = [['home.continue', 'home.ondeck'], ['home.movies.recent', 'home.television.recent']];
/** As large as they are drawn on a sharp screen. */
const PICTURE = { width: '240', height: '360' };

/** One that isn't there can't be asked. One that is off can. */
const casts = (hass: LibraryHass | undefined, ids: readonly (string | undefined)[]) =>
  ids.filter((id): id is string => !!id && isCast(hass, id) && !isMissing(stateOf(hass, id)));
/** The Cast player of the TV for films. With several TVs, and none of them the one for films, nobody knows where to start one. */
const onTv = (hass: LibraryHass | undefined, { player, tv, tvs = [], others = [] }: FilmSetup) =>
  casts(hass, tvs.length ? [player] : [player, tv, ...others])[0];

/**
 * Plex makes a picture small itself: posters in their own size are up to several megabytes. At home, Home Assistant gives an address at the server,
 * which takes that question. From elsewhere it gives one of its own, only in full size.
 */
function picture(address: string | null | undefined) {
  if (address?.startsWith('/api/plex_image_proxy/')) return address;
  if (!address || !/^https?:\/\/[\w.-]+(?::\d+)?\//.test(address)) return null;
  const { origin, pathname, searchParams } = new URL(address), key = searchParams.get('X-Plex-Token');
  return key && `${origin}/photo/:/transcode?${String(new URLSearchParams({ ...PICTURE, minSize: '1', upscale: '1', url: pathname, 'X-Plex-Token': key }))}`;
}

/**
 * An episode, its season and its series are one thing to watch: "Tide - S01E02 - Low water", "Tide - Season 1", "Tide (2020)". A film that
 * was begun has more behind its ID.
 */
const nameOf = ({ media_content_type: type, media_content_id: id, title }: ShelfItem) =>
  (type === 'movie' ? id.split('?')[0]! : title.split(' - ')[0]!.replace(/ \(\d{4}\)$/, ''));

/** What the title of an episode says: "Tide - S01E02 - Low water". */
function episodeOf({ title }: ShelfItem) {
  const [, series, season, episode] = /^(.+?) - S(\d+)E(\d+)\b/i.exec(title) ?? [];
  return series && { series, season: Number(season), episode: Number(episode) };
}

export const plex: FilmModule = {
  kind: 'film', id: 'plex', name: 'Plex', icon: 'mdi:plex', app: 'Plex',
  // A disconnected Plex client can keep its last playing state indefinitely, so the TV has to show Plex too.
  shows: (source, state) => source === 'Plex' && runs(state),

  async shelf(hass, setup) {
    const through = onTv(hass, setup) ?? casts(hass, Object.keys(hass?.states ?? {}))[0];
    if (!through) throw new Error('No Cast player to ask'); // it may be back in a moment
    const open = (type: string, id: string) => askLibrary(hass, through, { type, id });
    const root = fields(await open('plex', '')), servers = [root, ...mediaItems(root.children)];
    const server = servers.map(({ media_content_id: id }) => /^plex:\/\/[^/]+/.exec(String(id))?.[0]).find(Boolean);
    if (!server) return [];
    // A home without series has no shelf for them, which is an error there.
    const shelves = await Promise.allSettled([...GO_ON, ...NEW].map(async (name) =>
      mediaItems(fields(await open('hub', `${server}/server/${name}`)).children)));
    if (shelves.every(({ status }) => status === 'rejected')) throw new Error('No shelf of Plex answers');
    const [goOn = [], onDeck = [], films = [], series = []] = shelves.map((shelf) => (shelf.status === 'fulfilled' ? shelf.value : []));
    const names = new Set<string>(), found: ShelfItem[] = [];
    /** Puts the next one that isn't there yet on the shelf. False when there is none. */
    const add = (from: Iterator<ShelfItem>, begun: boolean) => {
      for (let next = from.next(); !next.done; next = from.next()) {
        const item = next.value;
        if (names.has(nameOf(item))) continue;
        names.add(nameOf(item));
        return !!found.push({ ...item, ...episodeOf(item), thumbnail: picture(item.thumbnail), begun });
      }
      return false;
    };
    const old = [...goOn, ...onDeck].values(), turns = [films.values(), series.values()];
    while (found.length < MOST && add(old, true));
    // A film, a series, a film. Where one of them has no more, the other goes on.
    const all = found.length + MOST;
    for (let more = true; more;) more = turns.map((turn) => found.length < all && add(turn, false)).some(Boolean);
    return found;
  },

  play(hass, setup, { media_content_id, media_content_type }) {
    const player = onTv(hass, setup);
    return player ? ['media_player', 'play_media', { entity_id: player, media_content_id, media_content_type }] : undefined;
  },
};
