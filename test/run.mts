// Snapshot tests. For each card with a fixture in test/fixtures/<card>.mts:
//   1. render every scenario (fake HA states) in Chromium and record the card's HTML,
//   2. tap each control once per card (twice with `twice`, for two-tap confirms) and record what happened:
//      service calls, more-info dialogs, toasts, changed texts,
//   3. compare with test/snapshots/<card>/<scenario>.txt.
// The CSS goes to test/snapshots/<card>/styles.css.txt, and the HTML snapshots leave it out: a changed colour is one
// changed line, not one in every scenario.
//
//   node test/run.mts                    test every card, side by side (run npm run build first)
//   node test/run.mts robot-panel        only this card
//   node test/run.mts --update           accept the current output as the new snapshots
//   node test/run.mts --webkit           only the behaviour checks, in Safari's engine: npx playwright install webkit
//   node test/run.mts --firefox          only the behaviour checks, in the Firefox installed on this computer
//   node test/run.mts --file /path/to/home-cards.js
//                                        test another build (e.g. the one of a release)
//
// A fixture (test/fixtures/<card>.mts) exports { tag, scenarios } and may add:
//   controls   which elements to use (default '[data-a]'): buttons are clicked, lists get another
//              option picked, sliders are moved, thermostat rings (class "hit") are dragged
//   actions    more uses after those: { sel, how: 'hold' | 'slide' | 'click', wait } (see harness.html)
//   dom        true: after each use, also record which elements of the card changed (changes.ts)
//   wait       ms to wait after each use of a control before recording (for cards that redraw a moment later)
//   twice      true: tap each control twice (the second tap shows two-tap confirms, and OKs confirm() dialogs)
//   time       a fixed clock for every scenario (ISO time); a scenario's own `time` wins
//   timezone   the browser's time zone, e.g. 'Atlantic/Reykjavik'
// and each scenario { name, about, states } may add: tag (for files with several cards), config,
// base and home (another home, and changes to its settings), time, hass (extra parts of the fake hass object: entities, devices, areas, config, ws answers,
// subscribe messages), viewport ('wide', 'tablet', 'phone' or 'panel' for the HTML and the uses),
// controls and actions (instead of the fixture's), and prep (steps after mounting, before the
// snapshot and before each use: { click: selector }, { hold: selector }, { wait: ms }).
// When a scenario's CSS differs from styles.css.txt, its snapshot shows its own CSS.
//
// Each use of a control starts from a fresh card, so the uses are spread over several pages, all cards together at
// most PAGES at a time. Each group of uses starts on a page just loaded, so nothing is left from the ones before. Which controls are used is settled first, in the order of the scenarios.
//
// Needs Chromium for Playwright: npx playwright install chromium

import { chromium, firefox, webkit } from 'playwright';
import type { Browser, Page } from 'playwright';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { checkScenarios, minimumScenarios } from './coverage.mts';
import { behaviors } from './behavior/index.mts';
import type { Fixture, Scenario } from './fixture-types.mts';
import type { ClickOptions } from './harness.ts';
import { load, openPage, prepare, readCards } from './page.mts';
import { behaviorPages, longestWaitFirst, shardOf, splitCards } from './scheduling.mts';

const HERE = dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
const update = args.includes('--update');
/** Another engine than Chromium, whose the snapshots are. */
const other = (['webkit', 'firefox'] as const).find((name) => args.includes(`--${name}`));
const behaviorOnly = args.includes('--behavior') || !!other;
if (behaviorOnly && update) throw new Error('Choose --behavior or --update');
const file = args[args.indexOf('--file') + 1];
const cards = readCards(args.includes('--file') ? file : undefined);
const named = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--file');

/** Pages working at the same time: enough to keep the processor busy, not so many that timers run late. */
// Firefox can lose the end of a drag as well as a keyboard click when another tab takes focus.
const PAGES = other === 'firefox' ? 1 : Math.max(2, Math.min(16, Math.floor(availableParallelism() / 2)));
const totalChecks = Object.values(behaviors).reduce((n, checks) => n + (checks?.length ?? 0), 0);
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
async function share<T>(items: T[], pages: number, worker: (first: T, next: () => T | undefined) => Promise<void>) {
  const left = [...items];
  await Promise.all(Array.from({ length: Math.min(pages, items.length) }, () => inTurn(async () => {
    // Another page may have finished this card while we were queued. Reserve work before opening a browser page.
    const first = left.shift();
    if (first !== undefined) await worker(first, () => left.shift());
  })));
}

// --- making the output readable and stable ---------------------------------------------

const sha8 = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 8);
const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The card's CSS, one rule per line. */
const formatCss = (css: string) => squash(css).replace(/\s*([{};])\s*/g, '$1').replace(/}/g, '}\n').trim() + '\n';

