// A film that starts in the TV's own app: the TV wakes up, opens the app, and the app isn't always ready at once.

import assert from 'node:assert/strict';
import test from 'node:test';
import type { TestContext } from 'node:test';
import { LiveStates } from '../../src/core/live-states.ts';
import { isSame } from '../../src/features/films/same-film.ts';
import { HomeStore, homeStore } from '../../src/home/store.ts';
import type { FilmSetup, LibraryHass } from '../../src/devices/player/types.ts';
import { canStart, starter } from '../../src/features/films/starter.ts';
import { APP, CAST, PLEX, SCAN, TV, tvApp } from '../states.mts';

const setup: FilmSetup = { player: PLEX, module: 'plex', tv: TV, others: [CAST] };
const film = (n: number) => ({ title: `Film ${n}`, media_content_id: `plex://demo/${n}`, media_content_type: 'movie' });
type States = Record<string, { state: string; attributes?: Record<string, unknown> }>;

/** Home Assistant with these states. `refuses`: how often it refuses to play. */
function made(t: TestContext, states: States, refuses = 0) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  const calls: string[] = [], quiet: unknown[] = [], hear = new Set<(message: unknown) => void>();
  let left = refuses;
  const hass = {
    states, entities: APP.entities,
    connection: { subscribeMessage: (tell: (message: unknown) => void) => { hear.add(tell); return Promise.resolve(() => { hear.delete(tell); }); } },
    callService: async (_domain: string, service: string, data: Record<string, unknown>, _target: unknown, notify: unknown) => {
      calls.push([service, data.source ?? data.media_content_id ?? data.entity_id].join(' '));
      quiet.push(notify);
      // As Home Assistant passes on what the app says while it starts up. That is no refusal of the account, whose code is `unauthorized`.
      if (service === 'play_media' && left-- > 0) throw { code: 'unknown_error', message: '(401) unauthorized' };
    },
  };
  const settled = async () => { for (let i = 0; i < 8; i++) await new Promise((done) => { setImmediate(done); }); };
  return {
    hass: hass as never as LibraryHass & { connection: object }, calls, quiet, hear, settled,
    now: (next: States) => { for (const tell of hear) tell({ a: Object.fromEntries(Object.entries(next).map(([id, { state, attributes }]) => [id, { s: state, a: attributes }])) }); },
    wait: async (seconds: number) => { for (let i = 0; i < seconds * 2; i++) { t.mock.timers.tick(500); await settled(); } },
  };
}

test('replacing the playback configuration while a command waits prevents the next command', async t => {
  const store = new HomeStore();
  const { hass, hear, settled } = made(t, { ...tvApp(), 'script.film': { state: 'off' } });
  const sent: string[] = [], reply = Promise.withResolvers<void>();
  const operation = starter.start({ ...hass, callService: async (_domain: string, service: string) => {
    sent.push(service);
    await reply.promise;
  } } as never, { ...setup, script: 'script.film' }, film(1), undefined, store.operationSignal);
  await settled();
  assert.equal(hear.size, 1);
  await store.show({ version: 2, rooms: {}, devices: [{ id: 'screen', kind: 'tv', entity: 'media_player.screen' }] });
  assert.equal(hear.size, 0);
  reply.resolve();
  assert.equal(await operation, undefined);
  assert.deepEqual(sent, ['turn_off']);
  assert.equal(starter.starting(hass), undefined);
});

test('a newer script request supersedes every delayed start and releases all listeners', async (t) => {
  const { hass, settled, hear } = made(t, { ...tvApp(), 'script.film': { state: 'off' } });
  const sent: string[] = [], stop = Promise.withResolvers<void>();
  const play = (n: number) => starter.start({ ...hass,
    callService: async (_domain: string, service: string, data: Record<string, unknown>) => {
      const variables = data.variables as { media_content_id: string } | undefined;
      sent.push(variables?.media_content_id ?? service);
      if (sent.length < 3) await stop.promise;
    },
  } as never, { ...setup, script: 'script.film' }, film(n));
  const a = play(1), b = play(2), c = play(3);
  await settled();
  stop.resolve();
  t.mock.timers.tick(500);
  const results = await Promise.all([a, b, c]);
  await settled();
  assert.deepEqual(results.slice(0, 2), [undefined, undefined]);
  assert.deepEqual(sent, ['turn_off', 'turn_off', 'turn_off', film(3).media_content_id]);
  assert.equal(hear.size, 0);
  starter.done();
});

