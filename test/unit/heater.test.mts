// What a heater with a thermostat of its own is doing, from nothing but its power. All numbers are made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fiveMinutes } from '../../src/core/history.ts';
import { HeaterFeed } from '../../src/devices/heater/feed.ts';
import { readHeater } from '../../src/devices/heater/heater.ts';
import { learnPhase, phaseOf, spellsBetween, spellsOf, STEP } from '../../src/devices/heater/phase.ts';
import type { Draw } from '../../src/devices/heater/phase.ts';
import { devicesOf, readHome } from '../../src/home/home.ts';
import type { Settings } from '../../config/load.mts';

const HOUR = 3600e3, start = Date.UTC(2026, 11, 1);
const tub = { heating_watts: 1500, no_load_watts: 3, use_temperature: 38, standby_temperature: 18, watts_per_degree: 40 };
const LOOKS = { heat: [2000, 2050], rest: [35, 45], both: [35, 2050], off: [0, 0] } as const;
/** Minutes of each look one after the other, with their average in watts. */
const draws = (...parts: [minutes: number, look: keyof typeof LOOKS, mean: number][]) => {
  const rows: Draw[] = [];
  for (const [minutes, look, mean] of parts) for (let i = 0; i < minutes / 5; i++) {
    rows.push({ at: start + rows.length * STEP, mean, min: LOOKS[look][0], max: LOOKS[look][1], outside: 3 });
  }
  return rows;
};
const says = (rows: readonly Draw[], h: Parameters<typeof phaseOf>[0] = tub) => {
  const phase = phaseOf(h, rows);
  return phase && [phase.is, phase.level, phase.since === undefined ? undefined : (phase.since - start) / 60000];
};
const warm = [180, 'both', 1400] as [number, keyof typeof LOOKS, number];

/** The automation that writes it down has to say the same: test/integration/core.py asks it for the same cases. */
test('a heater warms up, stays warm, is used, cools down and is on standby, all from its power', () => {
  type Part = [minutes: number, look: keyof typeof LOOKS, mean: number];
  const shared = JSON.parse(readFileSync('test/fixtures/heater-phases.json', 'utf8')) as {
    heater: typeof tub; outside: number; looks: typeof LOOKS; standby: Part[];
    cases: { about: string; outside?: number | null; draws: (Part | 'standby')[]; says: [string, string | null, number | null] | null }[];
  };
  assert.deepEqual(shared.looks, LOOKS);
  for (const { about, outside = shared.outside, draws: parts, says: expected } of shared.cases) {
    const rows = draws(...parts.flatMap((part) => (part === 'standby' ? shared.standby : [part]))).map((draw) => ({ ...draw, outside: outside ?? undefined }));
    assert.deepEqual(says(rows, shared.heater) ?? null, expected && expected.map((one) => one ?? undefined), about);
  }
});

test('which temperature it keeps goes by the average and how warm it is outside', () => {
  const at = (outside: number | undefined, mean: number, h = tub) => phaseOf(h, draws([180, 'both', mean]).map((draw) => ({ ...draw, outside })))?.level;
  assert.deepEqual([at(-10, 1100), at(15, 900)], ['standby', 'use'], 'the same tub, in frost and in summer');
  assert.equal(at(undefined, 1400), undefined, 'not without knowing how warm it is outside');
  const { watts_per_degree: _, ...unknown } = tub;
  assert.equal(at(3, 1400, unknown as typeof tub), undefined);
  const { standby_temperature: __, ...one } = tub;
  assert.equal(at(3, 600, one as typeof tub), 'use', 'with one temperature there is nothing to tell apart');
  const drift = draws([180, 'both', 1400], [180, 'both', 950]);
  assert.equal(phaseOf(tub, drift)?.level, 'use', 'close to the middle it stays what it was');
});

test('what it was doing has no gaps, and an end where the next thing began', () => {
  const bath = draws([180, 'both', 1000], [600, 'heat', 2020], warm, [30, 'heat', 2020], [90, 'both', 1400], [10, 'off', 0]);
  const minutes = (at: number) => (at - start) / 60000;
  assert.deepEqual(spellsOf(tub, bath).slice(1).map(({ from, phase }) => [minutes(from), phase?.is, phase?.level]),
    [[0, 'keeping', 'standby'], [180, 'heating', undefined], [780, 'keeping', 'use'], [960, 'in-use', undefined], [990, 'keeping', 'use'],
      [1080, undefined, undefined]], 'and nobody knows what it did without power');
  const h = { ...tub }, now = start + 1080 * 60000;
  assert.deepEqual(spellsBetween(h, start, now), [], 'nothing before anything is known');
  learnPhase(h, bath.slice(0, 216));
  const between = (from: number, to: number) => spellsBetween(h, start + from * 60000, start + to * 60000)
    .map(({ from: a, to: b, phase }) => [minutes(a), minutes(b), phase?.is]);
  assert.deepEqual(between(900, 1080), [[900, 960, 'keeping'], [960, 990, 'in-use'], [990, 1080, 'keeping']]);
  assert.deepEqual(between(-60, 120), [[-60, 0, undefined], [0, 120, 'keeping']], 'before the first reading nobody knows');
  assert.deepEqual(between(1000, 1090), [[1000, 1090, 'keeping']], 'it goes on until the next reading is due');
  assert.deepEqual(between(1000, 1200), [[1000, 1080, 'keeping'], [1080, 1200, undefined]], 'and not for ever');
  assert.deepEqual(between(1200, 1300), []);
});

