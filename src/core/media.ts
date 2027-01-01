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

const isOr = (type: string, value: unknown) => value === undefined || typeof value === type;
/** What a shelf says of an episode, or of what somebody is in the middle of. */
function isForShelf(item: MediaItem) {
  const { begun, series, season, episode } = fields(item);
  return isOr('boolean', begun) && isOr('string', series) && isOr('number', season) && isOr('number', episode);
}

/**
 * The list that a private module gives, checked once before anybody keeps, shares or draws it. `name`: the function that gave it. An answer that is no
 * list can't be used, and says so. Of a list the items that are none are left out, as from Home Assistant itself.
 */
export function listFrom(name: string, answer: unknown) {
  if (!Array.isArray(answer)) throw new Error(`${name}() gives no list`);
  const items = mediaItems(answer).filter(isForShelf);
  if (answer.length && !items.length) throw new Error(`${name}() gives a list without a usable item`);
  return items;
}
