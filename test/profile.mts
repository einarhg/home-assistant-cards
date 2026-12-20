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
  console.log('Profile', selected, 'passed', tags.length, 'mounted cards');
} finally {
  await browser.close();
}
