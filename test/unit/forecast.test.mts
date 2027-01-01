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

test('forecast retries are bounded and stop on disposal', t => {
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
  for (const delay of [1000, 4000, 16000, 60000]) t.mock.timers.tick(delay);
  assert.equal(tries, 5);
  close();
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
