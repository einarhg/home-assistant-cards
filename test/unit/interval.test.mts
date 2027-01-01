import assert from 'node:assert/strict';
import test from 'node:test';
import { Interval } from '../../src/core/interval.ts';

test('repeated draws keep the original interval and reconnect starts a fresh one', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let ticks = 0;
  const updates = new Interval(1000, () => ticks++);
  updates.start();
  t.mock.timers.tick(600);
  updates.start();
  t.mock.timers.tick(400);
  assert.equal(ticks, 1);
  updates.stop();
  updates.stop();
  t.mock.timers.tick(3000);
  assert.equal(ticks, 1);
  updates.start();
  t.mock.timers.tick(1000);
  assert.equal(ticks, 2);
  updates.stop();
});
