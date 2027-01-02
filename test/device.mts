// Measures the cards on a real device, such as a panel on a wall. This computer serves a made-up home, the device opens the address in its
// browser, and what it measures comes back here. Nothing is installed, and nothing of a real home is in it.
//
//   npm run build
//   node test/device.mts --old test/out/v3.6.1/dist/home-cards.js    compare with another build. Says which address to open
//   node test/device.mts --new <file>                                measure this one instead of dist/home-cards.js
//   node test/device.mts --next <file>                               everyday use of one more build, with plain glass
//   node test/device.mts --cards plain,weather                       only these of its cards
//   node test/device.mts --then-soak                                 after the measurements, go on until it is stopped. Nobody has to tap for it
//   node test/device.mts --out <folder>                              results of other builds go somewhere else
//   node test/device.mts --again                                     start over instead of going on with what there is
//   node test/device.mts --check                                     only see that the page works, in Chromium on this computer
//
// The address with /soak runs until it is stopped. It reports every ten minutes, and says every minute that it is there, so that the log tells
// when a page went away, and whether it was closed, hidden or just gone. Results are in test/out/device/.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { ServerResponse } from 'node:http';
import { networkInterfaces } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import type { Case } from './device-page.ts';
import type { Fixture } from './fixture-types.mts';
import map from './fixtures/floorplan-panel.mts';
import room from './fixtures/room-panel.mts';
import { buildHarness } from './harness-bundle.mts';
import { pictureAt, readCards, settingsOf } from './page.mts';

const args = process.argv.slice(2), check = args.includes('--check');
const PORT = Number(process.env.PORT ?? 8765);
const option = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const OUT = check ? 'test/out/device-check' : option('--out') ?? 'test/out/device', LOG = `${OUT}/results.jsonl`;
const old = option('--old'), next = option('--next'), thenSoak = args.includes('--then-soak');
const builds: Record<string, Buffer> = { new: readCards(option('--new')), ...(old && { old: readCards(old) }), ...(next && { next: readCards(next) }) };
const packed = Object.fromEntries(Object.entries(builds).map(([name, code]) => [name, gzipSync(code)]));

/** The round trip in milliseconds, and how many bytes arrive in one. */
const PROFILES: Record<string, { trip: number; rate: number }> = {
  home: { trip: 0, rate: Infinity }, near: { trip: 40, rate: Infinity }, far: { trip: 150, rate: 5_000_000 / 8 / 1000 },
};
interface Card { fixture: Fixture; scenario: string; ready: string; config?: Record<string, unknown>; sky?: 'subtle' }
const ALL: Record<string, Card> = {
  room: { fixture: room, scenario: 'home-busy', ready: '#lsl' },
  plain: { fixture: room, scenario: 'home-busy', ready: '#lsl', config: { glass: 'plain' } },
  weather: { fixture: room, scenario: 'home-busy', ready: '#lsl', config: { glass: 'plain' }, sky: 'subtle' },
  map: { fixture: map, scenario: 'weather-snowing-wind', ready: '.rchip' },
};

const chosen = option('--cards')?.split(',') ?? Object.keys(ALL);
for (const name of chosen) assert.ok(ALL[name], `there is no ${name}. Known: ${Object.keys(ALL).join(', ')}`);
const CARDS = Object.fromEntries(chosen.map((name) => [name, ALL[name]!]));

/** Every build in turn, so that a device that gets warm is as warm for each. */
function cases(): Case[] {
  const all: Case[] = [], starts = check ? 1 : 30, names = old ? ['old', 'new'] : ['new'];
  const add = (kind: Case['kind'], build: string, card: string, profile: string, n: number) => all.push({ id: [kind, build, card, profile, n].join('-'), kind, build, card, profile });
  for (let n = 0; n < starts; n++) for (const card of Object.keys(CARDS)) for (const build of names) add('start', build, card, 'home', n);
  for (let n = 0; n < (check ? 1 : 3); n++) for (const card of Object.keys(CARDS)) for (const build of names) add('use', build, card, 'home', n);
  if (CARDS.room) for (let n = 0; n < starts; n++) for (const profile of ['near', 'far']) add('start', 'new', 'room', profile, n);
  if (next) for (let n = 0; n < 3; n++) add('use', 'next', 'plain', 'home', n);
  if (!check && !thenSoak) add('touch', next ? 'next' : 'new', 'plain', 'home', 0);
  return all;
}
const SOAK: Case = { id: 'soak', kind: 'soak', build: next ? 'next' : 'new', card: 'weather', profile: 'home' };