test('a TV that is off is turned on, opens the app, and gets the film once its player is there', async (t) => {
  const { hass, calls, hear, settled, now, wait } = made(t, tvApp());
  assert.equal(canStart(hass, setup, film(1)), true);
  const started = starter.start(hass, setup, film(1));
  await settled();
  assert.deepEqual([calls, starter.starting(hass)], [[`turn_on ${TV}`], 'plex://demo/1']);
  await wait(4);
  assert.equal(calls.filter((call) => call === `turn_on ${TV}`).length, 2, 'the signal may get lost');
  now(tvApp('HDMI 1'));
  await wait(1);
  now(tvApp('Plex'));
  await wait(7);
  now(tvApp('Plex', 'idle'));
  await wait(1);
  assert.equal(await started, true);
  assert.deepEqual([...new Set(calls)], [`turn_on ${TV}`, 'select_source Plex', `press ${SCAN}`, 'play_media plex://demo/1']);
  assert.equal(calls.filter((call) => call.startsWith('press')).length, 3, 'it looks for the player again and again');
  assert.equal(hear.size, 0, 'nobody listens any more');
  await wait(21);
  assert.equal(starter.starting(hass), undefined, 'it can be tapped again when the TV never shows it');
});

test('an app that has just woken up may refuse the film, and gets it again without a word', async (t) => {
  const { hass, calls, quiet, settled, wait } = made(t, tvApp('Plex', 'idle'), 3), started = starter.start(hass, setup, film(2));
  await settled();
  await wait(10);
  assert.equal(await started, true);
  assert.deepEqual([calls.length, new Set(quiet)], [4, new Set([false])]);
  starter.done();
});

test('it gives up after a minute and a half, and at once when the TV goes off or shows something else meanwhile', async (t) => {
  const never = made(t, tvApp()), first = starter.start(never.hass, setup, film(3));
  await never.wait(92);
  assert.deepEqual([await first, starter.starting(never.hass)], [false, undefined]);
  t.mock.timers.reset();
  const off = made(t, tvApp()), second = starter.start(off.hass, setup, film(3));
  await off.settled();
  off.now(tvApp('HDMI 1'));
  await off.wait(1);
  off.now(tvApp());
  await off.wait(1);
  assert.deepEqual([await second, off.calls], [false, [`turn_on ${TV}`, 'select_source Plex']]);
});

test('another poster takes the place of the first one', async (t) => {
  const { hass, calls, settled, now, wait } = made(t, tvApp('HDMI 1')), first = starter.start(hass, setup, film(4));
  await settled();
  const second = starter.start(hass, setup, film(5));
  await settled();
  now(tvApp('Plex', 'idle'));
  await wait(2);
  assert.deepEqual([await first, await second], [undefined, true]);
  assert.deepEqual(calls.filter((call) => call.startsWith('play')), ['play_media plex://demo/5']);
  starter.done();
});

test('the same film in a home that was opened anew is a start of its own, and the menu hears of it', async (t) => {
  const one = made(t, tvApp('Plex', 'idle')), started = starter.start(one.hass, setup, film(7));
  await one.settled();
  assert.equal(await started, true);
  t.mock.timers.reset();
  const two = made(t, tvApp('Plex', 'idle'));
  let heard = 0;
  const end = starter.listen(() => { heard++; });
  assert.equal(starter.starting(two.hass), undefined);
  void starter.start(two.hass, setup, film(7));
  assert.deepEqual([heard, starter.starting(two.hass), starter.starting(one.hass)], [1, 'plex://demo/7', undefined]);
  await two.settled();
  end();
  starter.done();
});

test('without an app that can be opened it starts through Cast, and a refusal there is final', async (t) => {
  const states = { ...tvApp('HDMI 1'), [TV]: { state: 'on', attributes: { source: 'HDMI 1', source_list: ['HDMI 1'], supported_features: 24505 } } };
  const { hass, calls, settled, wait } = made(t, states, 1), started = starter.start(hass, setup, film(6));
  await settled();
  await wait(21);
  assert.deepEqual([await started, calls], [false, ['play_media plex://demo/6']]);
  for (const tv of [{ state: 'unavailable' }, { state: 'off', attributes: { supported_features: 0 } }]) assert.deepEqual(canStart({ ...hass, states: { ...states, [TV]: tv } } as never, setup, film(6)), true);
});

