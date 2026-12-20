// Exercise the actual selected bundle, with no network access or household state.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selected, loadHome } from '../config/load.mts';
import { buildHarness } from './harness-bundle.mts';
import type { HassState } from '../src/shared/ha.ts';
import type {} from './harness.ts';

const { plan, home, rooms, devices } = loadHome(selected);
const out = process.argv.includes('--fixture') ? 'test/out/' + selected : 'dist';
const harness = await buildHarness();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/card.js') return route.fulfill({ body: '', contentType: 'text/javascript' });
    if (path === '/harness.html') return route.fulfill({ path: 'test/harness.html' });
    if (path === '/harness.js') return route.fulfill({ contentType: 'text/javascript', body: harness });
    if (/^\/(?:chunks\/)?[\w-]+\.js$/.test(path)) return route.fulfill({ path: out + path, contentType: 'text/javascript' });
    return route.abort();
  });
  await page.goto('http://cards.test/harness.html');
  const scripts = Object.keys(JSON.parse(readFileSync(out + '/versions.json', 'utf8')));
  await page.evaluate((scripts) => Promise.all(scripts.map((file) => import('/' + file))), scripts);
  const states: Record<string, HassState> = {};
  for (const room of Object.values(rooms)) {
    if (room.light) states[room.light] = { state: 'on', attributes: { friendly_name: room.name, brightness: 128 } };
    if (room.temp) states[room.temp] = { state: '20', attributes: {} };
    if (room.climate) states[room.climate] = { state: 'heat', attributes: { current_temperature: 20, temperature: 21 } };
  }
  const tags = ['floorplan-panel', 'overview-panel', 'living-room-panel', 'lights-panel', 'fancy-rooms', 'fancy-hero'];
  if (devices.vacuum) tags.push('vacuum-panel', 'fancy-vacuum');
  if (devices.washer) tags.push('fancy-washer');
  if (devices.player) tags.push('fancy-music');
  if (home.features.climate) tags.push('fancy-climate');
  for (const tag of tags) {
    const result = await page.evaluate(async ({ tag, states }) => {
      if (!customElements.get(tag)) throw new Error('Missing ' + tag);
      await window.mount(tag, {}, states);
      const root = document.body.firstElementChild?.shadowRoot;
      if (!root) throw new Error('Missing shadow root on ' + tag);
      const names = ['laundry', 'vacuum', 'security', 'weather', 'music', 'history', 'climate'];
      return {
        text: root.innerHTML.replace(/<style>[\s\S]*?<\/style>/g, '').trim().length,
        rooms: root.querySelectorAll('polygon.floor').length,
        labels: Array.from(root.querySelectorAll('.rchip .n'), (el) => el.textContent?.trim() ?? ''),
        sections: Object.fromEntries(names.map((k) => [k, !!root.querySelector('#s-' + k + ':not([hidden])')])),
        lights: root.querySelector('.h2')?.textContent,
        calls: window.calls,
      };
    }, { tag: tag + '-card', states });
    if (selected === 'studio' && tag === 'lights-panel') assert.match(result.lights ?? '', /1 of 1 lights on/);
    assert.ok(result.text, tag + ' did not render');
    assert.deepEqual(result.calls, []);
    if (tag === 'floorplan-panel') {
      assert.equal(result.rooms, Object.keys(plan.rooms).length);
      for (const key of Object.keys(plan.rooms)) assert.ok(result.labels.some((name) => name.includes(rooms[key]!.name)), key);
    }
    if (tag === 'overview-panel') {
      for (const [key, visible] of Object.entries(result.sections)) assert.equal(visible, home.features[key], key);
    }
    assert.deepEqual(errors, [], tag + ' ' + errors.join(', '));
  }
  await page.setViewportSize({width: 320, height: 740});
  await page.evaluate(async () => {
    const room = { name: 'Study', climate: 'climate.study', temp: 'sensor.temp', humidity: 'sensor.hum', valve: 'sensor.valve' };
    const history = Object.fromEntries(['sensor.temp', 'sensor.hum', 'sensor.valve'].map(id =>
      [id, [{ s: '20', lu: Date.now() / 1000 - 90000 }]]));
    await window.mount('heating-history-card', { rooms: [room] }, {
      'climate.study': { state: 'heat', attributes: { temperature: 21 } },
      'sensor.temp': { state: '20.4' }, 'sensor.hum': { state: '44' }, 'sensor.valve': { state: '0' },
    }, { ws: { 'history/history_during_period': history } });
  });
  assert.equal(await page.locator('.plot circle').count(), 24);
  for (const [metric, label] of [['valve','0%'], ['humidity','44%'], ['temp','20.4°']] as const) {
    await page.locator('[data-metric=' + metric + ']').click();
    assert.equal(await page.locator('.room b').textContent(), label);
    if (metric === 'valve') assert.equal(await page.locator('.plot rect').count(), 24);
  }
  await page.locator('.room').click();
  assert.deepEqual(await page.evaluate(() => [window.events, window.calls]), [['more-info climate.study'], []]);
  const movie = { script: 'script.test_movie', snapshot: 'scene.test_saved',
    lights: { tv: ['light.tv'], globe: ['light.one','light.two'], lava: ['light.lava'], floor: ['light.floor'] } };
  await page.evaluate(async config => {
    const bulbs = Object.fromEntries(Object.values(config.lights).flat().map(id => [id, { state: 'off' }]));
    await window.mount('movie-night-card', config, { ...bulbs, [config.script]: { state: 'off' } });
  }, movie);
  assert.ok(await page.locator('[data-a=restore]').isDisabled());
  await page.locator('[data-a=film]').click();
  await page.evaluate(config => {
    const { card } = window.testCard();
    card.hass = window.makeHass({ ...card.hass!.states, [config.snapshot]: { state: 'unknown' } });
  }, movie);
  await page.locator('[data-a=intermission]').click();
  await page.locator('[data-a=restore]').click();
  assert.deepEqual(await page.evaluate(() => window.calls),
    ['film','intermission','restore'].map(preset => 'script.test_movie ' + JSON.stringify({ preset })));
  assert.deepEqual(errors, []);
  console.log('Profile', selected, 'passed', tags.length + 2, 'mounted cards');
} finally {
  await browser.close();
}
