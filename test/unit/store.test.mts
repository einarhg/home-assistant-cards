import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { HomeStore, SETTINGS_KEY, SETTINGS_PAGE, saveSettings } from '../../src/home/store.ts';
import type { Ask } from '../../src/home/store.ts';

const named = (name: string) => ({ version: 2, rooms: { loft: { name } } });
const page = (name: string) => ({ [SETTINGS_KEY]: named(name) });
const tick = () => new Promise((done) => setImmediate(done));

test('the latest settings read wins over old data, errors and removal', async () => {
  for (const answer of [page('Older'), {}, new Error('Late')]) {
    const store = new HomeStore();
    let resolve!: (value: unknown) => void;
    let first = true;
    store.connect({ callWS: async () => {
      if (!first) return page('Newer');
      first = false;
      const response = await new Promise((done) => { resolve = done; });
      if (response instanceof Error) throw response;
      return response;
    } });
    await store.load();
    resolve(answer);
    await tick();
    assert.equal(store.home?.rooms[0]?.name, 'Newer');
    assert.equal(store.trouble.kind, 'none');
  }
});

test('simultaneous writers keep the original base until their turn', async () => {
  let data: Record<string, unknown> = page('Old');
  const ask: Ask = async (message) => {
    if (message.type === 'lovelace/dashboards/list') return [{ url_path: SETTINGS_PAGE }];
    if (message.type === 'lovelace/config/save') data = message.config as Record<string, unknown>;
    return data;
  };
  const save = (name: string) => saveSettings(ask, named(name), { settings: named('Old') });
  const result = await Promise.allSettled([save('First'), save('Second')]);
  assert.deepEqual(result.map(({ status }) => status), ['fulfilled', 'rejected']);
  assert.deepEqual(data[SETTINGS_KEY], named('First'));
});

test('a view change between reads stops the whole-page write', async () => {
  let n = 0;
  const ask: Ask = async ({ type }) => {
    if (type === 'lovelace/dashboards/list') return [{ url_path: SETTINGS_PAGE }];
    assert.equal(type, 'lovelace/config');
    return { ...page('Old'), views: [{ title: String(++n) }] };
  };
  await assert.rejects(saveSettings(ask, named('Next'), { settings: named('Old') }), /somebody changed/);
});

function storage(t: TestContext) {
  const kept = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: kept.get.bind(kept), setItem: kept.set.bind(kept), removeItem: kept.delete.bind(kept),
  } });
  t.after(() => { Reflect.deleteProperty(globalThis, 'localStorage'); });
  return kept;
}

test('a confirmed deletion evicts the old home, and units and time zone update in place', async (t) => {
  const kept = storage(t);
  let data: unknown = page('Studio');
  const store = new HomeStore(), hass = { callWS: async () => data };
  store.connect(hass);
  await tick();
  assert.equal(store.home?.units.temperature, '°C');
  store.connect({ ...hass, config: { time_zone: 'Atlantic/Reykjavik', unit_system: { temperature: '°F' } } });
  await tick();
  assert.equal(store.home?.timeZone, 'Atlantic/Reykjavik');
  assert.equal(store.home?.units.temperature, '°F');
  assert.equal(kept.size, 1);
  data = {};
  await store.load();
  assert.equal(kept.size, 0);
  const next = new HomeStore();
  next.connect(hass);
  assert.equal(next.home, undefined);
});

test('a faulty subscriber cannot stop other cards', async (t) => {
  t.mock.method(console, 'error', () => {});
  const store = new HomeStore();
  let drawn = false;
  store.subscribe(() => { throw new Error('bad option'); });
  store.subscribe(() => { drawn = true; });
  await store.show(named('Studio'));
  assert.ok(drawn);
});

test('a malformed response keeps the working copy with a notice until recovery', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const store = new HomeStore();
  let response: unknown = page('Before');
  store.connect({ callWS: async () => response });
  await tick();
  const home = store.home;
  response = null;
  await store.load();
  assert.equal(store.home, home);
  assert.equal(store.trouble.kind, 'unreachable');
  response = page('Before');
  await store.load();
  assert.equal(store.trouble.kind, 'none');
});

test('a new viewer never starts with the previous viewer’s cached home', async (t) => {
  storage(t);
  const viewer = (id: string) => ({ user: { id }, callWS: async () => page(id) });
  const store = new HomeStore();
  store.connect(viewer('one'));
  await tick();
  assert.equal(store.home?.rooms[0]?.name, 'one');
  const second = new HomeStore();
  second.connect(viewer('two'));
  assert.equal(second.home, undefined);
  await tick();
  assert.deepEqual(second.settings, named('two'));
});
