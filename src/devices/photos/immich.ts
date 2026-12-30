// Immich. Its own file may be of a kind that no browser shows, and the small picture is too small for a screen. There is one between them.

import type { PhotoLibrary } from './index.ts';

export const immich: PhotoLibrary = {
  id: 'immich',
  picture: ({ media_content_id: id, thumbnail }) => (id.startsWith('media-source://immich/') && thumbnail?.startsWith('/immich/')
    ? thumbnail.replace(/\/thumbnail\/.*$/, '/preview/image/jpeg') : undefined),
};
