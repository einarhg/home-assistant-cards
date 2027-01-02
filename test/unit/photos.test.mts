// Photos for a screen that nobody uses: which there are, where they load from, and in what order they come.

import assert from 'node:assert/strict';
import test from 'node:test';
import type { TestContext } from 'node:test';
import { signedUrl } from '../../src/core/signed.ts';
import { openFolder, photoUrl } from '../../src/devices/photos/index.ts';
import type { PhotoHass } from '../../src/devices/photos/index.ts';
import { Slideshow } from '../../src/features/photos/slideshow.ts';
import { album, ALBUM } from '../states.mts';

/** Home Assistant with this album, and a page that loads every photo but the `broken` ones. */
function made(t: TestContext, photos: number[], broken: number[] = []) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  const asked: string[] = [], answers: Record<string, unknown> = album(...photos), page = globalThis as Record<string, unknown>;
  class FakeImage {
    src = ''; alt = ''; draggable = true; naturalWidth = 1500; naturalHeight = 1000;
    decode() { return broken.some((n) => this.src.includes(`/demo/${n}/`)) ? Promise.reject(new Error('no picture')) : Promise.resolve(); }
  }
  const seen = { hidden: false };
  Object.assign(page, { Image: FakeImage, document: seen });
  t.after(() => { delete page.Image; delete page.document; });
  const hass = {
    callWS: async ({ type, media_content_id: id, path }: Record<string, unknown>) => {
      asked.push(String(type));
      if (type === 'auth/sign_path') return { path: `${String(path)}?authSig=test` };
      if (type === 'media_source/resolve_media') return { url: `/media/${String(id).split('/').at(-1)}?authSig=test` };
      return answers[`${String(type)} ${String(id)}`] ?? {};
    },
    hassUrl: (path: string) => `https://home.test${path}`,
  };
  const settled = async () => { for (let i = 0; i < 12; i++) await new Promise((done) => { setImmediate(done); }); };
  const show = new Slideshow({ clientWidth: 667, clientHeight: 375 } as HTMLElement, () => {});
  const number = () => { const id = show.slides[show.top]?.id; return id && Number(id.split('|')[3]); };
  return { hass: hass as PhotoHass, asked, answers, seen, show, settled, number, minute: async () => { t.mock.timers.tick(60_000); await settled(); } };
}

test('a folder has its photos, without its videos and its folders', async (t) => {
  const { hass } = made(t, [1, 2]), { photos, folders } = await openFolder(hass, ALBUM);
  assert.deepEqual([photos.map(({ title }) => title), folders.map(({ title }) => title)], [['IMG_1', 'IMG_2'], ['IMG_10']]);
});

test('Immich gives a photo at the size of a screen, and any other folder its files', async (t) => {
  const { hass } = made(t, [1]), [photo] = (await openFolder(hass, ALBUM)).photos;
  assert.equal(await photoUrl(hass, photo!), 'https://home.test/immich/demo/1/preview/image/jpeg?authSig=test');
  const own = { title: 'Lake', media_content_type: 'image/jpeg', media_content_id: 'media-source://media_source/local/lake.jpg' };
  assert.equal(await photoUrl(hass, own), 'https://home.test/media/lake.jpg?authSig=test');
  await assert.rejects(photoUrl({ callWS: async () => ({}) }, own));
});

test('every photo comes once before one comes again, never the same twice in a row, and only two are kept', async (t) => {
  const { hass, show, settled, number, minute } = made(t, [1, 2, 3, 5, 6]), order: unknown[] = [];
  show.run(hass, ALBUM);
  await settled();
  for (let i = 0; i < 20; i++) {
    order.push(number());
    assert.ok(show.slides.length <= 2);
    await minute();
  }
  assert.deepEqual([...order.slice(0, 5)].sort(), [1, 2, 3, 5, 6]);
  assert.ok(order.every((n, i) => n && n !== order[i - 1]), order.join());
  show.stop();
  assert.deepEqual([show.on, show.slides], [false, []]);
});

