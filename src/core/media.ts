// What Home Assistant's media browser answers with: folders, and what is in them.

import { fields } from './ha.ts';

export interface MediaItem {
  title: string;
  media_content_id: string;
  media_content_type: string;
  media_class?: string | null;
  thumbnail?: string | null;
  can_play?: boolean | null;
  can_expand?: boolean | null;
}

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
