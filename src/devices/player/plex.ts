// Plex, on a TV that says which app it shows. Its films start in the TV's own Plex app, or through a Cast player where Home Assistant can't open
// that. Its shelf always goes through a Cast player: the app's player only answers while the app is open.

import { attrOf, fields, isMissing, stateObj, stateOf } from '../../core/ha.ts';
import { mediaItems } from '../../core/media.ts';
import { askLibrary } from './library.ts';
import { canDo, isCast, playerCall, runs } from './player.ts';
import type { FilmModule, FilmSetup, LibraryHass, ShelfItem } from './types.ts';

/** What a TV calls it among its apps and inputs. */
const SOURCE = 'Plex';
/** How many of each there are at most: begun, and new. */
const MOST = 6;
const [GO_ON, NEW] = [['home.continue', 'home.ondeck'], ['home.movies.recent', 'home.television.recent']];
/** One that isn't there can't be asked. One that is off can. */
const casts = (hass: LibraryHass | undefined, ids: readonly (string | undefined)[]) =>
  ids.filter((id): id is string => !!id && isCast(hass, id) && !isMissing(stateOf(hass, id)));
/** The Cast player of the TV for films. With several TVs, and none of them the one for films, nobody knows where to start one. */
const onTv = (hass: LibraryHass | undefined, { player, tv, tvs = [], others = [] }: FilmSetup) =>
  casts(hass, tvs.length ? [player] : [player, tv, ...others])[0];

/** Where Home Assistant has the picture of something in the library. The address that it gives inside the home has Plex's own key in it. */
function picture({ media_content_id: id, thumbnail }: ShelfItem) {
  const [, server, key] = /^plex:\/\/([\w-]+)\/(\d+)/.exec(id) ?? [];
  return thumbnail && key ? `/api/plex_image_proxy/${server}/${key}` : null;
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

/** Home Assistant finds the app's player sooner when Plex is asked to look for it. */
const searchButton = (hass: LibraryHass | undefined) =>
  Object.entries(hass?.entities ?? {}).find(([id, its]) => id.startsWith('button.') && its?.platform === 'plex')?.[0];

/** What the TV's own Plex app needs before something can start in it. */
const inApp: NonNullable<FilmModule['open']> = (hass, { player, tv }) => {
  if (!player || !tv || player === tv || !stateObj(hass, player) || isCast(hass, player) || isMissing(stateOf(hass, tv))) return undefined;
  if (['off', 'standby'].includes(stateOf(hass, tv))) return canDo(hass, tv, 'on') ? playerCall(tv, 'on') : undefined;
  const sources = attrOf(hass, tv, 'source_list');
  if (!canDo(hass, tv, 'source') || (Array.isArray(sources) && !sources.includes(SOURCE))) return undefined;
  if (attrOf(hass, tv, 'source') !== SOURCE) return ['media_player', 'select_source', { entity_id: tv, source: SOURCE }];
  if (!isMissing(stateOf(hass, player))) return 'ready';
  const search = searchButton(hass);
  return search ? ['button', 'press', { entity_id: search }] : 'waits';
};

export const plex: FilmModule = {
  kind: 'film', id: 'plex', name: 'Plex', icon: 'mdi:plex', app: 'Plex',
  // A disconnected Plex client can keep its last playing state indefinitely, so the TV has to show Plex too.
  shows: (source, state) => source === SOURCE && runs(state),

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
        return !!found.push({ ...item, ...episodeOf(item), thumbnail: picture(item), begun });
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

  open: inApp,
  inScript: (hass) => ({ source: SOURCE, search: searchButton(hass) }),

  // The app turns down whatever it gets until it has signed in.
  isWaking: (why) => why.startsWith('(401) unauthorized'),
  // A player says the number that the item has in its ID. For a series or a season it has that of an episode.
  has({ media_content_id: id, media_content_type: type }, { media_content_id: now }) {
    const [, wanted] = /^plex:\/\/[^/]+\/(\d+)/.exec(id) ?? [], playing = String(now ?? '');
    return wanted && /^\d+$/.test(playing) ? playing === wanted || (type === 'movie' || type === 'episode' ? false : undefined) : undefined;
  },

  play(hass, setup, { media_content_id, media_content_type }) {
    const app = inApp(hass, setup), player = app === 'ready' ? setup.player : app ? undefined : onTv(hass, setup);
    return player ? ['media_player', 'play_media', { entity_id: player, media_content_id, media_content_type }] : undefined;
  },
};