test('in a hard frost a heater without a pause may only be staying warm', () => {
  const frost = draws([180, 'both', 1850], [60, 'heat', 2020]).map((draw) => ({ ...draw, outside: -10 }));
  assert.deepEqual(says(frost), ['keeping', 'use', undefined]);
});

test('without power or readings in between nobody knows any more', () => {
  assert.equal(says(draws(warm, [10, 'off', 0], [30, 'both', 1400])), undefined);
  assert.equal(says(draws(warm, [40, 'both', 1400]).filter(({ at }) => at < start + 2 * HOUR || at >= start + 3 * HOUR)), undefined);
  assert.deepEqual(says(draws(warm, [15, 'heat', 2020], [10, 'heat', 2020]).filter((_, i) => i !== 38)), ['in-use', undefined, 180], 'a restart in between is no gap');
  const { no_load_watts: _, ...quiet } = tub;
  assert.deepEqual(says(draws(warm, [15, 'off', 0]), quiet as typeof tub), ['keeping', 'use', undefined], 'some draw nothing at all between two bursts');
  assert.equal(says(draws(warm), { heating_watts: 1500 }), undefined, 'and a home that sets no temperature is told nothing');
});

test('the draws are asked for once, then every five minutes from the last one, and stop when the card leaves', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: start + 80 * HOUR });
  const { home } = readHome({ version: 2, rooms: { garden: { name: 'Garden', temperature: 'sensor.garden' } }, home: { outside: 'garden' }, devices: [
    { id: 'tub', kind: 'heater', entity: 'switch.tub', power: 'sensor.tub', manual_reset: true, room: 'garden', ...tub },
    { id: 'boiler', kind: 'heater', entity: 'switch.boiler', power: 'sensor.boiler' }] } as Settings);
  const asked: { ids: unknown; hours: number }[] = [];
  let mean = 1400;
  const hass = {
    states: { 'switch.tub': { state: 'on' }, 'sensor.tub': { state: '40', last_updated: new Date(start + 80 * HOUR).toISOString() } },
    callWS: async (message: Record<string, unknown>) => {
      const [from, to] = [Date.parse(String(message.start_time)), Date.parse(String(message.end_time))];
      asked.push({ ids: message.statistic_ids, hours: (to - from) / HOUR });
      const rows = Array.from({ length: Math.floor((to - from) / STEP) }, (_, i) => ({ start: from + i * STEP, mean, min: 40, max: 2050 }));
      return { 'sensor.tub': rows, 'sensor.garden': rows.map((row) => ({ ...row, mean: 3 })) };
    },
  };
  const heater = devicesOf(home!, 'heater')[0]!, feed = new HeaterFeed();
  let changes = 0;
  const follow = async () => {
    feed.follow(hass, home!, () => changes++);
    await new Promise((resolve) => setImmediate(resolve));
  };
  await follow();
  await follow();
  assert.deepEqual([asked.splice(0), changes], [[{ ids: ['sensor.tub', 'sensor.garden'], hours: 72 }], 1]);
  const { hot, heating, phase, word, short } = readHeater(hass, heater);
  assert.deepEqual([hot, heating, phase?.level], [true, false, 'use'], 'a pause between two bursts is still warm');
  assert.ok(short!.length < word!.length && /38/.test(short!), 'the map has little room, and still says which temperature');
  t.mock.timers.setTime(start + 80 * HOUR + STEP);
  await follow();
  assert.deepEqual([asked.splice(0).map(({ hours }) => hours * 60), changes], [[10], 1], 'nothing new to say, so nothing is drawn');
  t.mock.timers.setTime(start + 82 * HOUR);
  assert.equal(readHeater(hass, heater).phase, undefined, 'what was true long ago is not said any more');
  mean = 500;
  feed.follow(hass, home!, () => changes++);
  feed.stop();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(changes, 1, 'an answer after that is too late');
});

test('five minutes that are incomplete are left out', async () => {
  const row = { start: 1, mean: 2, min: 1, max: 3 };
  const hass = { callWS: async () => ({ a: [row, { ...row, mean: null }] }) };
  assert.deepEqual(await fiveMinutes(hass, ['a', 'silent'], 0, 1), { a: [row], silent: [] });
});
