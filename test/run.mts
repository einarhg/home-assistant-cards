// Snapshot tests. For each card with a fixture in test/fixtures/<card>.mts:
//   1. render every scenario (fake HA states) in Chromium and record the card's HTML,
//   2. tap each control once per card (twice with `twice`, for two-tap confirms) and record what happened:
//      service calls, more-info dialogs, toasts, changed texts,
//   3. compare with test/snapshots/<card>/<scenario>.txt.
// The CSS goes to test/snapshots/<card>/styles.css.txt (the HTML snapshots only show its hash).
//
//   node test/run.mts                    test every card, side by side (run npm run test:behavior first to build the example)
//   node test/run.mts vacuum-panel       only this card
//   node test/run.mts --update           accept the current output as the new snapshots
//   node test/run.mts --file vacuum-panel=/path/to/vacuum-panel.js
//                                        test another copy of a card (e.g. the one in www/cards); its shared
//                                        chunks come from the chunks/ folder beside it
//
// A fixture (test/fixtures/<card>.mts) exports { tag, scenarios } and may add:
//   files      the built files to load, in order, when the card needs more than dist/<card>.js
//              (e.g. ['overview-panel', 'floorplan-panel']); --file works for each of them
//   controls   which elements to use (default '[data-a]'): buttons are clicked, lists get another
//              option picked, sliders are moved, thermostat rings (class "hit") are dragged
//   actions    more uses after those: { sel, how: 'hold' | 'slide' | 'click', wait } (see harness.html)
//   dom        true: after each use, also record a fingerprint of the card's HTML
//   wait       ms to wait after each use of a control before recording (for cards that redraw a moment later)
//   twice      true: tap each control twice (the second tap shows two-tap confirms, and OKs confirm() dialogs)
//   time       a fixed clock for every scenario (ISO time); a scenario's own `time` wins
//   timezone   the browser's time zone, e.g. 'Atlantic/Reykjavik'
// and each scenario { name, about, states } may add: tag (for files with several cards), config,
// time, hass (extra parts of the fake hass object: entities, devices, areas, config, ws answers,
// subscribe messages), viewport ('wide', 'tablet', 'phone' or 'panel' for the HTML and the uses),
// controls and actions (instead of the fixture's), and prep (steps after mounting, before the
// snapshot and before each use: { click: selector }, { hold: selector }, { wait: ms }).
// When a scenario's CSS differs from styles.css.txt, its snapshot shows its own CSS.
//
// Each use of a control starts from a fresh card, so the uses are spread over several pages, all cards together at
// most PAGES at a time. Each group of uses starts on a page just loaded, so nothing is left from the ones before. Which controls are used is settled first, in the order of the scenarios.
//
// Needs Chromium for Playwright: npx playwright install chromium

import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { checkScenarios, minimumScenarios } from './coverage.mts';
import { behaviors } from './behavior.mts';
import { buildHarness } from './harness-bundle.mts';
import type { Fixture, Scenario } from './fixture-types.mts';
import type { ClickOptions } from './harness.ts';


const HERE = dirname(fileURLToPath(import.meta.url));
const ORIGIN = 'http://cards.test';
const harness = await buildHarness();

const args = process.argv.slice(2);
const update = args.includes('--update');
const behaviorOnly = args.includes('--behavior');
if (behaviorOnly && update) throw new Error('Choose --behavior or --update');
const files: Record<string, string> = {};
args.forEach((a, i) => {
  if (a === '--file') {
    const [card, path] = (args[i + 1] ?? '').split('=');
    if (!card || !path) throw new Error('Expected --file card=path');
    files[card] = path;
  }
});
const named = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--file');

const VIEWPORTS = { wide: [1400, 900], tablet: [1024, 768], phone: [390, 844], panel: [667, 375] } as const;

