// What a player module offers beyond Home Assistant's own media player: a library to choose from, and speakers to move
// the music between.

import type { HassServices } from '../../core/ha.ts';
import type { HassWebSocket } from '../../core/history.ts';
import type { MediaItem } from '../../core/media.ts';
import type { Call, Described } from '../facts.ts';
import type { MakeModule } from '../registry.ts';
import type { PlayerHass } from './player.ts';

export type LibraryHass = PlayerHass & Partial<HassServices & HassWebSocket>;

/** A list to open: one of the library's folders, or an item such as an album. */
export interface Folder { id: string; type: string }

export interface PlayerModule extends Described {
  kind: 'player';
  /** The library's folders, with their names in English. `radio` is left out while it is empty. */
  folders: readonly (Folder & { name: string; icon: string })[];
  open(hass: LibraryHass | undefined, player: string, folder: Folder): Promise<MediaItem[]>;
  /** What was played or added last. */
  recent(hass: LibraryHass | undefined, player: string): Promise<MediaItem[]>;
  search(hass: LibraryHass | undefined, player: string, text: string): Promise<MediaItem[]>;
  play(player: string, item: MediaItem, queue: boolean): Call;
  /** The speakers that can take over each other's music. */
  speakers(hass: PlayerHass | undefined): string[];
  move(from: string, to: string, playing: boolean): Call;
}
/** The code of a private module (docs/devices.md) exports this. */
export type PrivatePlayerModule = MakeModule<PlayerModule>;

/** What plays films on the TV, an app or the TV itself. */
export interface FilmModule {
  kind: 'film';
  id: string;
  /** As the cards call it in English, such as in "Follow Plex". */
  name: string;
  icon: string;
  /** Whether what the player reports is what the TV shows. `source` is the TV's input or app, and `state` what the TV says of itself. */
  shows(source: unknown, state: string): boolean;
  /** What the TV's other players call its app while it plays there, such as a Cast player. Without it only `player` tells of a film. */
  app?: string;
  /** What there is to watch: first what somebody is in the middle of, then the newest. With small pictures, or none. One in Home Assistant starts with `/`. */
  shelf?(hass: LibraryHass | undefined, setup: FilmSetup): Promise<ShelfItem[]>;
  /**
   * For an app of the TV itself: what has to happen before `play` can start something in it, such as switching the TV on. The cards ask again until
   * it is 'ready'. 'waits': nothing to do but wait. Nothing: `play` needs no app here.
   */
  open?(hass: LibraryHass | undefined, setup: FilmSetup): Call | 'ready' | 'waits' | undefined;
  /**
   * What a script of Home Assistant needs to know to do the same as `open`, because a screen that goes dark stops asking: what the TV calls the
   * app, and the button that looks for its player.
   */
  inScript?(hass: LibraryHass | undefined): { source: string; search?: string | undefined };
  /**
   * Whether `play` failed because the app is still starting up, and surely started nothing. `why`: what Home Assistant says. Only then the cards
   * send it again. Without this a start is sent once.
   */
  isWaking?(why: string): boolean;
  /** Whether a player that says this has that item, as far as its IDs tell. Nothing when they don't. */
  has?(item: ShelfItem, attributes: Readonly<Record<string, unknown>>): boolean | undefined;
  /** Starts something from the shelf on the TV for films, never on another one. Nothing while that can't be done. */
  play?(hass: LibraryHass | undefined, setup: FilmSetup, item: ShelfItem): Call | undefined;
}
/** The code of a private module for what plays films exports this. */
export type PrivateFilmModule = MakeModule<FilmModule>;
/** Something to watch. `begun`: somebody is in the middle of it. An episode may say which one it is, and of which series. */
export interface ShelfItem extends MediaItem { begun?: boolean; series?: string; season?: number; episode?: number }

/** `tvs`: with several, and nobody has said which one shows films, any of them may. `others`: more players of these TVs. */
export interface FilmSetup {
  player?: string | undefined;
  module?: string | undefined;
  tv?: string | undefined;
  tvs?: string[];
  others?: string[];
  /** The home's script that starts them (home-assistant/film-start.yaml). */
  script?: string;
}
