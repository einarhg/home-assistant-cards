// A day of a sensor or a thermostat: Home Assistant sends what changed and when, not a reading every so often.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayOfHumidity } from '../../src/cards/room-panel/humidity.ts';
import { hourlyAverages, joined, statesAt } from '../../src/core/history.ts';
import { midnights } from '../../src/core/time.ts';
import { spellsOf, timeOf, withTarget } from '../../src/devices/climate/spells.ts';
import type { Spell } from '../../src/devices/climate/spells.ts';
import { averages, ClimateHistory } from '../../src/features/climate/history.ts';
import type { Room } from '../../src/home/home.ts';

const HOUR = 3600e3;
const start = Date.UTC(2026, 11, 20);
/** Readings by the hour they came. */
const day = (...readings: [hour: number, state: string][]) => ({ start, end: start + 24 * HOUR, r: { h: readings.map(([hour, state]) => ({ at: start + hour * HOUR, state })) } });

test('a reading counts for as long as it lasted, not for how often the sensor spoke', () => {
  // A minute of steam, told in four readings
  const steam = day([0, '40'], [10, '90'], [10.005, '91'], [10.01, '92'], [10.015, '40']);
  const [hours, halves] = [averages(steam, 'h', 24), dayOfHumidity(steam, 'h')];
  assert.deepEqual([hours.length, halves.length], [24, 48]);
  assert.deepEqual([hours[9], halves[19], halves[21]], [40, 40, 40]);
  assert.deepEqual([hours[10]!.toFixed(1), halves[20]!.toFixed(1)], ['40.8', '41.5']);
});

test('a time without a reading is a gap, and the humidity line goes on through it', () => {
  const gap = day([2, '50'], [4, 'unavailable'], [6, '60']);
  assert.deepEqual(averages(gap, 'h', 24).slice(0, 8), [null, null, 50, 50, null, null, 60, 60]);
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

test('the averages of the hours are readings that last an hour each, with a gap where there is none', async () => {
  const at = (hour: number) => start + hour * HOUR;
  const row = (hour: number, mean: unknown) => ({ start: at(hour), end: at(hour + 1), mean });
  const hass = { callWS: async (message: Record<string, unknown>) => {
    assert.deepEqual([message.type, message.period, message.types], ['recorder/statistics_during_period', 'hour', ['mean']]);
    return { a: [row(0, 20), row(1, 21), row(3, 23), row(4, null)] };
  } };
  const history = await hourlyAverages(hass, ['a', 'silent'], at(0), at(6));
  assert.deepEqual(averages(history, 'a', 6), [20, 21, null, 23, null, null]);
  assert.deepEqual(history.r.silent, []);
});

test('what a thermostat was at some times is asked from the last one back, until Home Assistant has forgotten', async () => {
  const asked: number[] = [];
  const hass = { callWS: async ({ start_time }: Record<string, unknown>) => {
    const at = Date.parse(String(start_time));
    asked.push((at - start) / HOUR);
    return at < start + 20 * HOUR ? {} : { a: [{ s: 'heat', a: { temperature: 20 }, lu: at / 1000 }] };
  } };
  const times = Array.from({ length: 48 }, (_, hour) => start + hour * HOUR);
  const { a, b } = await statesAt(hass, ['a', 'b'], times, () => true);
  assert.deepEqual([a!.length, a![0], a!.at(-1)!.at, b], [28, { at: start + 20 * HOUR, state: 'heat', attributes: { temperature: 20 } }, start + 47 * HOUR, []]);
  assert.deepEqual([asked[0], asked.length], [47, 48]);
  const few: number[] = [];
  await statesAt({ callWS: async () => { few.push(1); return {}; } }, ['a'], times, () => true);
  assert.equal(few.length, 12, 'nothing in a dozen: there is nothing before them either');
  await statesAt({ callWS: async () => assert.fail('nobody waits for it') }, ['a'], times, () => false);
});

test('midnight is where the home is, also when the clocks change', () => {
  const said = (from: string, until: string, timeZone: string) => midnights(Date.parse(from), Date.parse(until), { timeZone }).map((at) => new Date(at).toISOString().slice(5, 16));
  assert.deepEqual(said('2026-12-20T13:20:30Z', '2026-12-23T00:00:00Z', 'Atlantic/Reykjavik'), ['12-21T00:00', '12-22T00:00']);
  assert.deepEqual(said('2026-03-28T12:00:00Z', '2026-03-31T12:00:00Z', 'Europe/Berlin'), ['03-28T23:00', '03-29T22:00', '03-30T22:00']);
  assert.deepEqual(said('2026-10-24T12:00:00Z', '2026-10-27T12:00:00Z', 'Europe/Berlin'), ['10-24T22:00', '10-25T23:00', '10-26T23:00']);
  // A short day ends an hour early, and a long one an hour late. The end itself doesn't count.
  for (const [start, midnight] of [['2026-03-28T12:00:00Z', '2026-03-29T22:00:00Z'], ['2026-10-24T12:00:00Z', '2026-10-25T23:00:00Z']] as const) {
    const until = (minutes: number) => said(start, new Date(Date.parse(midnight) + minutes * 60000).toISOString(), 'Europe/Berlin').length;
    assert.deepEqual([-1, 0, 1, 30].map(until), [1, 1, 2, 2]);
  }
  assert.deepEqual(said('2026-12-20T00:00:00Z', '2026-12-21T00:00:00Z', 'Asia/Kolkata'), ['12-20T18:30']);
});

test('two panels share the same month until the last consumer closes, isolated by viewer', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: start });
  const rooms = [{ temperature: 'sensor.den', climate: 'climate.den' }] as Room[];
  let calls = 0;
  const hass = { connection: {}, user: { id: 'one' }, callWS: async (msg: Record<string, unknown>) => {
    const at = Date.parse(String(msg.start_time));
    if (msg.statistic_ids || Date.parse(String(msg.end_time)) - at === 1) calls++;
    return { 'climate.den': [{ s: 'heat', lu: at / 1000, a: { temperature: 20 } }] };
  } };
  const first = new ClimateHistory(() => {}), second = new ClimateHistory(() => {});
  first.connect(hass, rooms);
  second.connect({ ...hass }, rooms);
  first.show('month');
  t.mock.timers.setTime(start + 40); // the next panel draws a moment later
  second.show('month');
  assert.equal(calls, 13);
  first.close();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 175);
  assert.ok(second.spells['climate.den']?.length);
  second.connect({ ...hass, user: { id: 'two' } }, rooms);
  assert.equal(second.history, undefined);
  assert.equal(calls, 188);
  second.close();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 188);
});

