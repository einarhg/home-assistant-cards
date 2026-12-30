// Asking Home Assistant's media browser for what a player can play.

import type { Folder, LibraryHass } from './types.ts';

export const ask = (hass: LibraryHass | undefined, message: Record<string, unknown> & { type: string }) => Promise.resolve(hass?.callWS?.(message));

/** One folder of what a player can play. Its `children` are what is in it. */
export const askLibrary = (hass: LibraryHass | undefined, player: string, { id, type }: Folder) =>
  ask(hass, { type: 'media_player/browse_media', entity_id: player, media_content_id: id, media_content_type: type });
