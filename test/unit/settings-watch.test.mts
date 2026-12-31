import test from 'node:test';
import assert from 'node:assert/strict';
import { HomeStore, SETTINGS_KEY } from '../../src/home/store.ts';
import { FIRST_WAIT } from '../../src/home/watch.ts';

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

test('a failed settings subscription retries, revalidates and releases pending subscriptions when replaced', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const store = new HomeStore(), pending = Promise.withResolvers<() => void>();
  let calls = 0, reads = 0, closed = 0, name = 'Den';
  const callWS = async () => {
    reads++;
    return { [SETTINGS_KEY]: { version: 2, rooms: { den: { name } } } };
  };
  const connection = { subscribeEvents: async () => {
    if (++calls === 1) throw Error('offline');
    return () => { closed++; };
  } };
  store.connect({ connection, callWS });
  await settle();
  name = 'Study';
  t.mock.timers.tick(FIRST_WAIT);
  await settle();
  assert.deepEqual([calls, reads, store.home?.rooms[0]?.name], [2, 2, 'Study']);
  store.connect({ connection: { subscribeEvents: () => pending.promise }, callWS });
  assert.equal(closed, 1);
  store.connect({ connection: {}, callWS });
  pending.resolve(() => { closed++; });
  await settle();
  assert.equal(closed, 2);
});

test('reconnecting and returning to a visible dashboard refresh once, ordinary changes do not', async (t) => {
  const page = Object.assign(new EventTarget(), { hidden: true }), events = new EventTarget();
  Object.defineProperty(globalThis, 'document', { configurable: true, value: page });
  t.after(() => { Reflect.deleteProperty(globalThis, 'document'); });
  const store = new HomeStore();
  let reads = 0;
  const hass = { connection: events, callWS: async () => { reads++; return { [SETTINGS_KEY]: { version: 2, rooms: {} } }; } };
  store.connect(hass);
  await settle();
  store.connect({ ...hass });
  page.dispatchEvent(new Event('visibilitychange'));
  await settle();
  assert.equal(reads, 1);
  events.dispatchEvent(new Event('ready'));
  page.hidden = false;
  page.dispatchEvent(new Event('visibilitychange'));
  await settle();
  assert.equal(reads, 2);
  store.connect({ ...hass, connection: {} });
  events.dispatchEvent(new Event('ready'));
  await settle();
  assert.equal(reads, 3);
});