test('a month that Home Assistant doesn’t answer holds up no panel that asks a minute later', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: start });
  const rooms = [{ temperature: 'sensor.den', climate: 'climate.den' }] as Room[];
  let calls = 0;
  const hass = { connection: {}, user: { id: 'one' }, callWS: (msg: Record<string, unknown>) => {
    if (msg.statistic_ids) calls++;
    return new Promise<never>(() => {});
  } };
  const panels = [0, 59_000, 61_000].map((later) => {
    t.mock.timers.setTime(start + later);
    const panel = new ClimateHistory(() => {});
    panel.connect(hass, rooms);
    panel.show('month');
    return panel;
  });
  assert.equal(calls, 2);
  for (const panel of panels) panel.forget();
});

test('a week has the averages before the last day, and the last day as it was', async (t) => {
  const now = start + 7 * 24 * HOUR;
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now });
  const asked: string[] = [];
  const hass = { callWS: async ({ type, start_time, end_time }: Record<string, unknown>) => {
    const [from, to] = [Date.parse(String(start_time)), Date.parse(String(end_time))];
    asked.push(`${String(type).split('/')[0]} ${Math.round((to - from) / HOUR)}`);
    if (type === 'recorder/statistics_during_period') return { 'sensor.den': Array.from({ length: 168 }, (_, hour) => ({ start: from + hour * HOUR, end: from + (hour + 1) * HOUR, mean: 18 })) };
    return { 'sensor.den': [{ s: '21', lu: from / 1000 }], 'climate.den': [{ s: 'heat', a: { temperature: from < now - 72 * HOUR ? 19 : 22 }, lu: from / 1000 }] };
  } };
  const settled = async () => { for (let i = 0; i < 60; i++) await new Promise((resolve) => setImmediate(resolve)); };
  let changes = 0;
  const past = new ClimateHistory(() => changes++);
  past.connect(hass, [{ temperature: 'sensor.den', climate: 'climate.den' }] as Room[]);
  await settled();
  assert.deepEqual(asked.splice(0), ['history 24', 'history 24'], 'nobody asked for more yet');
  changes = 0;
  past.show('week');
  assert.deepEqual([changes, past.history!.end - past.history!.start, averages(past.history!, 'sensor.den', 7)], [1, 168 * HOUR, [null, null, null, null, null, null, 21]], 'the last day shows at once');
  await settled();
  assert.deepEqual([asked[0], asked.length], ['recorder 168', 1 + 144]);
  assert.deepEqual(averages(past.history!, 'sensor.den', 7), [18, 18, 18, 18, 18, 18, 21]);
  assert.deepEqual(past.spells['climate.den']!.map(({ from, to, target }) => [(from - now) / HOUR, (to - now) / HOUR, target]), [[-168, -72, 19], [-72, 0, 22]]);
  asked.length = 0;
  past.show('day');
  past.show('week');
  await settled();
  assert.equal(asked.length, 0, 'switching back reuses a completed week');
  assert.deepEqual(averages(past.history!, 'sensor.den', 7), [18, 18, 18, 18, 18, 18, 21]);
  t.mock.timers.tick(300000);
  await settled();
  assert.deepEqual(asked, ['history 0', 'history 0'], 'before the last day nothing is new yet');
  t.mock.timers.tick(3600000);
  await settled();
  assert.ok(asked.includes('recorder 168'), 'an hour later there is');
  past.show('day');
  assert.equal(past.history!.end - past.history!.start, 24 * HOUR);
  asked.length = 0;
  past.show('month');
  past.show('day');
  await settled();
  assert.ok(asked.length <= 13, 'leaving a month cancels any further batches');
  past.show('week');
  past.connect(hass, [{ temperature: 'sensor.new' }] as Room[]);
  assert.equal(past.history, undefined);
  await settled();
  assert.ok(asked.includes('recorder 168'), 'another room needs its own history');
  past.close();
});
