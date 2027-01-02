import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { LOOK, SelfUpdate, UNTOUCHED } from '../../src/ui/self-update.ts';
import type { Page } from '../../src/ui/self-update.ts';

const OLD = 'http://ha.test/local/community/home-assistant-cards/home-cards.js?v=1', NEW = '/local/community/home-assistant-cards/home-cards.js?v=2';

/** A page with old cards that nobody has touched for long, and Home Assistant's list of card files. */
function open(t: TestContext, is: { untouched?: number; editing?: boolean; broken?: boolean; there?: boolean; refuses?: boolean } = {}) {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const seen = { reloads: 0, remembered: null as string | null };
  const now = { untouched: UNTOUCHED, there: true, ...is };
  const page: Page = {
    own: OLD, watch() {}, untouched: () => now.untouched, editing: () => !!now.editing, broken: () => !!now.broken, has: async () => now.there,
    remember(address) { if (!now.refuses) seen.remembered = address; return !now.refuses; }, remembered: () => seen.remembered, reload() { seen.reloads++; },
  };
  const card = { unsaved: false };
  let tell: (changes: unknown) => void = () => {};
  const begin = () => {
    const update = new SelfUpdate(page);
    update.add(card);
    update.connect({ subscribeMessage: (listener) => { tell = listener; return undefined; } });
    return update;
  };
  const settle = () => new Promise<void>((resolve) => { setImmediate(resolve); });
  const list = async (url: string, change_type = 'updated') => { tell([{ change_type, item: { url } }]); await settle(); };
  const later = async () => { t.mock.timers.tick(LOOK); await settle(); };
  return { now, seen, card, update: begin(), begin, list, later, tell: (changes: unknown) => tell(changes) };
}

test('a page that nobody uses loads newer cards at once, and once', async (t) => {
  const page = open(t);
  await page.list(new URL(OLD).pathname + '?v=1', 'added');
  assert.equal(page.seen.reloads, 0);
  await page.list(NEW);
  await page.later();
  assert.equal(page.seen.reloads, 1);
});

test('a page in use waits until nobody has touched it for a minute', async (t) => {
  const page = open(t, { untouched: 1000 });
  await page.list(NEW);
  await page.later();
  assert.equal(page.seen.reloads, 0);
  page.now.untouched = UNTOUCHED;
  await page.later();
  assert.equal(page.seen.reloads, 1);
});

test('settings that the old cards do not understand load the newer ones without waiting', async (t) => {
  const page = open(t, { untouched: 0, broken: true });
  await page.later();
  assert.equal(page.seen.reloads, 0, 'without newer cards it is a mistake in the settings');
  await page.list(NEW);
  assert.equal(page.seen.reloads, 1);
});

test('nothing unsaved is lost, and another page of Home Assistant is left alone', async (t) => {
  const page = open(t, { broken: true });
  page.card.unsaved = true;
  await page.list(NEW);
  page.card.unsaved = false;
  page.now.editing = true;
  await page.later();
  page.now.editing = false;
  page.update.remove(page.card);
  await page.later();
  assert.equal(page.seen.reloads, 0);
  page.update.add(page.card);
  await page.later();
  assert.equal(page.seen.reloads, 1);
});

test('it never loads in circles: not twice for one address, and not when the browser cannot remember it', async (t) => {
  const page = open(t);
  await page.list(NEW);
  page.begin(); // loaded again, with the old cards still
  await page.list(NEW, 'added');
  await page.later();
  assert.equal(page.seen.reloads, 1);
  await page.list(NEW.replace('v=2', 'v=3'));
  assert.equal(page.seen.reloads, 2);
});

test('it waits while Home Assistant cannot give the file, and does nothing without a memory', async (t) => {
  const page = open(t, { there: false });
  await page.list(NEW);
  assert.equal(page.seen.reloads, 0);
  page.now.refuses = page.now.there = true;
  await page.later();
  assert.equal(page.seen.reloads, 0);
  page.now.refuses = false;
  await page.later();
  assert.equal(page.seen.reloads, 1);
});

test('files of other cards, a removed one and answers that make no sense change nothing, and going back does', async (t) => {
  const page = open(t, { untouched: 0 });
  await page.list('/local/other/home-cards.js?v=2');
  await page.list(NEW, 'removed');
  page.tell('?');
  page.tell([null, { change_type: 'added' }, { change_type: 'added', item: { url: 'http://' } }, { change_type: 'added', item: { url: NEW } }]);
  await page.list(OLD); // the older cards are back before anything happened
  page.now.untouched = UNTOUCHED;
  await page.later();
  assert.equal(page.seen.reloads, 0);
});

test('a Home Assistant without that list keeps working', async () => {
  const update = new SelfUpdate({ own: OLD, watch() {} } as Page);
  update.connect(undefined);
  update.connect({});
  update.connect({ subscribeMessage: () => Promise.reject(new Error('unknown command')) });
  await new Promise((resolve) => { setImmediate(resolve); });
});

test('a check of newer cards that began with another connection reloads nothing', async (t) => {
  const answer = Promise.withResolvers<boolean>();
  let reloads = 0, asked = 0;
  t.mock.timers.enable({ apis: ['setInterval'] });
  const update = new SelfUpdate({ own: OLD, watch() {}, untouched: () => UNTOUCHED, editing: () => false, broken: () => false, remember: () => true, remembered: () => null,
    has: () => { asked++; return answer.promise; }, reload() { reloads++; } });
  update.add({ unsaved: false });
  const connection = () => {
    let tell: (changes: unknown) => void = () => {};
    return { subscribeMessage: (listener: typeof tell) => { tell = listener; return undefined; }, news: () => tell([{ change_type: 'updated', item: { url: NEW } }]) };
  };
  const one = connection(), two = connection();
  const settle = () => new Promise<void>((resolve) => { setImmediate(resolve); });
  update.connect(one);
  one.news();
  update.connect(two);
  answer.resolve(true);
  await settle();
  t.mock.timers.tick(LOOK);
  await settle();
  assert.deepEqual([asked, reloads], [1, 0]);
  two.news();
  await settle();
  assert.equal(reloads, 1, 'the newer connection says so itself');
});
