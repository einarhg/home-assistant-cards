// Compare thermostat reads on identical fictional recorder data without altering the shipped strategy.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { statesAt } from '../../src/core/history.ts';
import type { Sample } from '../../src/core/history.ts';
import { HOUR } from '../../src/core/time.ts';

const end = Date.UTC(2026, 10, 12);
const start = end - 29 * 24 * HOUR;
const every = 4 * HOUR;
const times = Array.from({ length: (end - start) / every }, (_, i) => start + every * (i + 0.5));
const ids = Array.from({ length: 12 }, (_, i) => `climate.room_${i}`);
const fiveMinutes = HOUR / 12;
type Row = { lu: number; s: string; a: { temperature: number } };
const profiles = [
  { name: 'deterministic', rttMs: 1 },
  { name: 'normal', rttMs: 40 },
  { name: 'constrained', rttMs: 150, bitsPerSecond: 5_000_000 },
];

/** Each batch pays one modeled RTT and shares the configured bandwidth across all replies. */
function recorder(cadence: number) {
  const batches: number[] = [];
  let requests = 0, bytes = 0, batch = 0, outstanding = 0, peak = 0;
  const retainedFrom = Math.ceil((start + HOUR) / cadence) * cadence;
  const callWS = async ({ start_time, end_time }: Record<string, unknown>) => {
    const from = Date.parse(String(start_time)), until = Date.parse(String(end_time));
    const begin = Math.max(retainedFrom, Math.floor(from / cadence) * cadence);
    const rows = Array.from({ length: Math.max(0, Math.ceil((until - begin) / cadence)) }, (_, i) => begin + i * cadence);
    requests++;
    peak = Math.max(peak, ++outstanding);
    const result: Record<string, Row[]> = Object.fromEntries(ids.map((id, room) => [id, rows.map(at => ({
      lu: at / 1_000, s: Math.floor(at / HOUR) % 29 === 0 ? 'unavailable' : 'heat',
      a: { temperature: 18 + (Math.floor(at / (2 * HOUR)) + room) % 5 },
    }))]));
    const size = Buffer.byteLength(JSON.stringify(result));
    bytes += size;
    batch += size;
    await Promise.resolve();
    if (--outstanding === 0) {
      batches.push(batch);
      batch = 0;
    }
    return result;
  };
  return { callWS, measure: () => ({
    requests, bytes, batches: batches.length, peak,
    modeledMs: Object.fromEntries(profiles.map(({ name, rttMs, bitsPerSecond }) =>
      [name, batches.length * rttMs + (bitsPerSecond ? bytes * 8000 / bitsPerSecond : 0)])),
  }) };
}

/** Read independent one-day windows, in bounded groups, and select the value at each existing sample time. */
async function windows(callWS: ReturnType<typeof recorder>['callWS']) {
  const day = 24 * HOUR;
  const starts = Array.from({ length: (end - start) / day }, (_, i) => start + i * day);
  const all = Object.fromEntries(ids.map(id => [id, [] as Sample[]]));
  for (let batch = 0; batch < starts.length; batch += 12) {
    const replies = await Promise.all(starts.slice(batch, batch + 12).map(async from => ({
      from, rows: await callWS({
        start_time: new Date(from).toISOString(), end_time: new Date(from + day).toISOString(),
      }),
    })));
    for (const { from, rows } of replies) {
      for (const id of ids) {
        const history = rows[id]!;
        let row = -1;
        for (const at of times.filter(time => time >= from && time < from + day)) {
          while (history[row + 1] && history[row + 1]!.lu * 1_000 <= at) row++;
          if (row >= 0) {
            const { s, a } = history[row]!;
            all[id]!.push({ at, state: s, attributes: a });
          }
        }
      }
    }
  }
  return all;
}

const cases = [];
for (const cadence of [fiveMinutes, 2 * HOUR]) {
  const point = recorder(cadence), window = recorder(cadence);
  const pointStart = performance.now();
  const expected = await statesAt(point, ids, times, () => true);
  const pointMs = performance.now() - pointStart;
  const windowStart = performance.now();
  const results = await windows(window.callWS);
  const windowMs = performance.now() - windowStart;
  assert.deepEqual(results, expected);
  cases.push({
    cadenceMinutes: cadence / 60_000,
    points: { ...point.measure(), computeAndSerializeMs: pointMs },
    windows: { ...window.measure(), computeAndSerializeMs: windowMs },
  });
}
mkdirSync('test/out', { recursive: true });
writeFileSync('test/out/climate-strategies.json', JSON.stringify({ schemaVersion: 1, profiles, cases }, null, 2) + '\n');
for (const { cadenceMinutes, points, windows } of cases) {
  console.log(`Every ${cadenceMinutes} min | points ${points.requests} reads, ${points.bytes} B | windows ${windows.requests} reads, ${windows.bytes} B`);
}