/** Pages working at the same time: enough to keep the processor busy, not so many that timers run late. */
const PAGES = Math.max(2, Math.min(16, Math.floor(availableParallelism() / 2)));
let free = PAGES;
const queue: (() => void)[] = [];
/** Runs `work` once one of the PAGES places is free. */
async function inTurn<T>(work: () => Promise<T>) {
  if (free) free--;
  else await new Promise<void>((resolve) => queue.push(resolve));
  try {
    return await work();
  } finally {
    const next = queue.shift();
    if (next) next();
    else free++;
  }
}
/** Shares `items` out over at most `pages` workers, each taking the next one when it is done. */
async function share<T>(items: T[], pages: number, worker: (next: () => T | undefined) => Promise<void>) {
  const left = [...items];
  await Promise.all(Array.from({ length: Math.min(pages, items.length) }, () => inTurn(() => worker(() => left.shift()))));
}

// --- making the output readable and stable ---------------------------------------------

const sha8 = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 8);
const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The card's CSS, one rule per line. */
const formatCss = (css: string) => squash(css).replace(/\s*([{};])\s*/g, '$1').replace(/}/g, '}\n').trim() + '\n';

/** The card's HTML with the CSS replaced by its hash, and pictures (data: addresses) by theirs, one element per line. */
function formatHtml(html: string) {
  let css = '';
  const body = html
    .replace(/<style>([\s\S]*?)<\/style>/, (m, c) => {
      css = c;
      return `<style>[styles.css.txt ${sha8(formatCss(c))}]</style>`;
    })
    .replace(/"data:([\w/+.-]+);base64,[^"]*"/g, (m, type) => `"data:${type} ${sha8(m)}"`);
  const text = squash(body)
    .replace(/>\s+</g, '><')
    .replace(/<(?!\/)(?!(?:i|span|small|b|em|strong)\b)/g, '\n<')
    .trim();
  return { css, text: text + '\n' };
}

// --- running ----------------------------------------------------------------------------

const MAP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect width="400" height="300" fill="#24324a"/><path d="M40 40h200v120h120v100H40z" fill="#4b6a8f" stroke="#9fb7d6" stroke-width="4"/><circle cx="150" cy="120" r="12" fill="#fff"/></svg>`;

const ART_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"><rect width="300" height="300" fill="#7c2d12"/><circle cx="150" cy="150" r="90" fill="#f59e0b"/><circle cx="150" cy="150" r="20" fill="#111"/></svg>`;

