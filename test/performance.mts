// Synthetic recorder and a real mounted wall panel. Gate counts and retained resources, report machine-dependent times.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { arch, cpus, platform, release, totalmem } from 'node:os';
import { gzipSync } from 'node:zlib';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { HOUR } from '../src/core/time.ts';
import { ClimateHistory } from '../src/features/climate/history.ts';
import type { Room } from '../src/home/home.ts';
import map from './fixtures/floorplan-panel.mts';
import { openPage, prepare, readCards } from './page.mts';

async function climate() {
  const rooms = Array.from({ length: 12 }, (_, i) => ({ temperature: 'sensor.t' + i, climate: 'climate.t' + i })) as Room[];
  let requests = 0, pending = 0, peak = 0, bytes = 0;
  const history = new ClimateHistory(() => {});
  const hass = { callWS: async (message: Record<string, unknown>) => {
    requests++;
    peak = Math.max(peak, ++pending);
    await delay(1);
    const from = Date.parse(String(message.start_time)), to = Date.parse(String(message.end_time));
    const ids = (message.statistic_ids ?? message.entity_ids) as string[];
    const reply = Object.fromEntries(ids.map((id) => [id, message.statistic_ids
      ? Array.from({ length: (to - from) / HOUR }, (_, i) => ({ start: from + i * HOUR, end: from + (i + 1) * HOUR, mean: 19 }))
      : Array.from({ length: Math.ceil((to - from) / 300000) }, (_, i) => ({
        lu: (from + i * 300000) / 1000, ...(id.startsWith('climate.') ? { s: 'heat', a: { temperature: 21 } } : { s: '20' }),
      }))]));
    bytes += JSON.stringify(reply).length;
    pending--;
    return reply;
  } };
  const views = [];
  try {
    for (const [period, count] of [['day', 2], ['month', 175], ['day', 0], ['month', 0]] as const) {
      const start = performance.now(), before = requests, size = bytes;
      history.connect(hass, rooms);
      history.show(period);
      while (pending) await delay(2);
      assert.equal(Object.keys(history.history!.r).length, rooms.length);
      assert.equal(requests - before, count);
      const sample = { period, ms: performance.now() - start, requests: requests - before, bytes: bytes - size };
      views.push(sample);
      console.log(sample);
    }
    history.show('day');
    history.forget();
    history.connect(hass, rooms);
    while (pending) await delay(2);
    const beforeMonth = requests;
    history.show('month');
    assert.ok(requests > beforeMonth, 'the month must have started loading');
    const dispatched = requests;
    history.show('day');
    while (pending) await delay(2);
    console.log('Additional requests after leaving month', requests - dispatched);
    assert.equal(requests, dispatched);
    assert.ok(peak <= 13); // twelve history samples and one statistics query
    console.log('Peak concurrent requests', peak);
    return { views, peak, requestsAfterCancellation: requests - dispatched };
  } finally {
    history.forget();
  }
}

async function wall() {
  const browser = await chromium.launch();
  try {
    const errors: string[] = [];
    const page = await openPage(browser, readCards(), map, (text) => errors.push(text));
    const scenario = map.scenarios.find(({ name }) => name === 'weather-snowing-wind')!;
    const args = await prepare(page, map, scenario);
    const first = await page.evaluate(async (args) => {
      const start = performance.now(), mounted = window.mount(...args);
      while (!document.body.firstElementChild?.shadowRoot?.querySelector('#root')) {
        if (performance.now() - start > 10_000) throw Error('Map did not render');
        await new Promise(requestAnimationFrame);
      }
      const elapsed = performance.now() - start;
      await mounted;
      return elapsed;
    }, args);
    console.log('First map render ms', first);
    const session = await page.context().newCDPSession(page);
    const sample = async () => {
      await session.send('HeapProfiler.collectGarbage');
      const { usedSize } = await session.send('Runtime.getHeapUsage');
      const { nodes, jsEventListeners } = await session.send('Memory.getDOMCounters');
      const pixels = await page.evaluate(() => [...window.testCard().root.querySelectorAll('canvas')]
        .reduce((sum, el) => sum + el.width * el.height, 0));
      return { heap: usedSize, nodes, listeners: jsEventListeners, pixels };
    };
    const update = (hours: number) => page.evaluate(async (n) => {
      const { card } = window.testCard();
      const start = Date.now();
      const times = [];
      for (let i = 1; i <= n; i++) {
        const now = start + i * 3600000;
        Date.now = () => now;
        const { hass } = card;
        const id = 'weather.demo_forecast_home', weather = hass.states[id]!;
        const before = performance.now();
        card.hass = { ...hass, states: { ...hass.states, [id]: { ...weather,
          attributes: { ...weather.attributes, wind_speed: 4 + i % 16, temperature: i % 12 - 5 } } } };
        times.push(performance.now() - before);
        if (i % 6 === 0) await new Promise(requestAnimationFrame);
      }
      return times;
    }, hours);
    await update(48);
    const base = await sample();
    console.log('Chromium', browser.version(), 'after warmup', base);
    const times: number[] = [];
    const retention = [];
    for (let day = 5; day <= 30; day += 5) {
      times.push(...await update(120));
      const resources = await sample();
      retention.push({ day, ...resources });
      console.log('Simulated day', day, resources);
    }
    times.sort((a, b) => a - b);
    const quantile = (p: number) => times[Math.ceil(p * times.length) - 1]!;
    const updateMs = { median: (times[359]! + times[360]!) / 2, p95: quantile(0.95), samples: times.length };
    console.log('Synchronous update ms', updateMs);
    const last = await sample();
    assert.deepEqual(errors, []);
    assert.ok(last.nodes < base.nodes + 1000);
    assert.ok(last.listeners < base.listeners + 100);
    assert.ok(last.heap < base.heap + 8 * 1024 ** 2);
    assert.ok(last.pixels <= base.pixels * 2);
    return { browser: browser.version(), firstMapRenderMs: first, updateMs, warmup: base, retention, final: last, errors };
  } finally {
    await browser.close();
  }
}

const bundle = readFileSync('dist/home-cards.js');
const artifact = { raw: bundle.length, gzip: gzipSync(bundle).length, sha256: createHash('sha256').update(bundle).digest('hex') };
console.log('Bundle bytes', artifact);
assert.ok(artifact.gzip <= 500_000, 'gzip bundle budget');
const report = {
  schemaVersion: 1,
  environment: { platform: platform(), release: release(), arch: arch(), cpu: cpus()[0]?.model, memoryBytes: totalmem(), node: process.version },
  artifact,
  climate: await climate(),
  wall: await wall(),
};
mkdirSync('test/out', { recursive: true });
writeFileSync('test/out/performance.json', JSON.stringify(report, null, 2) + '\n');
