import { test } from 'node:test';
import assert from 'node:assert/strict';
import { musicAssistant } from '../../src/devices/player/music-assistant.ts';
import { MusicFolders } from '../../src/features/music/folders.ts';
import type { MediaItem } from '../../src/core/media.ts';

test('music folders share reads, expire, and ignore invalidated replies', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const pending: Array<(items: MediaItem[]) => void> = [];
  const library = { ...musicAssistant, open: () => new Promise<MediaItem[]>(resolve => pending.push(resolve)) };
  const folder = { type: 'album', id: 'one' };
  const cache = new MusicFolders(undefined, 'player', library);
  const read = () => cache.browse(folder, library, undefined, 'player');
  const first = read(), second = read();
  assert.equal(pending.length, 1);
  cache.delete(folder);
  const third = read();
  pending[1]!([]);
  await third;
  pending[0]!([{ title: 'Old', media_content_type: 'music', media_content_id: 'one' }]);
  await Promise.all([first, second]);
  assert.deepEqual(await read(), []);
  t.mock.timers.tick(300000);
  const refreshed = read();
  assert.equal(pending.length, 3);
  pending[2]!([]);
  await refreshed;
});