/** The card's HTML without the CSS, and with pictures (data: addresses) replaced by their hash, one element per line. */
function formatHtml(html: string) {
  let css = '';
  const body = html
    .replace(/<style>([\s\S]*?)<\/style>/, (_, c) => {
      css = c;
      return '<style></style>';
    })
    .replace(/(home-assistant-cards\/blob\/)[^/"]+/g, '$1main') // a release links to its own guides
    .replace(/(home-assistant-cards\/releases"[^>]*>(?:<!--[^>]*-->)*)[^<]+/g, '$1main') // and says which one it is
    .replace(/(The cards are version )(?:main|v\d+\.\d+\.\d+(?:-test\.\d+)?)\./g, '$1main.') // to an LLM too
    .replace(/"data:([\w/+.-]+);base64,[^"]*"/g, (m, type) => `"data:${type} ${sha8(m)}"`);
  const text = squash(body)
    .replace(/>\s+</g, '><')
    .replace(/<(?!\/)(?!(?:i|span|small|b|em|strong)\b)/g, '\n<')
    .trim();
  return { css, text: text + '\n' };
}

// --- running ----------------------------------------------------------------------------

/** A check that waits for the page itself has no time limit of its own: it would keep everything waiting, and nobody would know which it is. */
const CHECK_LASTS = 60_000;
class TooLong extends Error {}
async function within<T>(ms: number, work: Promise<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new TooLong(`not done after ${ms / 1000} seconds`)), ms); });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

async function testCard(browser: Browser, card: string, log: (line: string) => void) {
  const checks = behaviors[card] ?? [];
  const fixture: Fixture = (await import(pathToFileURL(join(HERE, 'fixtures', `${card}.mts`)).href)).default;
  const snapDir = join(HERE, 'snapshots', card);
  if (!behaviorOnly) {
    mkdirSync(snapDir, { recursive: true });
    checkScenarios(card, fixture.scenarios.map((sc) => sc.name), readdirSync(snapDir));
  }
  const problems: string[] = [];
  /** Without a graphics card, a browser needs most of a small computer to show the weather behind the plan. It is painted, but hidden. */
  const showWeather = (page: Page, how: 'visible' | 'hidden') => page.evaluate((how) => document.documentElement.style.setProperty('--weather', how), how);
  const newPage = async () => {
    const page = await openPage(browser, cards, fixture, (text) => problems.push(text));
    await showWeather(page, 'hidden');
    return page;
  };

  let failed = 0;
  let cssSeen: string | undefined;

  const mount = async (page: Page, sc: Scenario) => page.evaluate((args) => window.mount(...args), await prepare(page, fixture, sc));

  // Each check gets a fresh card. Updating snapshots never changes these assertions.
  async function runChecks() {
    const results = new Map<string, string>();
    const skipped = checks.filter(({ finger, still }) => (finger && other) || (still && other === 'firefox'));
    const pages = behaviorPages(PAGES, checks.length, totalChecks);
    await share(checks.filter((item) => !skipped.includes(item)), pages, async (first, next) => {
      const open = async () => {
        const page = await newPage();
        page.setDefaultTimeout(10_000); // something that never comes fails soon
        return page;
      };
      let page = await open(), used = false, reducing = false;
      for (let item: typeof first | undefined = first; item; item = next()) {
        const { scenario, name, check, moves, still = false } = item;
        // Safari's engine keeps what a style said about movement as long as the page lives: one that asks for less gets a page of its own.
        if (used && still || reducing) {
          await page.close();
          page = await open();
        }
        used = true;
        reducing = still;
        const sc = fixture.scenarios.find((s) => s.name === scenario);
        try {
          if (!sc) throw new Error('missing fixture');
          await page.emulateMedia({ reducedMotion: 'no-preference' }); // what moves is checked here, and nowhere else
          await showWeather(page, moves ? 'visible' : 'hidden');
          await mount(page, sc);
          await within(CHECK_LASTS, check(page));
          results.set(name, `  pass ${name}`);
        } catch (error) {
          problems.push(`${scenario} / ${name}: ${error instanceof Error ? error.message : String(error)}`);
          if (error instanceof TooLong) {
            await page.close();
            page = await open();
          }
        }
      }
      await page.close();
    });
    for (const { name } of checks) if (results.has(name)) log(results.get(name)!);
    for (const { name } of skipped) log(`  skip ${name}`);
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
    if (exists && process.env.GITHUB_ACTIONS) log(annotation(`${card}/${name}`, readFileSync(file, 'utf8'), output));
    failed++;
  }

  // First every scenario's HTML, and which of its controls to use.
  type Use = [selector: string, index: number, options: ClickOptions];
  interface Drawn { sc: Scenario; css: string; text: string; uses: Use[]; taps: string[] }
  const drawn: Drawn[] = [];
  const tapped = new Set<string>(); // control labels already tapped in this card
  await inTurn(async () => {
    const page = await newPage();
    for (const sc of fixture.scenarios) {
      const controls = sc.controls || fixture.controls || '[data-a]';
      const actions = sc.actions || fixture.actions || [];
      const { html, labels, extra } = await page.evaluate(async ({ args, controls, actions }) => {
        await window.mount(...args);
        return { html: window.htmlOf(), labels: window.labels(controls), extra: actions.map((a) => window.labels(a.sel)) };
      }, { args: await prepare(page, fixture, sc), controls, actions });
      const { css, text } = formatHtml(html);
      cssSeen ??= css;

      // Each control is tapped once per card: the first time it shows with a given label (its data
      // attributes and text, so the same control in another state is tapped again).
      const fresh = (label: string) => !tapped.has(label) && tapped.add(label);
      const uses: Use[] = [];
      const wait = sc.wait != null ? sc.wait : fixture.wait;
      labels.forEach((label, i) => fresh(label) && uses.push([controls, i, { wait }]));
      for (const [index, a] of actions.entries()) {
        const found = extra[index]!;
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
  await share(longestWaitFirst(parts, (part) => part.item.sc), PAGES, async (start, next) => {
    const page = await newPage();
    for (let part: typeof start | undefined = start; part; part = next()) {
      if (part !== start) {
        await load(page);
        await showWeather(page, 'hidden');
      }
      const { sc, taps } = part.item;
      // Send the home once per group. Give each tap its own copy, just as separate evaluate calls would.
      const results = await page.evaluate(async ({ args, uses, dom, once }) => {
        const results = [];
        for (const [sel, n, opt] of uses) {
          const [tag, config, states, extra, prep] = structuredClone(args);
          results.push(await window.clickTest(tag, config, states, n, sel, extra, prep, { ...opt, dom, once }));
        }
        return results;
      }, { args: await prepare(page, fixture, sc), uses: part.uses, dom: !!fixture.dom, once: !fixture.twice });
      for (const [i, r] of results.entries()) {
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

/** On GitHub, the first difference of a snapshot shows beside the commit. */
function annotation(name: string, before: string, after: string) {
  const [old, now] = [before.split('\n'), after.split('\n')];
  const line = old.findIndex((text, i) => text !== now[i]);
  const from = [...(old[line] ?? '')].findIndex((c, i) => c !== now[line]?.[i]);
  const part = (text = '') => text.slice(Math.max(0, from - 60), from + 120).replace(/%/g, '%25');
  return `::error title=${name} line ${line + 1}::was: ${part(old[line])}%0Ais: ${part(now[line])}`;
}

const available = readdirSync(join(HERE, 'fixtures')).filter((f) => f.endsWith('.mts')).map((f) => f.slice(0, -4));
const expected = Object.keys(minimumScenarios);
if (available.length !== expected.length || expected.some((card) => !available.includes(card))) {
  throw new Error('Unexpected card fixture inventory: ' + available.join(', '));
}
if (!named.length && !behaviorOnly) {
  for (const dir of readdirSync(join(HERE, 'snapshots'), { withFileTypes: true })) {
    if (dir.isDirectory() && !available.includes(dir.name) && readdirSync(join(HERE, 'snapshots', dir.name)).some((file) => file.endsWith('.txt'))) throw new Error('Orphan snapshot directory: ' + dir.name);
  }
}
const shard = shardOf(args);
if (shard && (named.length || update)) throw new Error('Shards need the full card inventory and cannot update snapshots');
const selected = named.length ? named : behaviorOnly ? Object.keys(behaviors) : available;
const tested = shard ? splitCards(selected, (card) => behaviors[card]?.length ?? 0)[shard] : selected;
if (shard) console.log(`Shard ${shard}/2: ${tested.join(', ')}`);
for (const name of Object.keys(behaviors)) {
  if (!available.includes(name)) throw new Error(`No fixture for ${name}`);
}
// An installed Firefox, in an empty profile. On Windows firefox.exe only starts the browser, and has to be told to stay until it ends.
const launchFirefox = () => firefox.launch({
  ...(args.includes('--bundled') ? {} : { channel: 'moz-firefox', args: process.platform === 'win32' ? ['--wait-for-browser'] : [] }),
  firefoxUserPrefs: { 'ui.prefersReducedMotion': 0 },
});
const browser = await (other === 'firefox' ? launchFirefox() : (other === 'webkit' ? webkit : chromium).launch());
// The cards run side by side, each in its own page; each card's lines are printed together, in order.
async function runCard(card: string) {
  const lines = [card];
  const n = await testCard(browser, card, (line) => lines.push(line));
  lines.push(n ? `  ${n} problem(s)` : update ? '  snapshots written' : '  ok');
  return { n, lines };
}
let failures = 0;
function result({ n, lines }: Awaited<ReturnType<typeof runCard>>) {
  console.log(lines.join('\n'));
  failures += n;
}
for (const run of tested.map((card) => runCard(card))) result(await run);
await browser.close();
process.exit(failures ? 1 : 0);