test('a broken photo makes place for the next one within a second, and an album of only broken ones isn’t asked all the time', async (t) => {
  const { hass, show, settled, number } = made(t, [4, 2], [4]);
  show.run(hass, ALBUM);
  await settled();
  t.mock.timers.tick(1000);
  await settled();
  assert.equal(number(), 2);
  show.stop();
  t.mock.timers.reset();
  const none = made(t, [4, 7], [4, 7]);
  none.show.run(none.hass, ALBUM);
  await none.settled();
  for (let i = 0; i < 120; i++) { t.mock.timers.tick(5000); await none.settled(); }
  assert.equal(none.show.on, false);
  assert.ok(none.asked.length < 30, `${none.asked.length} questions in ten minutes`);
});

test('an empty album shows nothing, a page that nobody sees loads nothing, and one photo alone stays', async (t) => {
  const empty = made(t, []);
  empty.show.run(empty.hass, ALBUM);
  await empty.settled();
  await empty.minute();
  assert.deepEqual([empty.show.on, empty.asked], [false, ['media_source/browse_media']]);
  t.mock.timers.reset();
  const one = made(t, [1]);
  one.seen.hidden = true;
  one.show.run(one.hass, ALBUM);
  await one.settled();
  assert.deepEqual([one.show.on, one.asked.length], [false, 1]);
  one.seen.hidden = false;
  await one.minute();
  const { length } = one.asked;
  await one.minute();
  assert.deepEqual([one.number(), one.asked.length], [1, length]);
});

test('what is stopped while a photo loads stays stopped', async (t) => {
  const { hass, show, settled } = made(t, [1, 2]);
  show.run(hass, ALBUM);
  show.stop();
  await settled();
  assert.equal(show.on, false);
});

test('a touch in between doesn’t start the album over, and doesn’t ask for it again', async (t) => {
  const { hass, show, settled, number, asked } = made(t, [1, 2, 3, 5, 6]), order: unknown[] = [];
  for (let i = 0; i < 5; i++) {
    show.run(hass, ALBUM);
    await settled();
    order.push(number());
    show.stop();
  }
  assert.deepEqual(order.sort(), [1, 2, 3, 5, 6]);
  assert.equal(asked.filter((type) => type === 'media_source/browse_media').length, 1);
});

test('a different viewer, privilege or folder immediately retires both photo slots', async t => {
  const { show, hass, settled, asked } = made(t, [1, 2]);
  const host = { ...hass, connection: {}, user: { id: 'one', is_admin: true } };
  show.run(host, ALBUM);
  await settled();
  assert.equal(show.on, true);
  host.user.is_admin = false;
  show.run(host, ALBUM);
  assert.deepEqual(show.slides, []);
  await settled();
  host.user.id = 'two';
  show.run(host, ALBUM);
  assert.deepEqual(show.slides, []);
  await settled();
  show.run(host, 'empty');
  assert.deepEqual(show.slides, []);
  await settled();
  assert.equal(asked.filter(type => type === 'media_source/browse_media').length, 4);
});

test('a signed address returned after stopping never starts a download', async t => {
  const { show, hass, settled } = made(t, [1]);
  let images = 0;
  Object.assign(globalThis, { Image: class { constructor() { images++; } } });
  const signed = Promise.withResolvers<unknown>();
  let requested = false;
  show.run({ ...hass, callWS: query => {
    if (query.type !== 'auth/sign_path') return hass.callWS(query);
    requested = true;
    return signed.promise;
  } }, ALBUM);
  await settled();
  assert.ok(requested);
  show.stop();
  signed.resolve({ path: '/media/photo.jpg?authSig=test' });
  await settled();
  assert.equal(images, 0);
});

test('only local picture paths can be signed and returned', async () => {
  for (const path of ['//other.test/x', '/\\other.test/x', '/\n/other.test/x', 'https://other.test/x']) {
    let requests = 0;
    const hass = { callWS: async () => { requests++; return { path }; } };
    await assert.rejects(signedUrl(hass, path, 300));
    assert.equal(requests, 0);
    await assert.rejects(signedUrl(hass, '/media/photo.jpg', 300));
    assert.equal(requests, 1);
  }
});
