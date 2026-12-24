// A day of a sensor: Home Assistant sends what changed and when, not a reading every so often.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayOfHumidity } from '../../src/cards/room-panel/humidity.ts';
import { hourly } from '../../src/features/climate/day.ts';

const HOUR = 3600e3;
const start = Date.UTC(2026, 11, 20);
/** Readings by the hour they came. */
const day = (...readings: [hour: number, state: string][]) => ({ start, end: start + 24 * HOUR, r: { h: readings.map(([hour, state]) => ({ at: start + hour * HOUR, state })) } });

test('a reading counts for as long as it lasted, not for how often the sensor spoke', () => {
  // A minute of steam, told in four readings
  const steam = day([0, '40'], [10, '90'], [10.005, '91'], [10.01, '92'], [10.015, '40']);
  const [hours, halves] = [hourly(steam, 'h'), dayOfHumidity(steam, 'h')];
  assert.deepEqual([hours.length, halves.length], [24, 48]);
  assert.deepEqual([hours[9], halves[19], halves[21]], [40, 40, 40]);
  assert.deepEqual([hours[10]!.toFixed(1), halves[20]!.toFixed(1)], ['40.8', '41.5']);
});

test('a time without a reading is a gap, and the humidity line goes on through it', () => {
  const gap = day([2, '50'], [4, 'unavailable'], [6, '60']);
  assert.deepEqual(hourly(gap, 'h').slice(0, 8), [null, null, 50, 50, null, null, 60, 60]);
  assert.deepEqual([...new Set(dayOfHumidity(gap, 'h').slice(0, 12))], [50]);
  assert.equal(dayOfHumidity(gap, 'h')[12], 60);
  assert.deepEqual(dayOfHumidity(day(), 'h'), []);
});
