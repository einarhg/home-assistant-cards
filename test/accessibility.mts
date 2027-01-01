// A portable, self-contained page with the cards that people open on their own devices. Only the public fixture and the in-memory service recorder are available.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { buildHarness } from './harness-bundle.mts';
import type { Fixture } from './fixture-types.mts';
import map from './fixtures/floorplan-panel.mts';
import settings from './fixtures/home-settings.mts';
import lights from './fixtures/lights-panel.mts';
import { readCards, settingsOf } from './page.mts';

/** The pages to go through by ear. The room panel isn't one: it is for a fixed screen on a wall. */
const pages = ([['Lights', lights, 'phone'], ['Home Map', map, 'phone'], ['Settings', settings, 'fine']] as const).map(([name, fixture, scenario]) => {
  const sc = (fixture as Fixture).scenarios.find((one) => one.name === scenario)!, tag = sc.tag ?? fixture.tag;
  return { name, tag, config: { type: `custom:${tag}`, ...sc.config }, states: sc.states, extra: { ...sc.hass, settings: settingsOf(sc), user: { id: 'demo', is_admin: true } } };
});
/** Without pictures, which would come from Home Assistant. */
const data = JSON.stringify(pages, (key, value: unknown) => (key === 'entity_picture' ? undefined : value)).replaceAll('<', '\\u003c');
const inline = (code: string) => code.replace(/<\/script/gi, '<\\/script');
const file = new URL('out/accessibility.html', import.meta.url);
mkdirSync(new URL('.', file), { recursive: true });
writeFileSync(file, `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Offline test home</title>
<style>body{margin:0;background:#10182a;color:white;font:1rem/1.5 system-ui}aside{padding:1rem;overflow-wrap:anywhere}nav{display:flex;gap:8px}nav button{font:inherit;min-height:48px;padding:0 1rem;border-radius:12px}nav [aria-pressed=true]{outline:3px solid #7fd4ff}output{display:block}</style>
<script>{ // The made-up home's own moment, from which the clock goes on.
  const Real = Date, shift = Real.parse('${map.time}') - Real.now();
  window.Date = class extends Real { constructor(...at) { super(...(at.length ? at : [Real.now() + shift])); } static now() { return Real.now() + shift; } };
}</script>
<script>${inline(await buildHarness())}</script>
<script type="module">
${inline(readCards().toString())}
</script></head>
<body><aside><strong>Offline test home</strong>
<p>Everything here is made up. Lights answer as real ones do. Icons are squares.</p>
<nav aria-label="Pages"></nav></aside><main></main>
<aside><label>Commands so far<output></output></label></aside>
<script type="module">
const pages = ${data}, main = document.querySelector('main'), nav = document.querySelector('nav');
let source = 'keyboard';
document.addEventListener('pointerdown', e => source = e.pointerType, true);
document.addEventListener('keydown', () => source = 'keyboard', true);
/** What a light says after a command, a moment later. */
function after(states, service, { entity_id: ids, brightness_pct: percent }) {
  const next = { ...states };
  for (const id of [ids].flat().flatMap(id => [id, ...(states[id]?.attributes?.entity_id ?? [])])) {
    const was = next[id];
    if (!was || !/^(light|switch|input_boolean)\\./.test(id) || was.state === 'unavailable') continue;
    const state = service === 'toggle' ? (was.state === 'on' ? 'off' : 'on') : service.replace('turn_', '');
    if (!['on', 'off'].includes(state)) continue;
    const brightness = state === 'off' ? null : percent != null ? Math.round(percent * 2.55) : was.attributes.brightness ?? 180;
    next[id] = { ...was, state, attributes: { ...was.attributes, ...('brightness' in was.attributes && { brightness }) } };
  }
  return next;
}
async function open({ tag, config, states, extra }) {
  await customElements.whenDefined(tag);
  window.settings = extra.settings;
  const card = document.createElement(tag), hass = window.makeHass(states, extra), record = hass.callService;
  hass.callService = (domain, service, data, ...more) => {
    const answer = record(domain, service, data, ...more);
    document.querySelector('output').textContent = source + ' · ' + window.calls.length + ' · ' + window.calls.at(-1);
    setTimeout(() => { card.hass = { ...card.hass, states: after(card.hass.states, service, data ?? {}) }; }, 300);
    return answer;
  };
  card.preview = false;
  card.setConfig(config);
  card.hass = hass;
  main.replaceChildren(card);
}
for (const page of pages) {
  const button = document.createElement('button');
  button.textContent = page.name;
  button.onclick = () => {
    for (const one of nav.children) one.setAttribute('aria-pressed', one === button);
    open(page);
  };
  nav.append(button);
}
nav.firstChild.click();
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
  const slider = page.getByRole('slider', { name: 'Kitchen brightness' });
  await slider.press('ArrowLeft');
  assert.match(await page.locator('output').innerText(), /keyboard · 1 · .*brightness_pct":98/);
  await off.tap();
  assert.match(await page.locator('output').innerText(), /touch · 2 · .*turn_off/);
  await page.getByRole('button', { name: 'Kitchen lights on' }).waitFor(); // it answered
  for (const [name, tag] of [['Home Map', 'floorplan-panel-card'], ['Settings', 'home-settings-card']] as const) {
    await page.getByRole('button', { name, exact: true }).first().tap();
    await page.locator(`main > ${tag}`).getByRole('button').first().waitFor();
    if (name !== 'Home Map') continue;
    await page.locator('#alc').tap();
    await page.locator('.to-settings').tap();
    await page.locator('home-settings-card').getByRole('button', { name: 'Back', exact: true }).tap();
    await page.locator('.to-settings').waitFor();
    await page.keyboard.press('Escape');
  }
  assert.deepEqual(errors, []);
  console.log('Passed accessibility tree, narrow layout, emulated touch and keyboard checks. Device test page', file.href);
} finally {
  await browser.close();
}
