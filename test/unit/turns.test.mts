import assert from 'node:assert/strict';
import { test } from 'node:test';
import { itemsHtml } from '../../src/features/music/browser-view.ts';
import { takeTurn } from '../../src/features/music/turns.ts';
import { homeStore } from '../../src/home/store.ts';

test('what is picked last on a player counts, and nothing does for another viewer', () => {
  const first = takeTurn('media_player.one'), other = takeTurn('media_player.two');
  assert.deepEqual([first(), other()], [true, true]);
  const second = takeTurn('media_player.one');
  assert.deepEqual([first(), second(), other()], [false, true, true]);
  homeStore.connect({ connection: {}, callWS: async () => ({}), user: { id: 'another' } });
  assert.deepEqual([second(), other()], [false, false]);
});

test('a large folder shows its first page in the order of the kinds, with every item where its number says', () => {
  const items = Array.from({ length: 10000 }, (_, i) => ({ title: `T${i}`, media_content_id: String(i), media_content_type: 'x', media_class: i % 2 ? 'track' : 'album' }));
  const view = { embedded: false, adding: false, url: () => '', grid: false };
  const { shown } = itemsHtml(items, { ...view, limit: 60 });
  assert.deepEqual(shown, items.filter(({ media_class: kind }) => kind === shown[0]!.media_class).slice(0, 60));
  const all = itemsHtml(items, { ...view, limit: 10000 }).shown;
  assert.deepEqual([all.length, new Set(all).size, all.slice(0, 60)], [10000, 10000, shown]);
});
