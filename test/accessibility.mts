// A portable, self-contained lights panel. Only the public fixture and the in-memory service recorder are available.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { buildHarness } from './harness-bundle.mts';
import lights from './fixtures/lights-panel.mts';
import { readCards, settingsOf } from './page.mts';

const scenario = lights.scenarios.find(({ name }) => name === 'phone')!;
const data = JSON.stringify([scenario.states, { settings: settingsOf(scenario) }]).replaceAll('<', '\\u003c');
const inline = (code: string) => code.replace(/<\/script/gi, '<\\/script');
const file = new URL('out/accessibility.html', import.meta.url);
mkdirSync(new URL('.', file), { recursive: true });
writeFileSync(file, `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Offline lights test</title>
<style>body{margin:0;background:#10182a;color:white;font:1rem/1.5 system-ui}aside{padding:1rem;overflow-wrap:anywhere}</style>
<script>${inline(await buildHarness())}</script>
<script type="module">
${inline(readCards().toString())}
</script></head>
<body><aside><strong>Offline lights test</strong>
<p>All devices are fictional. Icons use a square. Controls log commands without changing the readings.</p>
<output aria-live="polite">No commands yet</output></aside>
<script type="module">
const tag = ${JSON.stringify(lights.tag)};
await customElements.whenDefined(tag);
const card = document.createElement(tag);
const hass = window.makeHass(...${data});
let source = 'keyboard';
document.addEventListener('pointerdown', e => source = e.pointerType, true);
document.addEventListener('keydown', () => source = 'keyboard', true);
const record = hass.callService;
hass.callService = (...args) => {
  const answer = record(...args);
  document.querySelector('output').textContent = source + ' · ' + window.calls.length + ' · ' + window.calls.at(-1);
  return answer;
};
card.setConfig({ type: 'custom:' + tag });
card.hass = hass;
document.body.appendChild(card);
</script></body></html>`);

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 640 }, hasTouch: true, reducedMotion: 'reduce' });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => { if (request.url() !== file.href) errors.push(request.url()); });
  await page.goto(file.href);
  const off = page.getByRole('button', { name: 'Kitchen lights off' });
  await off.waitFor({ timeout: 5000 }).catch(async (error) => {
    console.error(errors, (await page.locator('body').innerText()).slice(0, 500));
    throw error;
  });
  const session = await page.context().newCDPSession(page);
  const { nodes } = await session.send('Accessibility.getFullAXTree');
  const level = nodes.find((node) => node.role?.value === 'slider' && node.name?.value === 'Kitchen brightness');
  assert.equal(level?.value?.value, 100);
  assert.ok(nodes.some((node) => node.role?.value === 'button' && node.name?.value === 'Kitchen lights off'));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await session.send('Emulation.setPageScaleFactor', { pageScaleFactor: 4 });
  assert.equal(await page.evaluate(() => window.visualViewport?.scale), 4);
  await session.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
  await off.tap();
  assert.match(await page.locator('output').innerText(), /touch · 1 · .*turn_off/);
  const slider = page.getByRole('slider', { name: 'Kitchen brightness' });
  await slider.press('ArrowLeft');
  assert.match(await page.locator('output').innerText(), /keyboard · 2 · .*brightness_pct":98/);
  assert.deepEqual(errors, []);
  console.log('Passed accessibility tree, narrow layout, emulated touch and keyboard checks. Device test page', file.href);
} finally {
  await browser.close();
}