test('states without a card: whole ones, what is new in them, and what is gone', () => {
  let tell: (message: unknown) => void = () => {};
  const live = new LiveStates({ states: { 'a.b': { state: 'on' } }, connection: { subscribeMessage: (listener) => { tell = listener; return undefined; } } }, ['a.b']);
  assert.equal(live.states['a.b']!.state, 'on');
  tell({ a: { 'a.b': { s: 'idle', a: { source: 'Plex', volume: 1 } } } });
  tell({ c: { 'a.b': { '+': { a: { volume: 2 } }, '-': { a: ['source'] } } } });
  assert.deepEqual(live.states['a.b'], { state: 'idle', attributes: { volume: 2 } });
  tell({ c: { 'a.b': { '+': { s: 'playing' } } } });
  assert.deepEqual(live.states['a.b'], { state: 'playing', attributes: { volume: 2 } });
  tell({ r: ['a.b'] });
  assert.equal(live.states['a.b'], undefined);
});

test('closing live states handles a rejected late unsubscribe exactly once', async () => {
  const ready = Promise.withResolvers<() => Promise<void>>();
  let closes = 0;
  const live = new LiveStates({ connection: { subscribeMessage: () => ready.promise } }, ['a.b']);
  live.close();
  ready.resolve(async () => {
    closes++;
    throw new Error('Subscription not found');
  });
  await new Promise(resolve => setImmediate(resolve));
  live.close();
  assert.equal(closes, 1);
});

test('a retired request cannot start playback or subscribe to player states', async t => {
  const { hass, calls, hear } = made(t, tvApp('Plex', 'idle'));
  const controller = new AbortController();
  controller.abort();
  assert.equal(await starter.start(hass, setup, film(4), undefined, controller.signal), undefined);
  assert.equal(hear.size, 0);
  assert.deepEqual(calls, []);
});

test('a viewer leaving as the menu announces playback prevents the first command', async t => {
  const { hass, calls, hear, settled } = made(t, tvApp('Plex', 'idle'));
  const controller = new AbortController();
  const stop = starter.listen(() => {
    if (starter.starting(hass)) controller.abort();
  });
  try {
    assert.equal(await starter.start(hass, setup, film(4), undefined, controller.signal), undefined);
    await settled();
    assert.equal(hear.size, 0);
    assert.deepEqual(calls, []);
  } finally { stop(); starter.done(); }
});

test('only the player state from before a start is stale', async t => {
  const { hass } = made(t, tvApp('Plex', 'idle'));
  try {
    assert.equal(await starter.start(hass, setup, film(2)), true);
    assert.equal(starter.isOld(hass, PLEX), true);
    assert.equal(starter.isOld({ ...hass, states: { [PLEX]: { state: 'playing' } } }, PLEX), false);
    assert.equal(starter.isOld({ ...hass, connection: {} }, PLEX), false);
  } finally { starter.done(); }
});

/** `answers`: what comes of each start, one after the other. */
function playing(t: TestContext, ...answers: unknown[]) {
  const one = made(t, tvApp('Plex', 'idle'));
  const callService = async (_domain: string, service: string) => {
    one.calls.push(service);
    const answer = answers.shift();
    if (answer instanceof Promise) await answer;
    else if (answer) throw answer;
  };
  return { ...one, hass: { ...one.hass, callService } as never as typeof one.hass };
}
const runsWith = (title: string) => ({ [PLEX]: { state: 'playing', attributes: { media_title: title } } });

test('a start whose answer got lost is never sent again, and counts once the player shows it', async (t) => {
  for (const lost of [{ code: 'unknown_error', message: 'The player closed the connection' }, { code: 'home_assistant_error' }, 3, { code: 3, message: 'Connection lost' }, { error: { code: 3 } }, { code: 'timeout' }, new Error('lost')]) {
    for (const comes of [true, false]) {
      const { hass, calls, now, settled, wait } = playing(t, lost), started = starter.start(hass, setup, film(1));
      await settled();
      await wait(5);
      if (comes) now(runsWith('Film 1'));
      await wait(comes ? 1 : 16);
      assert.deepEqual([await started, calls], [comes, ['play_media']]);
      starter.done();
      t.mock.timers.reset();
    }
  }
});

