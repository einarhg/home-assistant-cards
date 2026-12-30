// Photos in the folders of Home Assistant's media browser: an album of a photo library, or pictures on a disk of its own.

import { fields, pictureUrl } from '../../core/ha.ts';
import type { HassPictures } from '../../core/ha.ts';
import type { HassWebSocket } from '../../core/history.ts';
import { mediaItems } from '../../core/media.ts';
import type { MediaItem } from '../../core/media.ts';
import { signedUrl } from '../../core/signed.ts';
import { immich } from './immich.ts';

/** What a library does its own way. Any other works too, with its files as they are. */
export interface PhotoLibrary {
  id: string;
  /** Where Home Assistant has this photo at a size for a screen, if it is one of this library. */
  picture(photo: MediaItem): string | undefined;
}
const libraries: readonly PhotoLibrary[] = [immich];

export type PhotoHass = HassWebSocket & HassPictures;
/** For so many seconds an address works. It is asked for just before the photo is loaded. */
const EXPIRES = 300;

const isPhoto = ({ media_class: is, media_content_type: type, can_expand: opens }: MediaItem) => !opens && (is === 'image' || type.startsWith('image/'));

/** What is in a folder: its photos, without videos, and the folders in it. Without one: everything Home Assistant has. */
export async function openFolder(hass: HassWebSocket, folder?: string) {
  const items = mediaItems(fields(await hass.callWS({ type: 'media_source/browse_media', ...(folder && { media_content_id: folder }) })).children);
  return { photos: items.filter(isPhoto), folders: items.filter(({ can_expand: opens }) => opens) };
}

/** Where a photo can be loaded from now. */
export async function photoUrl(hass: PhotoHass, photo: MediaItem) {
  const path = libraries.map((library) => library.picture(photo)).find(Boolean);
  if (path) return signedUrl(hass, path, EXPIRES);
  const answer = await hass.callWS({ type: 'media_source/resolve_media', media_content_id: photo.media_content_id, expires: EXPIRES });
  const url = pictureUrl(hass, fields(answer).url);
  if (!url) throw new Error('Home Assistant gave no address for a photo');
  return url;
}
