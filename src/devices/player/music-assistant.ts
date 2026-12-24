// Music Assistant: its library, search, and moving the music to another speaker.

import { fields, stateOf } from '../../core/ha.ts';
import type { Word } from '../../core/languages.ts';
import { usesPlatform } from '../facts.ts';
import type { Folder, LibraryHass, MediaItem, PlayerModule } from './types.ts';

const TYPE = 'music_assistant';

function isMediaItem(value: unknown): value is MediaItem {
  const item = fields(value);
  return typeof item.title === 'string' && typeof item.media_content_id === 'string' &&
    typeof item.media_content_type === 'string' &&
    (item.media_class == null || typeof item.media_class === 'string') &&
    (item.thumbnail == null || typeof item.thumbnail === 'string') &&
    (item.can_play == null || typeof item.can_play === 'boolean') &&
    (item.can_expand == null || typeof item.can_expand === 'boolean');
}
const items = (value: unknown) => (Array.isArray(value) ? value.filter(isMediaItem) : []);
const ask = (hass: LibraryHass | undefined, message: Record<string, unknown> & { type: string }) => Promise.resolve(hass?.callWS?.(message));

export const musicAssistant: PlayerModule = {
  kind: 'player',
  id: 'music-assistant',
  name: 'Music Assistant',
  roles: {},
  fits: (device) => (usesPlatform(device, TYPE) ? 2 : 0),
  folders: [
    { id: 'playlists', type: TYPE, name: 'Playlists', icon: 'mdi:playlist-music' },
    { id: 'radio', type: TYPE, name: 'Radio', icon: 'mdi:radio' },
    { id: 'albums', type: TYPE, name: 'Albums', icon: 'mdi:album' },
    { id: 'artists', type: TYPE, name: 'Artists', icon: 'mdi:account-music' },
  ] satisfies (Folder & { name: Word; icon: string })[],

  async open(hass, player, { id, type }) {
    const answer = await ask(hass, { type: 'media_player/browse_media', entity_id: player, media_content_id: id, media_content_type: type });
    return items(fields(answer).children);
  },

  /** Playlists and albums in Music Assistant's own order: played last, then added last. */
  async recent(hass, player) {
    const entry = fields(await ask(hass, { type: 'config/entity_registry/get', entity_id: player })).config_entry_id;
    const [playlists = [], albums = []] = await Promise.all(['playlist', 'album'].map(async (kind) => {
      const answer = await ask(hass, {
        type: 'call_service', domain: 'music_assistant', service: 'get_library', return_response: true,
        service_data: { config_entry_id: entry, media_type: kind, order_by: 'last_played_desc', limit: 12 },
      });
      const list = fields(fields(answer).response).items;
      return items((Array.isArray(list) ? list : []).map(fields).map(({ name, uri, image, artists }) => {
        const artist = Array.isArray(artists) ? artists.map((a) => fields(a).name).filter(Boolean).join('/') : '';
        return {
          title: artist ? `${artist} - ${String(name)}` : name, media_class: kind, media_content_id: uri, media_content_type: 'music',
          thumbnail: image, can_play: true, can_expand: true,
        };
      }));
    }));
    return Array.from({ length: Math.max(playlists.length, albums.length) }, (_, i) => [playlists[i], albums[i]]).flat().filter((item) => !!item);
  },

  async search(hass, player, text) {
    const answer = await ask(hass, {
      type: 'call_service', domain: 'media_player', service: 'search_media',
      service_data: { search_query: text }, target: { entity_id: player }, return_response: true,
    });
    const response = fields(fields(answer).response);
    return items(fields(response[player] || response).result);
  },

  play: (player, item, queue) => ['media_player', 'play_media', {
    entity_id: player, media_content_id: item.media_content_id, media_content_type: item.media_content_type, enqueue: queue ? 'add' : 'replace',
  }],
  speakers: (hass) => Object.keys(hass?.states ?? {}).filter((id) => {
    const entry = hass?.entities?.[id];
    return id.startsWith('media_player.') && entry?.platform === TYPE && !entry.hidden && stateOf(hass, id) !== 'unavailable';
  }),
  move: (from, to, playing) => ['music_assistant', 'transfer_queue', { entity_id: to, source_player: from, auto_play: playing }],
};
