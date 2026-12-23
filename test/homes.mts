// Draws every card for a whole home, with only its settings: nothing may break, whatever is missing.
//
//   node test/homes.mts studio       a home in config/
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { loadHome, readSettings } from '../config/load.mts';
import type { Settings } from '../config/load.mts';
import { devicesOf } from '../src/home/home.ts';
import { buildHarness } from './harness-bundle.mts';
import type { Extra, States } from './harness.ts';
import { townhouse, townhouseStates } from './townhouse.mts';

const [name = 'example'] = process.argv.slice(2);
/** The townhouse takes names and units from Home Assistant. */
const hass: Extra = name === 'townhouse' ? townhouse : {};
const home = loadHome(name, { areas: hass.areas as never, shows: hass as never });
const settings = readSettings(name);
const CARDS = ['floorplan-panel', 'overview-panel', 'living-room-panel', 'lights-panel', 'vacuum-panel', 'home-health', 'heating-history', 'movie-night',
  'home-settings', 'fancy-hero', 'fancy-washer', 'fancy-climate', 'fancy-rooms', 'fancy-vacuum', 'fancy-music'];

/** Rooms that work, and devices that say nothing. */
const states: States = name === 'townhouse' ? townhouseStates() : {};
for (const { light, temperature, climate, name: roomName } of home.rooms) {
  if (light) states[light] ??= { state: 'on', attributes: { friendly_name: roomName, brightness: 128, supported_color_modes: ['brightness'] } };
  if (temperature) states[temperature] ??= { state: '20', attributes: {} };
  if (climate) states[climate] ??= { state: 'heat', attributes: { current_temperature: 20, temperature: 21 } };
}

const [harness, browser] = await Promise.all([buildHarness(), chromium.launch()]);
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/card.js') return route.fulfill({ path: 'dist/home-cards.js', contentType: 'text/javascript' });
    if (path === '/harness.html') return route.fulfill({ path: 'test/harness.html' });
    if (path === '/harness.js') return route.fulfill({ contentType: 'text/javascript', body: harness });
    return route.abort();
  });
  await page.clock.setFixedTime(new Date('2026-12-20T15:20:00Z'));
  await page.goto('http://cards.test/harness.html');
  const draw = (tag: string, states: States, set: unknown = settings, around: Extra = hass) => page.evaluate(async ({ tag, states, settings, hass }) => {
    await window.mount(tag, {}, states, { ...hass, settings });
    const root = document.body.firstElementChild?.shadowRoot;
    if (!root) throw new Error('Nothing drawn for ' + tag);
    return {
      text: root.textContent?.replace(/\s+/g, ' ') ?? '',
      drawn: root.innerHTML.replace(/<style>[\s\S]*?<\/style>/g, '').trim().length,
      floors: Array.from(root.querySelectorAll('[data-floor]'), (el) => el.getAttribute('data-floor')!),
      labels: Array.from(root.querySelectorAll('.rchip .n'), (el) => el.textContent?.trim() ?? ''),
      calls: window.calls,
    };
  }, { tag: tag + '-card', states, settings: set, hass: around });

  const withoutPlan = structuredClone(settings) as Settings;
  delete withoutPlan.plan;
  for (const device of withoutPlan.devices ?? []) if (device.kind === 'door') delete device.opening;
  for (const card of CARDS) {
    const cases = [
      ['', states, settings, hass], [' with nothing in Home Assistant', {}, settings, hass], [' without a floor plan', states, withoutPlan, hass],
      [' with its areas deleted', states, settings, { ...hass, areas: {} }],
    ] as const;
    for (const [what, given, set, around] of cases) {
      const { text, drawn, calls } = await draw(card, given, set, around);
      assert.ok(drawn, `${card}${what} is empty`);
      assert.doesNotMatch(text, /Card error|undefined|NaN|\[object/, card + what);
      assert.deepEqual([calls, errors], [[], []], card + what);
    }
  }
  // Somebody saves other settings while a card is open, or away in another view: nothing of the home before may stay on the
  // screen.
  const other = readSettings(name === 'example' ? 'studio' : 'example');
  for (const card of CARDS) {
    const [fresh, changed, back] = await page.evaluate(async ({ tag, states, settings, other, hass }) => {
      const html = () => document.body.firstElementChild!.shadowRoot!.innerHTML.replace(/<style>[\s\S]*?<\/style>/g, '').split(/(?=<)/);
      await window.mount(tag, {}, states, { ...hass, settings });
      const fresh = html();
      await window.mount(tag, {}, states, { settings: other });
      window.settings = settings;
      window.testCard().card.hass = window.makeHass(states, hass);
      const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
      /** What it shows once it looks like the fresh one, or after three seconds: on a slow computer it needs a while to settle. */
      const settled = async () => {
        await wait(80);
        for (let n = 0; n < 60 && html().join('') !== fresh.join(''); n++) await wait(50);
        return html();
      };
      const changed = await settled();
      await window.mount(tag, {}, states, { settings: other });
      const { card } = window.testCard();
      card.remove();
      window.settings = settings;
      const second = document.createElement(tag) as typeof card;
      second.setConfig({});
      second.hass = window.makeHass(states, hass);
      await wait(80);
      document.body.append(card);
      card.hass = second.hass;
      return [fresh, changed, await settled()];
    }, { tag: card + '-card', states, settings, other, hass });
    for (const [when, now] of [['open', changed!], ['away', back!]] as const) {
      const at = fresh!.findIndex((part, i) => part !== now[i]);
      assert.ok(at < 0 && now.length === fresh!.length, `${card}, ${when} meanwhile, keeps something of another home:\n  fresh: ${fresh![at]?.slice(0, 160)}\n  now:   ${now[at]?.slice(0, 160)}`);
    }
  }
  assert.deepEqual(errors, []);
  // Every floor shows its rooms by their names, and every device with a place its badge.
  if (home.floors.length) {
    await draw('floorplan-panel', states);
    for (const floor of home.floors) {
      if (home.floors.length > 1) await page.locator(`[data-floor="${floor.id}"]`).click();
      const labels = await page.locator('.rchip .n').allTextContents();
      for (const room of floor.rooms) assert.ok(labels.some((label) => label.includes(room.name)), `${room.name} is not on ${floor.name}`);
      // A TV has the menu for films, a door is drawn where it is in the wall, and people move about.
      const placed = home.devices.filter((d) => d.at && !['tv', 'door', 'person'].includes(d.kind) && !(d.kind === 'cover' && d.line) && floor.rooms.some(({ id }) => id === d.room?.id));
      for (const { id } of placed) assert.equal(await page.locator(`#bd-${id},#spk-${id}`).count(), 1, `${id} is not on ${floor.name}`);
    }
    // A battery that is low leads to Home health, whatever else the home has.
    await draw('floorplan-panel', { ...states, 'sensor.test_battery': { state: '12', attributes: { device_class: 'battery', friendly_name: 'Test battery' } } });
    if (home.pages.health) {
      await page.locator('#alc').click({ timeout: 3000 });
      await page.locator('dialog[open] home-health-card .row').filter({ hasText: 'Test battery' }).waitFor({ timeout: 3000 });
    }
  }
  assert.deepEqual(errors, []);
  console.log(`${name}: ${CARDS.length} cards, ${home.floors.length} floor(s), ${home.devices.length} devices (${devicesOf(home, 'vacuum').length} robots) drawn`);
} finally {
  await browser.close();
}
