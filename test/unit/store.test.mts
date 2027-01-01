import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { guardedSave, HomeStore, SETTINGS_KEY, SETTINGS_PAGE, saveSettings } from '../../src/home/store.ts';
import type { Ask } from '../../src/home/store.ts';

const named = (name: string) => ({ version: 2, rooms: { loft: { name } } });
const page = (name: string) => ({ [SETTINGS_KEY]: named(name) });
const tick = () => new Promise((done) => setImmediate(done));
const currentHome = (store: HomeStore) => store.home;

test('queued and pending changes stop on reconnect or privilege loss, even after access returns', async () => {
  for (const reconnect of [false, true]) {
    const store = new HomeStore();
    const started = Promise.withResolvers<void>(), resume = Promise.withResolvers<void>();
    const calls: string[] = [];
    const admin = { user: { id: 'editor', is_admin: true }, connection: {}, callWS: async ({ type }: { type: string }) => {
      if (type === 'lovelace/config') return page('Base');
      calls.push(type);
      started.resolve();
      await resume.promise;
      return [{ url_path: SETTINGS_PAGE }];
    } };
    store.connect(admin);
    await tick();
    const change = () => store.change(() => {});
    const signal = store.operationSignal;
    const jobs = Promise.allSettled([change(), change()]);
    await started.promise;
    if (reconnect) store.connect({ ...admin, connection: {} });
    else {
      store.connect({ ...admin, user: { id: 'editor', is_admin: false } });
      store.connect(admin);
    }
    resume.resolve();
    assert.ok(signal.aborted);
    assert.equal(store.operationSignal.aborted, false);
    assert.deepEqual((await jobs).map(job => job.status), ['rejected', 'rejected']);
    assert.deepEqual(calls, ['lovelace/dashboards/list']);
  }
});

test('an interrupted write is reconciled by reading once without repeating the command', async () => {
  for (const applied of [true, false]) {
    let data: unknown = page('Before'), writes = 0;
    const ask: Ask = async ({ type, config }) => {
      if (type === 'lovelace/dashboards/list') return [{ url_path: SETTINGS_PAGE }];
      if (type === 'lovelace/config/save') {
        writes++;
        if (applied) data = config;
        throw new Error('Interrupted');
      }
      return data;
    };
    const job = saveSettings(ask, named('After'), { settings: named('Before') });
    if (applied) await job;
    else await assert.rejects(job, /Interrupted/);
    assert.equal(writes, 1);
  }
});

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

