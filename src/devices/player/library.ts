// Asking Home Assistant's media browser for what a player can play.

import { fields } from '../../core/ha.ts';
import type { Folder, LibraryHass, MediaItem } from './types.ts';

function isMediaItem(value: unknown): value is MediaItem {
  const item = fields(value);
  return typeof item.title === 'string' && typeof item.media_content_id === 'string' &&
    typeof item.media_content_type === 'string' &&
    (item.media_class == null || typeof item.media_class === 'string') &&
    (item.thumbnail == null || typeof item.thumbnail === 'string') &&
    (item.can_play == null || typeof item.can_play === 'boolean') &&
    (item.can_expand == null || typeof item.can_expand === 'boolean');
}
/** The items of an answer, without what isn't one. */
export const mediaItems = (value: unknown) => (Array.isArray(value) ? value.filter(isMediaItem) : []);

export const ask = (hass: LibraryHass | undefined, message: Record<string, unknown> & { type: string }) => Promise.resolve(hass?.callWS?.(message));

/** One folder of what a player can play. Its `children` are what is in it. */
export const askLibrary = (hass: LibraryHass | undefined, player: string, { id, type }: Folder) =>
  ask(hass, { type: 'media_player/browse_media', entity_id: player, media_content_id: id, media_content_type: type });