async function testCard(browser: Browser, card: string, log: (line: string) => void) {
  const fixture: Fixture = (await import(pathToFileURL(join(HERE, 'fixtures', `${card}.mts`)).href)).default;
  const snapDir = join(HERE, 'snapshots', card);
  if (!behaviorOnly) {
    mkdirSync(snapDir, { recursive: true });
    checkScenarios(card, fixture.scenarios.map((sc) => sc.name), readdirSync(snapDir));
  }
  const names = fixture.files || [card];
  const cardFiles = Object.fromEntries(names.map((n) => [n, files[n] || join(HERE, 'out', 'example', `${n}.js`)]));
  Object.values(cardFiles).forEach((f) => {
    if (!existsSync(f)) throw new Error(`${f} not found: run npm run build first`);
  });
  // One file is served as /card.js; several are loaded in order by a /card.js that imports each.
  const cardJs = () => (fixture.files ? names.map((n) => `import '/files/${n}.js';`).join('\n') : readFileSync(cardFiles[card]!));
  const problems: string[] = [];
  const openPage = async () => {
    const page = await browser.newPage({
      viewport: { width: VIEWPORTS.wide[0], height: VIEWPORTS.wide[1] },
      ...(fixture.timezone ? { timezoneId: fixture.timezone } : {}),
    });
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && problems.push(`console error: ${m.text()}`));
    await page.route('**/*', (route) => {
      if (new URL(route.request().url()).origin !== ORIGIN) return route.abort();
      const path = new URL(route.request().url()).pathname;
      if (path === '/harness.html') return route.fulfill({ contentType: 'text/html', body: readFileSync(join(HERE, 'harness.html')) });
      if (path === '/harness.js') return route.fulfill({ contentType: 'text/javascript', body: harness });
      if (path === '/card.js') return route.fulfill({ contentType: 'text/javascript', body: cardJs() });
      // the shared chunks the card files import (./chunks/<name>.js), from the folder beside the card file
      const chunk = path.match(/\/chunks\/([\w-]+\.js)$/);
      if (chunk) return route.fulfill({ contentType: 'text/javascript', body: readFileSync(join(dirname(cardFiles[card] || Object.values(cardFiles)[0]!), 'chunks', chunk[1]!)) });
      const file = path.match(/^\/files\/(.+)\.js$/);
      const entry = file?.[1] && cardFiles[file[1]];
      if (entry) return route.fulfill({ contentType: 'text/javascript', body: readFileSync(entry) });
      if (path.startsWith('/api/image_proxy/')) return route.fulfill({ contentType: 'image/svg+xml', body: MAP_SVG });
      if (path.startsWith('/api/media_player_proxy/')) return route.fulfill({ contentType: 'image/svg+xml', body: ART_SVG });
      return route.fulfill({ status: 404, body: '' });
    });
    await page.goto(`${ORIGIN}/harness.html`);
    return page;
  };

  let failed = 0;
  let cssSeen: string | undefined;

  /** Sets the page's size and clock, and says what to mount. */
  async function prepare(page: Page, sc: Scenario) {
    const tag = sc.tag || fixture.tag;
    const config = { type: `custom:${tag}`, ...(sc.config || {}) };
    const [width, height] = VIEWPORTS[sc.viewport || 'wide'];
    await page.setViewportSize({ width, height });
    const time = sc.time || fixture.time;
    if (time) await page.clock.setFixedTime(new Date(time));
    const args: Parameters<Window['mount']> = [tag, config, sc.states, sc.hass || {}, sc.prep || []];
    return args;
  }
  const mount = async (page: Page, sc: Scenario) => page.evaluate((args) => window.mount(...args), await prepare(page, sc));

  // Each check gets a fresh card. Updating snapshots never changes these assertions.
  async function runChecks() {
    const results = new Map<string, string>();
    await share(behaviors[card] || [], 3, async (next) => {
      const page = await openPage();
      for (let item = next(); item; item = next()) {
        const { scenario, name, check } = item;
        const sc = fixture.scenarios.find((s) => s.name === scenario);
        try {
          if (!sc) throw new Error('missing fixture');
          await mount(page, sc);
          await check(page);
          results.set(name, `  pass ${name}`);
        } catch (error) {
          problems.push(`${scenario} / ${name}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      await page.close();
    });
    for (const { name } of behaviors[card] || []) if (results.has(name)) log(results.get(name)!);
  }
  // The checks run beside the snapshots, on a page of their own.
  const checking = runChecks();
  if (behaviorOnly) {
    await checking;
    problems.forEach((p) => log(`  FAIL ${p}`));
    return problems.length;
  }

  function compare(name: string, output: string) {
    const file = join(snapDir, name);
    if (update) return writeFileSync(file, output);
    const exists = existsSync(file);
    if (exists && readFileSync(file, 'utf8') === output) return;
    writeFileSync(file + '.new', output);
    log(`  FAIL ${name}: ${exists ? 'changed' : 'missing baseline'} (see ${name}.new)`);
    failed++;
  }

  // First every scenario's HTML, and which of its controls to use.
  type Use = [selector: string, index: number, options: ClickOptions];
  interface Drawn { sc: Scenario; css: string; text: string; uses: Use[]; taps: string[] }
  const drawn: Drawn[] = [];
  const tapped = new Set<string>(); // control labels already tapped in this card
  await inTurn(async () => {
    const page = await openPage();
    for (const sc of fixture.scenarios) {
      const html = await mount(page, sc);
      const controls = sc.controls || fixture.controls || '[data-a]';
      const actions = sc.actions || fixture.actions || [];
      const { css, text } = formatHtml(html);
      cssSeen ??= css;

      // Each control is tapped once per card: the first time it shows with a given label (its data
      // attributes and text, so the same control in another state is tapped again).
      const fresh = (label: string) => !tapped.has(label) && tapped.add(label);
      const uses: Use[] = [];
      const wait = sc.wait != null ? sc.wait : fixture.wait;
      const labels = await page.evaluate((sel) => window.labels(sel), controls);
      labels.forEach((label, i) => fresh(label) && uses.push([controls, i, { wait }]));
      for (const a of actions) {
        const found = await page.evaluate((sel) => window.labels(sel), a.sel);
        if (!found.length) throw new Error(`${card} / ${sc.name}: nothing matches action ${a.sel}`);
        found.forEach((label, i) => fresh(`${a.how} ${label}`) && uses.push([a.sel, i, { how: a.how === 'click' ? undefined : a.how, wait: a.wait }]));
      }
      drawn.push({ sc, css, text, uses, taps: [] });
    }
    await page.close();
  });

  // Then the uses, a scenario at a time per page: all its uses share its clock and size.
  const parts = drawn.flatMap((item) => {
    const groups: { item: Drawn; from: number; uses: Use[] }[] = [];
    for (let from = 0; from < item.uses.length; from += 6) groups.push({ item, from, uses: item.uses.slice(from, from + 6) });
    return groups;
  });
  await share(parts, PAGES, async (next) => {
    const page = await openPage();
    for (let part = next(), first = true; part; part = next(), first = false) {
      if (!first) await page.goto(`${ORIGIN}/harness.html`);
      const { sc, taps } = part.item;
      const [tag, config, , extra, prep] = await prepare(page, sc);
      for (const [i, [sel, n, opt]] of part.uses.entries()) {
        const args: Parameters<Window['clickTest']> = [tag, config, sc.states, n, sel, extra, prep, { ...opt, dom: !!fixture.dom, once: !fixture.twice }];
        const r = await page.evaluate((args) => window.clickTest(...args), args);
        taps[part.from + i] = `[${part.from + i}] ${r.label}\n  tap 1: ${r.taps[0]}${fixture.twice ? `\n  tap 2: ${r.taps[1] || '-'}` : ''}`;
      }
    }
    await page.close();
  });

  for (const { sc, css, text, taps: clicks } of drawn) {
    const ownCss = formatCss(css) !== formatCss(cssSeen ?? '') ? `\n## CSS\n${formatCss(css)}` : '';
    const out = `# ${card} / ${sc.name}\n# ${sc.about || ''}\n\n## HTML\n${text}\n## Buttons\n${clicks.join('\n')}\n${ownCss}`;
    compare(`${sc.name}.txt`, out);
  }
  compare('styles.css.txt', formatCss(cssSeen || ''));

  await checking;
  problems.forEach((p) => log(`  FAIL ${p}`));
  return failed + problems.length;
}

const available = readdirSync(join(HERE, 'fixtures')).filter((f) => f.endsWith('.mts')).map((f) => f.slice(0, -4));
const expected = Object.keys(minimumScenarios);
if (available.length !== expected.length || expected.some((card) => !available.includes(card))) {
  throw new Error('Unexpected card fixture inventory: ' + available.join(', '));
}
if (!named.length && !behaviorOnly) {
  for (const dir of readdirSync(join(HERE, 'snapshots'), { withFileTypes: true })) {
    if (dir.isDirectory() && !available.includes(dir.name)) throw new Error('Orphan snapshot directory: ' + dir.name);
  }
}
const cards = named.length ? named : behaviorOnly ? Object.keys(behaviors) : available;
for (const name of Object.keys(behaviors)) {
  if (!available.includes(name)) throw new Error(`No fixture for ${name}`);
}
const browser = await chromium.launch();
// The cards run side by side, each in its own page; each card's lines are printed together, in order.
const runs = cards.map(async (card) => {
  const lines = [`${card}${files[card] ? ` (${files[card]})` : ''}`];
  const n = await testCard(browser, card, (line) => lines.push(line));
  lines.push(n ? `  ${n} problem(s)` : update ? '  snapshots written' : '  ok');
  return { n, lines };
});
let failures = 0;
for (const run of runs) {
  const { n, lines } = await run;
  console.log(lines.join('\n'));
  failures += n;
}
await browser.close();
process.exit(failures ? 1 : 0);