test('a command that Home Assistant did nothing with fails at once, and isn’t sent again', async (t) => {
  for (const code of ['unauthorized', 'service_validation_error', 'not_found']) {
    const { hass, calls, settled } = playing(t, { code, message: 'No' }), started = starter.start(hass, setup, film(1));
    await settled();
    assert.deepEqual([await started, calls, starter.starting(hass)], [false, ['play_media'], undefined], code);
    t.mock.timers.reset();
  }
});

test('a player that shows the film before Home Assistant accepts it only ends the waiting. Anything else ends the start', async (t) => {
  for (const [title, says] of [['Film 1', true], ['Another one', undefined]] as const) {
    const reply = Promise.withResolvers<void>();
    const { hass, calls, settled } = playing(t, reply.promise), started = starter.start(hass, setup, film(1));
    await settled();
    starter.shows({ ...hass, states: { ...hass.states, ...runsWith(title) } } as never, PLEX);
    assert.equal(starter.starting(hass), undefined, 'the poster doesn’t wait any more');
    reply.resolve();
    assert.deepEqual([await started, calls], [says, ['play_media']]);
    t.mock.timers.reset();
  }
  const reply = Promise.withResolvers<void>(), owner = new AbortController();
  const { hass, settled } = playing(t, reply.promise), started = starter.start(hass, setup, film(1), undefined, owner.signal);
  await settled();
  starter.shows({ ...hass, states: runsWith('Film 1') } as never, PLEX);
  owner.abort();
  reply.resolve();
  assert.equal(await started, undefined, 'another viewer by now');
});

test('a film that takes the place of the started one before the answer ends the start, whether or not a card sees it', async (t) => {
  for (const seen of [true, false]) {
    const reply = Promise.withResolvers<void>();
    const { hass, now, settled } = playing(t, reply.promise), started = starter.start(hass, setup, film(1));
    await settled();
    for (const title of ['Film 1', 'Film 2']) {
      now(runsWith(title));
      if (seen) starter.shows({ ...hass, states: { ...hass.states, ...runsWith(title) } } as never, PLEX);
    }
    reply.resolve();
    assert.equal(await started, undefined, `seen ${seen}`);
    t.mock.timers.reset();
  }
});

test('the same series isn’t the same episode, and an ID says more than a name', () => {
  const is = (item: object, attributes: object, module?: string) =>
    isSame({ states: { [PLEX]: { state: 'playing', attributes } } } as never, { player: PLEX, ...(module && { module }) }, PLEX, item as never);
  const third = { title: 'Harbour - S01E03 - Low water', series: 'Harbour', season: 1, episode: 3, media_content_id: 'plex://demo/11?resume=1', media_content_type: 'episode' };
  const shows = (media_episode: unknown, more: object = {}) => ({ media_series_title: 'Harbour', media_season: '01', media_episode, ...more });
  assert.deepEqual([is(third, shows(3)), is(third, shows('4')), is(third, shows(4, { media_title: 'Low water' }))], [true, false, false]);
  assert.equal(is(third, { media_series_title: 'Harbour', media_title: 'High water' }), false, 'without numbers its name tells');
  assert.equal(is(third, { media_series_title: 'Harbour', media_title: 'Low water' }), true);
  assert.equal(is(third, {}), true, 'a player that says nothing may have it');
  const whole = { title: 'Harbour (2024)', media_content_id: 'plex://demo/33', media_content_type: 'show' };
  assert.equal(is(whole, shows(4, { media_title: 'High water', media_content_id: '90' }), 'plex'), true, 'any episode of the series that was started');
  assert.equal(is(film(1), { media_title: 'Film 1', media_content_id: 2 }, 'plex'), false);
  assert.equal(is(film(1), { media_title: 'Ein Film', media_content_id: 1 }, 'plex'), true);
});

test('a card with a connection that is gone starts no film, and doesn’t end the start of another card', async (t) => {
  const reply = Promise.withResolvers<void>(), old = playing(t);
  t.mock.timers.reset();
  const { hass, calls, settled } = playing(t, reply.promise);
  homeStore.connect({ ...old.hass, callWS: async () => ({}) } as never);
  homeStore.connect({ ...hass, callWS: async () => ({}) } as never);
  const started = starter.start(hass, setup, film(1));
  await settled();
  assert.equal(await starter.start({ ...old.hass, callWS: async () => ({}) } as never, setup, film(2)), undefined);
  reply.resolve();
  assert.deepEqual([await started, calls, old.calls], [true, ['play_media'], []]);
  starter.done();
});
