import assert from 'node:assert/strict';
import { test } from 'node:test';
import { itemsHtml } from '../../src/features/music/browser-view.ts';
import { send, takeTurn } from '../../src/features/music/turns.ts';
import { homeStore } from '../../src/home/store.ts';

test('what is picked last on a player counts, and nothing does for another viewer', () => {
  const first = takeTurn('media_player.one', {}), other = takeTurn('media_player.two', {});
  assert.deepEqual([first(), other()], [true, true]);
  const second = takeTurn('media_player.one', {});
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

const library = { play: (player: string, { title }: { title: string }, queue: boolean) => ['media_player', 'play_media', { player, title, queue }] } as never;
/** A connection whose commands wait until they are answered. */
function home(user = 'one') {
  const sent: string[] = [], answers: ((error?: unknown) => void)[] = [];
  const hass = { states: {}, connection: {}, user: { id: user }, callWS: async () => ({}),
    callService: (_domain: string, service: string, { title, queue }: Record<string, unknown>) => {
      sent.push(service === 'shuffle_set' ? 'shuffle' : `${queue ? 'add' : 'play'} ${String(title)}`);
      return new Promise<void>((resolve, reject) => { answers.push((error) => (error ? reject(error as Error) : resolve())); });
    } };
  const tap = (title: string, add: boolean, shuffle?: boolean) => {
    const { sent: done, wanted } = send({ hass: hass as never, library, player: 'media_player.q', item: { title } as never, add, shuffle }, () => true);
    return done.then(wanted, () => 'failed');
  };
  const settled = () => new Promise<void>((done) => { setImmediate(done); });
  return { hass, sent, tap, answer: async (error?: unknown) => { answers.shift()!(error); await settled(); } };
}

test('what is added goes into the queue in the order of the taps, also after one that fails', async () => {
  const { hass, sent, tap, answer } = home();
  homeStore.connect(hass);
  const taps = [tap('A', true, true), tap('B', true), tap('C', true)];
  assert.deepEqual(sent, ['shuffle']);
  await answer();
  assert.deepEqual(sent, ['shuffle', 'add A']);
  await answer(new Error('no'));
  assert.deepEqual(sent, ['shuffle', 'add A', 'add B']);
  await answer();
  await answer();
  assert.deepEqual([sent.at(-1), await Promise.all(taps)], ['add C', ['failed', true, true]]);
});

test('what is added after something that is to play comes after it, and what waits goes with a queue that is replaced', async () => {
  const { hass, sent, tap, answer } = home();
  homeStore.connect(hass);
  const first = tap('A', false, true), added = tap('B', true);
  await answer();
  assert.deepEqual(sent, ['shuffle', 'play A']);
  await answer();
  assert.deepEqual([sent.at(-1), await first], ['add B', true]);
  const waits = tap('C', true), newer = tap('D', false);
  assert.equal(sent.at(-1), 'play D');
  await answer();
  await answer();
  assert.deepEqual([await added, await waits, await newer, sent.includes('add C')], [false, false, true, false]);
});

test('nothing that waits is added for another viewer, and a connection that is gone sends nothing and takes nobody’s turn', async () => {
  const one = home(), two = home('two');
  homeStore.connect(one.hass);
  const waits = one.tap('A', true, true);
  homeStore.connect(two.hass);
  await one.answer();
  assert.deepEqual([await waits, one.sent], [false, ['shuffle']]);
  const live = two.tap('B', false, true);
  assert.deepEqual([await one.tap('C', false, true), await one.tap('D', true), one.sent.length], [false, false, 1]);
  await two.answer();
  await two.answer();
  assert.deepEqual([await live, two.sent], [true, ['shuffle', 'play B']]);
});
