// Snapshot tests. For each card with a fixture in test/fixtures/<card>.mjs:
//   1. render every scenario (fake HA states) in Chromium and record the card's HTML,
//   2. tap each control once per card (twice with `twice`, for two-tap confirms) and record what happened:
//      service calls, more-info dialogs, toasts, changed texts,
//   3. compare with test/snapshots/<card>/<scenario>.txt.
// The CSS goes to test/snapshots/<card>/styles.css.txt (the HTML snapshots only show its hash).
//
//   node test/run.mjs                    test every card, side by side (builds come from dist/, so run the build first)
//   node test/run.mjs vacuum-panel       only this card
//   node test/run.mjs --update           accept the current output as the new snapshots
//   node test/run.mjs --shots            also save screenshots to test/out/<card>/
//   node test/run.mjs --file vacuum-panel=/path/to/vacuum-panel.js
//                                        test another copy of a card (e.g. the one in www/cards)
//
// A fixture (test/fixtures/<card>.mjs) exports { tag, scenarios } and may add:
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
// subscribe messages), viewport ('wide', 'tablet' or 'phone' for the HTML and the uses),
// controls and actions (instead of the fixture's), and prep (steps after mounting, before the
// snapshot and before each use: { click: selector }, { hold: selector }, { wait: ms }).
// When a scenario's CSS differs from styles.css.txt, its snapshot shows its own CSS.
//
// Needs Chromium for Playwright: npx playwright install chromium

import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const ORIGIN = 'http://cards.test';

const args = process.argv.slice(2);
const update = args.includes('--update');
const shots = args.includes('--shots');
const files = {};
args.forEach((a, i) => {
  if (a === '--file') {
    const [card, path] = args[i + 1].split('=');
    files[card] = path;
  }
});
const named = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--file');

const VIEWPORTS = { wide: [1400, 900], tablet: [1024, 768], phone: [390, 844] };

// --- making the output readable and stable ---------------------------------------------

const sha8 = (s) => createHash('sha256').update(s).digest('hex').slice(0, 8);
const squash = (s) => s.replace(/\s+/g, ' ').trim();

/** The card's CSS, one rule per line. */
const formatCss = (css) => squash(css).replace(/\s*([{};])\s*/g, '$1').replace(/}/g, '}\n').trim() + '\n';

/** The card's HTML with the CSS replaced by its hash, one element per line. */
function formatHtml(html) {
  let css = '';
  const body = html.replace(/<style>([\s\S]*?)<\/style>/, (m, c) => {
    css = c;
    return `<style>[styles.css.txt ${sha8(formatCss(c))}]</style>`;
  });
  const text = squash(body)
    .replace(/>\s+</g, '><')
    .replace(/<(?!\/)(?!(?:i|span|small|b|em|strong)\b)/g, '\n<')
    .trim();
  return { css, text: text + '\n' };
}

// --- running ----------------------------------------------------------------------------

const MAP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect width="400" height="300" fill="#24324a"/><path d="M40 40h200v120h120v100H40z" fill="#4b6a8f" stroke="#9fb7d6" stroke-width="4"/><circle cx="150" cy="120" r="12" fill="#fff"/></svg>`;

const ART_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"><rect width="300" height="300" fill="#7c2d12"/><circle cx="150" cy="150" r="90" fill="#f59e0b"/><circle cx="150" cy="150" r="20" fill="#111"/></svg>`;

