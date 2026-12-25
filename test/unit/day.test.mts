// A day of a sensor or a thermostat: Home Assistant sends what changed and when, not a reading every so often.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayOfHumidity } from '../../src/cards/room-panel/humidity.ts';
import { joined } from '../../src/core/history.ts';
import { spellsOf, timeOf, withTarget } from '../../src/devices/climate/spells.ts';
import type { Spell } from '../../src/devices/climate/spells.ts';
import { ClimateHistory, hourly } from '../../src/features/climate/history.ts';
import type { Room } from '../../src/home/home.ts';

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

const time = { start, end: start + 24 * HOUR };
/** What a thermostat said by the hour: its mode, and its attributes. */
const said = (...changes: [hour: number, state: string, attributes?: Record<string, unknown>][]) =>
  changes.map(([hour, state, attributes = {}]) => ({ at: start + hour * HOUR, state, attributes }));
/** Spells in hours of the day. */
const hours = (spells: readonly Spell[]) => spells.map(({ from, to, target, doing }) => [(from - start) / HOUR, (to - start) / HOUR, target, doing]);

test('a thermostat’s day has the target that there was at each time, and when it heated', () => {
  const day = spellsOf(said(
    [-1, 'heat', { temperature: 19, hvac_action: 'idle', current_temperature: 20 }], [3, 'heat', { temperature: 19, hvac_action: 'idle', current_temperature: 19.5 }],
    [7, 'heat', { temperature: 21, hvac_action: 'preheating' }], [8, 'heat', { temperature: 21, hvac_action: 'heating' }],
    [10, 'off', { temperature: 21, hvac_action: 'off' }], [12, 'unavailable'], [13, 'heat_cool', { target_temp_low: 20, target_temp_high: 24, hvac_action: 'cooling' }],
  ), time);
  assert.deepEqual(hours(day), [
    [0, 7, 19, null], [7, 10, 21, 'heating'], [10, 13, null, null], [13, 24, [20, 24], 'cooling'],
  ]);
  assert.deepEqual([timeOf(day, 'heating'), timeOf(day, 'cooling')], [3 * HOUR, 11 * HOUR]);
  assert.deepEqual(spellsOf([], time), []);
});

test('the targets that taps passed on the way to another are left out', () => {
  const day = spellsOf(said([0, 'heat', { temperature: 21 }], [6, 'heat', { temperature: 20.5 }], [6.004, 'heat', { temperature: 20 }], [6.01, 'heat', { temperature: 19.5 }],
    [6.02, 'heat', { temperature: 20 }], [9, 'heat', { temperature: 22 }], [9.5, 'heat', { temperature: 20 }]), time);
  assert.deepEqual(hours(day), [[0, 6, 21, null], [6, 9, 20, null], [9, 9.5, 22, null], [9.5, 24, 20, null]]);
});

test('a target that is newer than the history shows at the end of it', () => {
  const day = spellsOf(said([0, 'heat', { temperature: 21, hvac_action: 'heating' }]), { ...time, end: start + 23 * HOUR });
  assert.deepEqual(hours(withTarget(day, 21, time)), [[0, 24, 21, 'heating']]);
  assert.deepEqual(hours(withTarget(day, 19, time)), [[0, 23, 21, 'heating'], [23.6, 24, 19, 'heating']]);
  assert.deepEqual(hours(withTarget([], 19, time)), [[23.6, 24, 19, null]], 'Home Assistant doesn’t keep every thermostat’s history');
  assert.deepEqual(hours(day), [[0, 23, 21, 'heating']], 'the day itself stays as it is');
});

test('a day goes on with what is new, and drops what is too old', () => {
  const at = (hour: number) => start + hour * HOUR;
  const readings = (...of: number[]) => of.map((hour) => ({ at: at(hour), state: String(hour) }));
  const before = { start, end: at(24), r: { a: readings(0, 1, 5, 23.99), gone: readings(2) } };
  // The answer begins with what was true at its start.
  const newer = { start: at(23.98), end: at(26), r: { a: readings(23.98, 23.99, 25), fresh: readings(25) } };
  const { r, ...period } = joined(before, newer, 24 * HOUR);
  assert.deepEqual(period, { start: at(2), end: at(26) });
  assert.deepEqual(r, { a: readings(1, 5, 23.98, 23.99, 25), gone: readings(2), fresh: readings(25) });
});

test('the day of the rooms is loaded once, and then only what is new', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: start });
  const asked: { ids: string[]; hours: number; attributes: boolean }[] = [];
  const hass = { callWS: async ({ start_time, end_time, entity_ids, no_attributes }: Record<string, unknown>) => {
    asked.push({ ids: entity_ids as string[], hours: (Date.parse(String(end_time)) - Date.parse(String(start_time))) / HOUR, attributes: !no_attributes });
    return { 'climate.den': [{ s: 'heat', a: { temperature: 20 }, lu: Date.parse(String(start_time)) / 1000 }] };
  } };
  const settled = () => new Promise((resolve) => setImmediate(resolve));
  const rooms = [{ temperature: 'sensor.den', climate: 'climate.den' }, { climate: 'climate.without_sensor' }] as Room[];
  const day = new ClimateHistory(() => {});
  day.connect(hass, rooms);
  await settled();
  assert.deepEqual(asked.splice(0), [{ ids: ['sensor.den'], hours: 24, attributes: false }, { ids: ['climate.den'], hours: 24, attributes: true }]);
  assert.deepEqual(hours(day.spells['climate.den']!), [[-24, 0, 20, null]]);
  t.mock.timers.tick(300000);
  await settled();
  assert.deepEqual(asked.splice(0).map((one) => one.hours * 60), [6, 6]);
  assert.deepEqual(hours(day.spells['climate.den']!).map(([from, to]) => (to as number) - (from as number)), [24]);
  day.connect(hass, [{ temperature: 'sensor.other' }] as Room[]);
  await settled();
  assert.deepEqual(asked.splice(0), [{ ids: ['sensor.other'], hours: 24, attributes: false }], 'other rooms begin from nothing');
  day.forget();
  assert.deepEqual([day.history, day.spells], [undefined, {}]);
});