type Result = { id: string; times?: Record<string, number[]>; error?: string };
if (args.includes('--again') || check) rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
/** Results of another build would be mixed with these. */
const sums = Object.fromEntries(Object.entries(builds).map(([name, code]) => [name, createHash('sha256').update(code).digest('hex')]));
const sumsFile = `${OUT}/builds.json`;
const before = existsSync(sumsFile) ? JSON.parse(readFileSync(sumsFile, 'utf8')) as Record<string, string> : {};
for (const name of Object.keys(builds)) assert.ok(!before[name] || before[name] === sums[name], 'there are results of other builds in test/out/device: use --again to drop them');
writeFileSync(sumsFile, JSON.stringify({ ...before, ...sums }, null, 2));
const results: Result[] = existsSync(LOG) ? readFileSync(LOG, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line) as Result) : [];
const plan = cases();
/** What is left. A case that failed three times is given up. */
const left = () => plan.filter(({ id }) => {
  const mine = results.filter((result) => result.id === id);
  return !mine.some(({ times }) => times) && mine.length < 3;
});

const quantile = (sorted: number[], p: number) => sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)]!;
/** Median and 95th percentile by kind, card, build, profile and what was measured. */
function summary() {
  const groups = new Map<string, number[]>();
  for (const { id, times } of results) {
    if (!times) continue;
    const [kind, build, card, profile] = id.split('-');
    for (const [what, list] of Object.entries(times)) {
      const key = [kind, card, what, profile, build].join(' ');
      groups.set(key, [...groups.get(key) ?? [], ...list]);
    }
  }
  return Object.fromEntries([...groups].sort(([a], [b]) => a.localeCompare(b)).filter(([, list]) => list.length).map(([key, list]) => {
    const sorted = list.toSorted((a, b) => a - b), round = (ms: number) => Math.round(ms * 10) / 10;
    return [key, { median: round(quantile(sorted, 0.5)), p95: round(quantile(sorted, 0.95)), most: round(sorted.at(-1)!), n: list.length }];
  }));
}

const harness = await buildHarness(), script = await buildHarness('./device-page.ts');
const inline = (data: unknown) => JSON.stringify(data).replaceAll('<', '\\u003c');
const HEAD = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">';
const RUNNER = `${HEAD}<title>Measuring the cards</title><style>html,body{margin:0;height:100%;background:#10182a;color:#fff;font:20px/1.5 system-ui}
body{display:grid;place-content:center;text-align:center}button{font:inherit;padding:16px 48px;border:0;border-radius:16px}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style>
</head><body><p id="words">A made-up home. Keep the screen on.</p><button>Start</button><script>${script}</script></body></html>`;