test('an old card update cannot reopen a retired settings connection', async () => {
  const store = new HomeStore();
  let reads = 0;
  const first = { connection: {}, callWS: async () => {
    reads++;
    return page('Before');
  } };
  const second = { connection: {}, callWS: async () => page('After') };
  store.connect(first);
  await tick();
  store.connect(second);
  await tick();
  store.connect({ ...first });
  await tick();
  assert.equal(reads, 1);
  assert.equal(store.home?.rooms[0]?.name, 'After');
  assert.deepEqual([first, second, undefined, {}].map((hass) => store.isRetired(hass)), [true, false, false, false]);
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
  const store = new HomeStore(), hass = { user: { id: 'resident' }, callWS: async () => data };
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

test('switching accounts while publishing settings cannot populate the next viewer cache', async t => {
  const kept = storage(t);
  const store = new HomeStore();
  const pending = Promise.withResolvers<unknown>();
  const second = { user: { id: 'second', is_admin: false }, connection: {}, callWS: () => pending.promise };
  const stop = store.subscribe(() => {
    if (currentHome(store)?.rooms[0]?.name !== 'First') return;
    stop();
    store.connect(second);
  });
  store.connect({ user: { id: 'first', is_admin: true }, connection: {}, callWS: async () => page('First') });
  await tick();
  assert.equal(kept.size, 0);
  const reload = new HomeStore();
  reload.connect(second);
  assert.equal(currentHome(reload), undefined);
  pending.resolve(page('Second'));
  await tick();
  assert.equal(currentHome(store)?.rooms[0]?.name, 'Second');
});

test('the copies that older versions kept are neither used nor left in the browser', async (t) => {
  const kept = storage(t), old = JSON.stringify([named('Previous viewer'), {}]);
  for (const key of ['home-cards-settings', 'home-cards-settings-one', 'home-cards-shelf']) kept.set(key, old);
  const pending = Promise.withResolvers<unknown>();
  const store = new HomeStore();
  store.connect({ callWS: () => pending.promise });
  assert.equal(currentHome(store), undefined);
  pending.resolve(page('Current home'));
  await tick();
  assert.equal(store.home?.rooms[0]?.name, 'Current home');
  assert.deepEqual([...kept.keys()], ['home-cards-settings-one', 'home-cards-shelf'], 'nobody is known, so nothing is kept');
  store.connect({ user: { id: 'one', is_admin: false }, callWS: async () => page('Current home') });
  await tick();
  assert.deepEqual([...kept.keys()], ['home-cards-shelf', 'home-cards-settings-["one",false]']);
});

test('a privilege change clears the previous home and supersedes its pending reads', async (t) => {
  const kept = storage(t);
  const store = new HomeStore();
  const old = Promise.withResolvers<unknown>(), next = Promise.withResolvers<unknown>();
  let reply = Promise.resolve<unknown>(page('Administrator'));
  const callWS = () => reply;
  store.connect({ user: { id: 'same', is_admin: true }, callWS });
  await tick();
  assert.equal(store.home?.rooms[0]?.name, 'Administrator');
  assert.equal(kept.size, 1);
  reply = old.promise;
  const pending = store.load();
  reply = next.promise;
  store.connect({ user: { id: 'same', is_admin: false }, callWS });
  assert.equal(currentHome(store), undefined);
  assert.equal(store.settings, undefined);
  assert.equal(kept.size, 0);
  old.resolve(page('Obsolete'));
  await pending;
  assert.equal(currentHome(store), undefined);
  next.resolve(page('Resident'));
  await tick();
  assert.equal(store.home?.rooms[0]?.name, 'Resident');
});

test('independent clients share the configured script even if the edit removes it', async () => {
  const old = { ...named('Base'), home: { settings_lock: 'script.guard' } };
  let owner = '', writes = 0, data: Record<string, unknown> = { [SETTINGS_KEY]: old };
  const entered = Promise.withResolvers<void>(), resume = Promise.withResolvers<void>();
  const ask: Ask = async (message) => {
    switch (message.type) {
      case 'call_service': {
        assert.equal(message.service, 'guard');
        assert.equal(message.return_response, true);
        const { writer, release } = message.service_data as { writer: string; release: boolean };
        assert.match(writer, /^w[a-f0-9]{31}$/);
        const granted = (release ? writer : '') === owner;
        if (granted) owner = release ? '' : writer;
        return { response: { granted } };
      }
      case 'lovelace/dashboards/list': return [{ url_path: SETTINGS_PAGE }];
      case 'lovelace/config/save':
        entered.resolve();
        await resume.promise;
        data = message.config as Record<string, unknown>;
        writes++;
        break;
    }
    return data;
  };
  // Bypass the same-page queue as if the calls came from a tablet and the CLI.
  const first = guardedSave(ask, named('First'), old);
  await entered.promise;
  await assert.rejects(guardedSave(ask, named('Second'), old), /lock/);
  assert.ok(owner);
  resume.resolve();
  await first;
  assert.equal(owner, '');
  await assert.rejects(guardedSave(ask, named('Late'), old), /somebody changed/);
  assert.equal(writes, 1);
  assert.deepEqual(data[SETTINGS_KEY], named('First'));
});

test('a missing grant blocks saving, a failed save releases, and an unlock failure warns after success', async () => {
  const old = { ...named('Base'), home: { settings_lock: 'script.guard' } };
  for (const failure of ['grant', 'save', 'release']) {
    let data: Record<string, unknown> = { [SETTINGS_KEY]: old };
    const log: string[] = [];
    const ask: Ask = async ({ type, service_data, config }) => {
      if (type === 'call_service') {
        const release = (service_data as { release: boolean }).release;
        log.push(release ? 'release' : 'grant');
        if (failure === 'release' && release) throw new Error('Offline');
        return failure === 'grant' ? {} : { response: { granted: true } };
      }
      if (type === 'lovelace/dashboards/list') return [{ url_path: SETTINGS_PAGE }];
      if (type === 'lovelace/config/save') {
        log.push('write');
        if (failure === 'save') throw new Error('Refused');
        data = config as Record<string, unknown>;
      }
      return data;
    };
    const result = saveSettings(ask, named('Next'), { settings: old });
    if (failure === 'release') assert.match(await result ?? '', /^Saved.*lock/);
    else await assert.rejects(result, failure === 'grant' ? /lock/ : /Refused/);
    assert.deepEqual(log, failure === 'grant' ? ['grant'] : ['grant', 'write', 'release']);
  }
});

test('a successful response cannot hide a concurrent replacement after writing', async () => {
  let writes = 0;
  const ask: Ask = async ({ type }) => {
    if (type === 'lovelace/dashboards/list') return [{ url_path: SETTINGS_PAGE }];
    if (type === 'lovelace/config/save') { writes++; return {}; }
    return page(writes ? 'Another editor' : 'Old');
  };
  await assert.rejects(saveSettings(ask, named('Next'), { settings: named('Old') }), /somebody changed/);
  assert.equal(writes, 1);
});

test('saving settings preserves dashboard title, background and existing views', async () => {
  const metadata = { title: 'Workshop', background: 'var(--background)', views: [{ title: 'Tools', cards: [] }] };
  let data: unknown = { ...metadata, ...page('Old') };
  const ask: Ask = async ({ type, config }) => {
    if (type === 'lovelace/dashboards/list') return [{ url_path: SETTINGS_PAGE }];
    if (type === 'lovelace/config/save') data = config;
    return data;
  };
  await saveSettings(ask, named('Next'), { settings: named('Old') });
  assert.deepEqual(data, { ...metadata, ...page('Next') });
});
