import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ForecastFeed, subscribeForecast } from '../../src/devices/weather.ts';

test('a forecast recovers after failure and ignores rejected callbacks', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const listeners: Array<(message: unknown) => void> = [];
  let changes = 0, stops = 0;
  const close = subscribeForecast({ states: {}, connection: { subscribeMessage(send) {
    listeners.push(send);
    if (listeners.length === 1) return Promise.reject(new Error('offline'));
    return () => { stops++; };
  } } }, 'weather.city', 'daily', () => { changes++; });
  await Promise.resolve();
  t.mock.timers.tick(999);
  assert.equal(listeners.length, 1);
  t.mock.timers.tick(1);
  listeners[0]!({ forecast: [] });
  assert.equal(changes, 0);
  listeners[1]!({ forecast: [] });
  assert.equal(changes, 1);
  close();
  close();
  await Promise.resolve();
  assert.equal(stops, 1);
});

test('a forecast is asked for ever less often, until it is there or nobody wants it', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let tries = 0;
  const start = () => subscribeForecast({ states: {}, connection: { subscribeMessage() {
    tries++;
    throw new Error('unavailable');
  } } }, 'weather.city', 'daily', () => {});
  start()();
  t.mock.timers.tick(100000);
  assert.equal(tries, 1);
  const close = start();
  for (const delay of [1000, 4000, 16000, 59000]) t.mock.timers.tick(delay);
  assert.equal(tries, 5);
  for (const delay of [1000, 60000]) t.mock.timers.tick(delay);
  assert.equal(tries, 7);
  close();
  t.mock.timers.tick(600000);
  assert.equal(tries, 7);
});

test('a kind of forecast that the weather entity doesn’t have is asked for once', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let tries = 0;
  subscribeForecast({ states: {}, connection: { subscribeMessage() {
    tries++;
    return Promise.reject({ code: 'forecast_not_supported', message: 'The weather entity does not support forecast type: daily' });
  } } }, 'weather.city', 'daily', () => {});
  await Promise.resolve();
  await Promise.resolve();
  t.mock.timers.tick(600000);
  assert.equal(tries, 1);
});

test('a map that opens while another one waits for a late weather integration gets its forecast with it', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const settled = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
  let works = false;
  const forecast = [{ datetime: '2026-12-17T12:00:00Z', temperature: 2 }];
  const host = { states: { city: { state: 'sunny' } }, user: { id: 'one', is_admin: true }, connection: {
    subscribeMessage(send: (message: unknown) => void) {
      if (!works) return Promise.reject(new Error('not ready'));
      send({ forecast });
      return () => {};
    },
  } };
  const first = new ForecastFeed(['daily'], () => {}), second = new ForecastFeed(['daily'], () => {});
  first.connect(host, 'city');
  for (const delay of [0, 1000, 4000, 16000]) {
    t.mock.timers.tick(delay);
    await settled();
  }
  second.connect(host, 'city');
  works = true;
  t.mock.timers.tick(60000);
  await settled();
  assert.deepEqual([first.data.daily, second.data.daily], [forecast, forecast]);
  first.close();
  second.close();
});

test('two maps share each forecast until its final consumer leaves', async () => {
  const callbacks: Array<(message: unknown) => void> = [];
  const stopped: number[] = [];
  const host = {
    states: { city: { state: 'sunny' } }, user: { id: 'one', is_admin: true },
    connection: { subscribeMessage(send: (message: unknown) => void) {
      const index = callbacks.push(send);
      return () => { stopped.push(index); };
    } },
  };
  const first = new ForecastFeed(['daily', 'hourly'], () => {});
  const second = new ForecastFeed(['daily'], () => {});
  first.connect(host, 'city');
  const forecast = [{ datetime: '2026-12-17T12:00:00Z', temperature: 2 }];
  callbacks[0]!({ forecast });
  second.connect(host, 'city');
  assert.deepEqual(second.data.daily, forecast);
  assert.equal(callbacks.length, 2);
  first.close();
  await Promise.resolve();
  assert.deepEqual(stopped, [2]);
  callbacks[0]!({ forecast: [] });
  assert.deepEqual(second.data.daily, []);
  assert.deepEqual(first.data, {});
  second.close();
  second.close();
  assert.deepEqual(stopped, [2, 1]);
  first.connect(host, 'city');
  assert.equal(callbacks.length, 4);
  assert.deepEqual(first.data, {});
  first.close();
});

test('forecasts never share across connections, privileges, viewers or anonymous cards', () => {
  let count = 0;
  const connection = { subscribeMessage() { count++; return () => {}; } };
  const host = { connection, states: { city: { state: 'sunny' } } };
  const viewers = [
    { ...host, user: { id: 'one', is_admin: true } },
    { ...host, user: { id: 'one', is_admin: false } },
    { ...host, user: { id: 'two', is_admin: false } },
    { ...host, connection: { ...connection }, user: { id: 'two', is_admin: false } },
    host, host,
  ];
  const feeds = viewers.map(viewer => {
    const feed = new ForecastFeed(['daily'], () => {});
    feed.connect(viewer, 'city');
    return feed;
  });
  assert.equal(count, viewers.length);
  for (const feed of feeds) feed.close();
});