function casePage(one: Case) {
  const { fixture, scenario, ready, config, sky } = ALL[one.card]!, sc = fixture.scenarios.find(({ name }) => name === scenario)!, tag = sc.tag ?? fixture.tag;
  const settings = settingsOf(sc);
  if (sky && settings) settings.home = { ...settings.home, background_style: sky };
  const setup = { case: one, ready, rounds: check ? 1 : 10, time: sc.time ?? fixture.time, mount: [tag, { type: `custom:${tag}`, ...sc.config, ...config }, sc.states, { ...sc.hass, settings }, sc.prep ?? []] };
  return `${HEAD}<style>html,body{margin:0;background:#000}body{line-height:1.6}</style><script>window.setup=${inline(setup)}</script><script>${harness}</script>
<script type="module" src="/card.js?build=${one.build}&profile=${one.profile}"></script><script type="module">${script}</script></head><body></body></html>`;
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://device.test'), { pathname: path, searchParams } = url;
  const send = (type: string, body: string | Buffer, more = {}) => res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', ...more }).end(body);
  if (req.method === 'POST') return void receive(req, res, path);
  if (path === '/' || path === '/soak') return void send('text/html', RUNNER);
  if (path === '/next') {
    const open = left(), soak = searchParams.get('kind') === 'soak';
    return void send('application/json', JSON.stringify(soak || thenSoak && !open.length ? { next: SOAK, left: 1 } : { next: open[0], left: open.length }));
  }
  if (path === '/case') {
    const one = [...plan, SOAK].find(({ id }) => id === searchParams.get('id'));
    if (one) return void send('text/html', casePage(one));
  }
  const code = path === '/card.js' ? packed[searchParams.get('build') ?? ''] : undefined;
  if (code) {
    const { trip, rate } = PROFILES[searchParams.get('profile') ?? ''] ?? PROFILES.home!;
    return void delay(trip + code.length / rate).then(() => send('text/javascript', code, { 'Content-Encoding': 'gzip' }));
  }
  const { status = 200, contentType = 'text/plain', body } = pictureAt(url);
  res.writeHead(status, { 'Content-Type': contentType }).end(body);
});

/** When the page of the long run last said that it is there. Three minutes without that are worth a line: a page that is gone can't say so. */
let beat: number | undefined, silent = false;
function note(what: object) {
  const line = JSON.stringify({ at: new Date().toISOString(), ...what });
  appendFileSync(`${OUT}/soak.jsonl`, line + '\n');
  console.log('soak', line);
}
setInterval(() => {
  if (beat === undefined || silent || Date.now() - beat < 180_000) return;
  silent = true;
  note({ page: 'has gone silent', last: new Date(beat).toISOString() });
}, 15_000).unref();

async function receive(req: AsyncIterable<Buffer>, res: ServerResponse, path: string) {
  let body = '';
  for await (const part of req) {
    body += part.toString();
    if (body.length > 1_000_000) return void res.writeHead(413).end();
  }
  let data: unknown;
  try { data = JSON.parse(body); } catch { return void res.writeHead(400).end(); }
  if (path === '/result') {
    const result = data as Result;
    if (!plan.some(({ id }) => id === result.id)) return void res.writeHead(400).end();
    results.push(result);
    appendFileSync(LOG, JSON.stringify(result) + '\n');
    writeFileSync(`${OUT}/summary.json`, JSON.stringify(summary(), null, 2));
    console.log(`${result.id}: ${result.error ?? 'done'}, ${left().length} left`);
  } else if (path === '/beat') {
    if (silent) note({ page: 'is there again' });
    beat = Date.now();
    silent = false;
    writeFileSync(`${OUT}/beat.json`, JSON.stringify({ at: new Date().toISOString(), ...data as object }));
  } else if (path === '/soak' || path === '/page') note(data as object);
  else if (path === '/device') {
    appendFileSync(`${OUT}/device.jsonl`, JSON.stringify(data) + '\n');
    console.log('device', JSON.stringify(data));
  }
  res.writeHead(204).end();
}

if (check) {
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  const address = server.address(), browser = await chromium.launch();
  assert.ok(address && typeof address === 'object');
  try {
    const page = await browser.newPage({ viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, hasTouch: true }), errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${address.port}/`);
    await page.getByRole('button', { name: 'Start' }).tap();
    await page.getByText('Done.').waitFor({ timeout: 120_000 });
    console.table(summary());
    assert.deepEqual([errors, results.filter(({ error }) => error), left()], [[], [], []]);
    console.log('Passed: the page for a device measures every case');
  } finally {
    await browser.close();
    server.close();
  }
} else {
  server.listen(PORT, () => {
    const mine = Object.values(networkInterfaces()).flatMap((all) => all ?? []).filter(({ family, internal }) => family === 'IPv4' && !internal);
    console.log(`${left().length} cases left. On the device, in the same network, open one of:\n${mine.map(({ address }) => `  http://${address}:${PORT}/`).join('\n')}`);
  });
}