async function testCard(browser, card, log) {
  const fixture = (await import(pathToFileURL(join(HERE, 'fixtures', `${card}.mjs`)))).default;
  const names = fixture.files || [card];
  const cardFiles = Object.fromEntries(names.map((n) => [n, files[n] || join(ROOT, 'dist', `${n}.js`)]));
  Object.values(cardFiles).forEach((f) => {
    if (!existsSync(f)) throw new Error(`${f} not found: run npm run build first`);
  });
  // One file is served as /card.js; several are loaded in order by a /card.js that imports each.
  const cardJs = () => (fixture.files ? names.map((n) => `import '/files/${n}.js';`).join('\n') : readFileSync(cardFiles[card]));
  const page = await browser.newPage({
    viewport: { width: VIEWPORTS.wide[0], height: VIEWPORTS.wide[1] },
    ...(fixture.timezone ? { timezoneId: fixture.timezone } : {}),
  });
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`console error: ${m.text()}`));
  await page.route(`${ORIGIN}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/harness.html') return route.fulfill({ contentType: 'text/html', body: readFileSync(join(HERE, 'harness.html')) });
    if (path === '/card.js') return route.fulfill({ contentType: 'text/javascript', body: cardJs() });
    const file = path.match(/^\/files\/(.+)\.js$/);
    if (file && cardFiles[file[1]]) return route.fulfill({ contentType: 'text/javascript', body: readFileSync(cardFiles[file[1]]) });
    if (path.startsWith('/api/image_proxy/')) return route.fulfill({ contentType: 'image/svg+xml', body: MAP_SVG });
    if (path.startsWith('/api/media_player_proxy/')) return route.fulfill({ contentType: 'image/svg+xml', body: ART_SVG });
    return route.fulfill({ status: 404, body: '' });
  });
  await page.goto(`${ORIGIN}/harness.html`);

  const snapDir = join(HERE, 'snapshots', card);
  mkdirSync(snapDir, { recursive: true });
  let failed = 0;
  let cssSeen = null;

  const tapped = new Set(); // control labels already tapped in this card
  for (const sc of fixture.scenarios) {
    const tag = sc.tag || fixture.tag;
    const config = { type: `custom:${tag}`, ...(sc.config || {}) };
    const extra = sc.hass || {};
    const prep = sc.prep || [];
    const controls = sc.controls || fixture.controls || '[data-a]';
    const actions = sc.actions || fixture.actions || [];
    const [vw, vh] = VIEWPORTS[sc.viewport || 'wide'];
    await page.setViewportSize({ width: vw, height: vh });
    if (sc.time || fixture.time) await page.clock.setFixedTime(new Date(sc.time || fixture.time));
    const html = await page.evaluate(([t, c, s, x, p]) => window.mount(t, c, s, x, p), [tag, config, sc.states, extra, prep]);
    const { css, text } = formatHtml(html);
    if (cssSeen == null) cssSeen = css;

    // Each control is tapped once per card: the first time it shows with a given label (its data
    // attributes and text, so the same control in another state is tapped again).
    const fresh = (label) => !tapped.has(label) && tapped.add(label);
    const uses = [];
    const wait = sc.wait != null ? sc.wait : fixture.wait;
    const labels = await page.evaluate((sel) => window.labels(sel), controls);
    labels.forEach((label, i) => fresh(label) && uses.push([controls, i, { wait }]));
    for (const a of actions) {
      const found = await page.evaluate((sel) => window.labels(sel), a.sel);
      if (!found.length) throw new Error(`${card} / ${sc.name}: nothing matches action ${a.sel}`);
      found.forEach((label, i) => fresh(`${a.how} ${label}`) && uses.push([a.sel, i, { how: a.how === 'click' ? undefined : a.how, wait: a.wait }]));
    }
    const clicks = [];
    for (const [i, [sel, n, opt]] of uses.entries()) {
      const r = await page.evaluate(([t, c, s, k, q, x, p, o]) => window.clickTest(t, c, s, k, q, x, p, o), [tag, config, sc.states, n, sel, extra, prep, { ...opt, dom: !!fixture.dom, once: !fixture.twice }]);
      clicks.push(`[${i}] ${r.label}\n  tap 1: ${r.taps[0]}${fixture.twice ? `\n  tap 2: ${r.taps[1] || '-'}` : ''}`);
    }

    const ownCss = formatCss(css) !== formatCss(cssSeen) ? `\n## CSS\n${formatCss(css)}` : '';
    const out = `# ${card} / ${sc.name}\n# ${sc.about || ''}\n\n## HTML\n${text}\n## Buttons\n${clicks.join('\n')}\n${ownCss}`;
    const file = join(snapDir, `${sc.name}.txt`);
    if (update || !existsSync(file)) writeFileSync(file, out);
    else if (readFileSync(file, 'utf8') !== out) {
      writeFileSync(file + '.new', out);
      log(`  FAIL ${sc.name}: differs from the snapshot (see ${sc.name}.txt.new)`);
      failed++;
    }

    if (shots) {
      const outDir = join(HERE, 'out', card);
      mkdirSync(outDir, { recursive: true });
      for (const [vp, [w, h]] of Object.entries(VIEWPORTS)) {
        await page.setViewportSize({ width: w, height: h });
        await page.evaluate(([t, c, s, x, p]) => window.mount(t, c, s, x, p), [tag, config, sc.states, extra, prep]);
        await page.waitForTimeout(150);
        // Let transitions end first (a panel sliding in over a blur), so the picture shows the page at rest.
        await page.evaluate(() => {
          const running = document.body.firstElementChild.shadowRoot
            .getAnimations()
            .filter((a) => a.effect && a.effect.getComputedTiming().iterations !== Infinity)
            .map((a) => a.finished.catch(() => {}));
          return Promise.race([Promise.all(running), new Promise((r) => setTimeout(r, 2000))]);
        });
        await page.screenshot({ path: join(outDir, `${sc.name}-${vp}.png`), fullPage: true, animations: 'disabled' });
      }
    }
  }

  const cssFile = join(snapDir, 'styles.css.txt');
  const cssOut = formatCss(cssSeen || '');
  if (update || !existsSync(cssFile)) writeFileSync(cssFile, cssOut);
  else if (readFileSync(cssFile, 'utf8') !== cssOut) {
    writeFileSync(cssFile + '.new', cssOut);
    log('  FAIL styles: CSS differs from the snapshot (see styles.css.txt.new)');
    failed++;
  }

  problems.forEach((p) => log(`  FAIL ${p}`));
  await page.close();
  return failed + problems.length;
}

const available = readdirSync(join(HERE, 'fixtures')).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4));
const cards = named.length ? named : available;
// Screenshots use software rendering with every compositor stage run before drawing: with the GPU, blurred
// layers (glows, glass panels) come out a few pixels different from run to run.
const STEADY_PIXELS = ['--disable-gpu', '--disable-gpu-compositing', '--disable-gpu-rasterization', '--run-all-compositor-stages-before-draw', '--disable-partial-raster', '--disable-checker-imaging', '--force-color-profile=srgb'];
const browser = await chromium.launch(shots ? { args: STEADY_PIXELS } : {});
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
