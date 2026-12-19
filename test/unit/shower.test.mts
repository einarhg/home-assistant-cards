// The shower steam: starts on a rapid rise or a very humid bathroom, ends on a rapid fall that lasts a
// minute or once the bathroom is back near the rest of the home.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ShowerSteam } from '../../src/cards/floorplan-panel/shower.ts';

const MIN = 60e3;
const REST = 37; // the other rooms' humidity

/** Feeds readings [minute, bathroom humidity] and returns the steam after each one. */
function run(readings: [minute: number, humidity: number][], steam = new ShowerSteam()) {
  return readings.map(([m, v]) => steam.update(v, REST, m * MIN));
}

test('a steady, ordinary bathroom has no steam', () => {
  assert.deepEqual(run([[0, 40], [5, 41], [10, 40], [15, 42]]), [0, 0, 0, 0]);
});

test('a rapid rise starts the steam long before the bathroom is far over the rest of the home', () => {
  const k = run([[0, 40], [2, 42], [4, 46]]); // 6 points in 4 minutes, only 9 over the rest
  assert.deepEqual(k.slice(0, 2), [0, 0]);
  assert.ok(k[2]! > 0, 'steam once it rises fast');
});

test('a slow climb over an hour is not a shower until it is far over the rest of the home', () => {
  const steam = new ShowerSteam();
  const k = run(
    Array.from({ length: 13 }, (_, i) => [i * 5, 40 + i * 1.5]), // 1.5 points every 5 minutes
    steam,
  );
  assert.ok(k.slice(0, 11).every((v) => v === 0), 'no steam while it creeps up');
  assert.ok(k[12]! > 0, 'steam at 58, 21 over the rest: the old absolute check still works');
});

test('the steam thickens with the humidity and ends on a rapid fall that lasts a minute, even while still humid', () => {
  const k = run([[0, 40], [3, 55], [6, 70], [9, 80], [12, 79], [14, 72], [15, 71]]);
  assert.ok(k[1]! > 0 && k[2]! > k[1]! && k[3]! >= k[2]!, 'thicker as it climbs');
  assert.ok(k[4]! > 0, 'a small dip keeps it on');
  assert.ok(k[5]! > 0, 'a 7-point fall has only just begun');
  assert.equal(k[6], 0, 'still down a minute later: it ends, at 34 over the rest');
});

test('a short dip mid-shower (7 points down for 20 seconds, then back) keeps the steam on', () => {
  const sec = (s: number) => s / 60;
  const k = run([[0, 40], [3, 60], [sec(200), 62.9], [sec(210), 59.6], [sec(220), 55.7], [sec(232), 62], [sec(300), 61.9], [sec(400), 62.5]]);
  assert.ok(k.slice(1).every((v) => v > 0), 'never off');
});

test('a fall ends it a minute on even with no new reading, once the card is redrawn', () => {
  const steam = new ShowerSteam();
  run([[0, 40], [3, 60], [4, 62], [5, 55]], steam);
  assert.equal(steam.on, true);
  assert.ok(steam.update(55, REST, 5 * MIN, 5.5 * MIN) > 0, 'half a minute: still on');
  assert.equal(steam.update(55, REST, 5 * MIN, 6 * MIN), 0, 'a minute: off');
});

test('after a rapid fall it stays off while the bathroom dries, and a new rise starts it again', () => {
  const steam = new ShowerSteam();
  run([[0, 40], [3, 60], [6, 78], [9, 70], [10, 69]], steam); // shower, then the door opens
  assert.equal(steam.on, false);
  const k = run([[20, 66], [30, 63], [40, 64]], steam); // still 26–29 over, drying slowly
  assert.deepEqual(k, [0, 0, 0], 'being far over alone does not restart it');
  assert.ok(run([[42, 72]], steam)[0]! > 0, 'a new rapid rise does');
});

test('it ends once the bathroom is back near the rest of the home, without a rapid fall', () => {
  const steam = new ShowerSteam();
  run([[0, 40], [3, 47]], steam); // started by the rise, 10 over
  assert.equal(steam.on, true);
  const k = run([[12, 46], [24, 45]], steam); // levelled off: 9 and 8 over, not rising
  assert.deepEqual(k, [0, 0]);
});

test('a reload in the middle of a shower: far over the rest starts it at once', () => {
  assert.equal(run([[0, 78]])[0], (78 - REST - 20) / 25); // 41 over: as thick as before this change
});

test('readings older than six minutes do not count towards a rise', () => {
  assert.deepEqual(run([[0, 40], [8, 46]]), [0, 0]);
});

test('history arriving late (older readings) still counts, in time order', () => {
  const steam = new ShowerSteam();
  assert.equal(steam.update(47, REST, 5 * MIN), 0); // the card loaded at minute 5: 10 over, no trend
  steam.add(1 * MIN, 40); // then HA's history arrives
  steam.add(3 * MIN, 43);
  assert.ok(steam.update(47, REST, 5 * MIN) > 0, 'redrawn with the same reading: a 7-point rise');
  assert.deepEqual(steam.samples.map((s) => s[0] / MIN), [1, 3, 5]);
});

test('no reading, or nothing to compare with: no steam', () => {
  const steam = new ShowerSteam();
  assert.equal(steam.update(null, REST, 0), 0);
  assert.equal(steam.update(80, null, 0), 0);
});
