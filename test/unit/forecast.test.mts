import assert from 'node:assert/strict';
import { test } from 'node:test';
import { subscribeForecast } from '../../src/devices/weather.ts';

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
