// What a player module offers beyond Home Assistant's own media player: a library to choose from, and speakers to move
// the music between.

import type { HassServices } from '../../core/ha.ts';
import type { HassWebSocket } from '../../core/history.ts';
import type { Call, Described } from '../facts.ts';
import type { MakeModule } from '../registry.ts';
import type { PlayerHass } from './player.ts';

export type LibraryHass = PlayerHass & Partial<HassServices & HassWebSocket>;

export interface MediaItem {
  title: string;
  media_content_id: string;
  media_content_type: string;
  media_class?: string | null;
  thumbnail?: string | null;
  can_play?: boolean | null;
  can_expand?: boolean | null;
}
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
}
