// Security and Energy: tabs that a home picks and fills with its own devices, and the tabs as a whole, of which each can be left out.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { largerText, setState, setStates } from './common.mts';
import type { Behavior } from './common.mts';

const ALL = ['home', 'lights', 'climate', 'chores', 'security', 'energy'];
const tab = (page: Page, name: string) => page.locator(`.panels:visible [data-tab=${name}]`);
const row = (page: Page, text: string) => page.locator('#device-tab .kv').filter({ hasText: text });
/** The badges on the plan that somebody sees and can tap. */
const badges = (page: Page) => page.locator('#plan .bd').evaluateAll((all) => all.filter((el) => getComputedStyle(el).visibility === 'visible' && (el as HTMLElement).offsetWidth).map(({ id }) => id.slice(3)));

export const deviceTabs: Behavior[] = [
  {
    name: 'every tab can be left out, Home too, and with none the plan has no bar', scenario: 'townhouse',
    async check(page) {
      const shown = () => page.locator('.head .panels button').evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.tab));
      assert.deepEqual(await shown(), ALL);
      for (const left of ALL) {
        const tabs = ALL.filter((one) => one !== left);
        await page.evaluate((tabs) => window.changeHome({ 'home.tabs': tabs }), tabs);
        assert.deepEqual(await shown(), tabs);
        assert.equal(await page.locator('.head [aria-current=page]').getAttribute('data-tab'), left === 'home' ? 'lights' : 'home', left);
      }
      await page.evaluate(() => window.changeHome({ 'home.tabs': [] }));
      assert.deepEqual(await shown(), []);
      assert.ok(await page.locator('#plan').isVisible());
      await page.evaluate(() => window.changeHome({ 'home.tabs': null }));
      assert.deepEqual(await shown(), ALL.slice(0, 4), 'a home that picks none has neither Security nor Energy');
    },
  },
  {
    name: 'Security lists what guards the home, what needs a look first, and the plan shows only its badges', scenario: 'townhouse-security',
    async check(page) {
      const rows = await page.locator('#device-tab .kv .k').allInnerTexts();
      assert.deepEqual(rows.map((text) => text.trim()), [
        'House alarm · Pending', 'Smoke detector offline · Landing', 'Side door · Unlocked', 'Living room window · Open', 'Front door · Locked', 'Front door is closed',
        'No smoke detected · Hall', 'No carbon monoxide detected · Garage', 'No gas detected · Kitchen', 'No water leak · Bathroom', 'Garage door · Closed',
      ]);
      const seen = await badges(page);
      assert.ok(['alarm', 'garage-door', 'front-lock', 'living-window', 'smoke-down'].every((id) => seen.includes(id)), seen.join());
      assert.ok(!seen.some((id) => ['mower', 'feeder', 'dishwasher', 'boiler'].includes(id)), seen.join());
      // Unlocking and disarming are up to Home Assistant's own dialogs.
      await row(page, 'House alarm').getByRole('button').click();
      assert.equal(await page.locator('#device-tab').getByRole('button', { name: /unlock|disarm/i }).count(), 0);
      assert.deepEqual(await page.evaluate(() => [window.calls, window.events]), [[], ['more-info alarm_control_panel.house']]);
      await row(page, 'Side door').getByRole('button', { name: 'Side door: Lock' }).click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['lock.lock {"entity_id":"lock.garage_side"}']);
    },
  },
  {
    name: 'Security says in a few counts how what guards the home is, follows it live, and never calls a silent one closed or clear', scenario: 'townhouse-security',
    async check(page) {
      const counts = async () => (await page.locator('.guards li').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());
      assert.deepEqual(await counts(), ['House alarm Pending', 'Locks 1 unlocked, 1 locked', 'Doors and windows 1 open, 2 closed', 'Detectors 1 unavailable, 4 clear']);
      assert.deepEqual(await page.evaluate(() => window.calls), [], 'drawing it sends nothing');
      await setState(page, 'alarm_control_panel.house', 'triggered');
      assert.equal((await counts())[0], 'House alarm Triggered');
      assert.equal(await page.locator('#danger').innerText(), 'House alarm · Triggered');
      // It is over, one lock is silent, and gas is in the kitchen.
      await setStates(page, { 'alarm_control_panel.house': { state: 'armed_night' }, 'lock.front': { state: 'unavailable' }, 'binary_sensor.kitchen_gas': { state: 'on' } });
      assert.deepEqual(await counts(), ['Detectors 1 in alarm, 1 unavailable, 3 clear', 'Locks 1 unlocked, 1 unavailable', 'Doors and windows 1 open, 2 closed', 'House alarm Armed night']);
      assert.equal(await page.locator('#danger').innerText(), 'Gas detected · Kitchen', 'the only gas detector says where it is');
      assert.equal((await page.locator('#device-tab .kv .k').first().innerText()).trim(), 'Gas detected · Kitchen');
      assert.doesNotMatch(await page.locator('#device-tab').innerText(), /secure|safe|all quiet/i);
    },
  },
  {
    name: 'Security without a device counts nothing, and with one its row is enough', scenario: 'energy-empty',
    async check(page) {
      const lock = { id: 'lock', kind: 'lock', name: 'Front door', entity: 'lock.demo_front' };
      for (const devices of [[], [lock]]) {
        await page.evaluate((devices) => window.changeHome({ devices, 'home.tabs': ['home', 'security'] }), devices);
        await tab(page, 'security').click();
        assert.equal(await page.locator('.guards').count(), 0);
        assert.equal(await page.locator('.dt-empty').isVisible(), !devices.length);
        assert.equal(await page.locator('#device-tab .kv').count(), devices.length);
        await tab(page, 'home').click();
      }
    },
  },
  {
    name: 'every button in the lists of Security and Energy says by itself which device it is for', scenario: 'townhouse-security',
    async check(page) {
      const names = () => page.locator('#device-tab').getByRole('button').evaluateAll((all) => all.map((el) => el.getAttribute('aria-label') ?? el.textContent!.trim()));
      const list = await names();
      assert.ok(list.includes('More about Front door') && list.includes('Side door: Lock'), list.join(', '));
      assert.equal(new Set(list).size, list.length, `no two are the same: ${list.join(', ')}`);
      assert.ok(list.includes('More about Smoke detector, Landing') && list.includes('More about Smoke detector, Hall'), 'a room tells two of a name apart');
      await page.getByRole('button', { name: 'More about Smoke detector, Landing' }).click();
      assert.deepEqual(await page.evaluate(() => [window.calls, window.events]), [[], ['more-info binary_sensor.smoke_upstairs']]);
      await tab(page, 'energy').click();
      const energy = await names();
      assert.equal(new Set(energy).size, energy.length, energy.join(', '));
    },
  },
  {
    name: 'Energy says what the home uses and never adds a charger behind its meter, and without a reading it gives no sum', scenario: 'townhouse-energy',
    async check(page) {
      const uses = async () => (await page.locator('.en-use').count() ? (await page.locator('.en-use b').innerText()) : '');
      const rows = async (n = 0) => (await page.locator('.en-list').nth(n).locator('li').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim());
      const note = async () => (await page.locator('.en-note').allInnerTexts()).join();
      assert.deepEqual([await uses(), await rows()], ['4.50 kW', ['Grid Taking 1.10 kW', 'Solar panels 4.20 kW', 'Battery Charging with 800 W']]);
      assert.deepEqual(await rows(1), ['Car charger Part of what the home uses 3.60 kW', 'Boiler 2.10 kW'], 'of the boiler nobody has said where its meter is');
      assert.doesNotMatch(await page.locator('#device-tab').innerText(), /8\.1/);
      assert.equal(await page.locator('.en-flow').getAttribute('aria-label'),
        'Comes from: Solar panels 4.20 kW, Grid 1.10 kW. Goes to: The home 4.50 kW, Battery 800 W.');
      assert.ok(await row(page, 'House · Taking 1.10 kW').isVisible(), 'the devices are listed as before');
      await setState(page, 'sensor.solar_power', 'unavailable');
      assert.deepEqual([await uses(), (await rows())[1], await page.locator('.en-flow').count()], ['', 'Solar panels Not answering', 0]);
      assert.match(await note(), /A reading is missing/);
      await setState(page, 'sensor.solar_power', '4.2');
      await setStates(page, { 'sensor.grid_power': { state: '-650' }, 'sensor.battery_power': { state: '-900' } });
      assert.deepEqual([await uses(), await rows()], ['4.45 kW', ['Grid Giving back 650 W', 'Solar panels 4.20 kW', 'Battery Giving 900 W']]);
      await setStates(page, { 'sensor.grid_power': { state: '0' }, 'sensor.battery_power': { state: '0' } });
      assert.deepEqual([await uses(), await rows()], ['4.20 kW', ['Grid Nothing to or from it', 'Solar panels 4.20 kW', 'Battery Resting']], 'zero is a reading');
      await setStates(page, { 'sensor.grid_power': { state: '-4500' }, 'sensor.battery_power': { state: '800' } });
      assert.equal(await uses(), '');
      assert.match(await note(), /don’t add up/, 'no home uses less than nothing');
      await setState(page, 'sensor.grid_power', '1100');
      await page.evaluate(() => {
        const { card } = window.testCard(), old = card.hass!.states!['sensor.solar_power']!;
        card.hass = { ...card.hass, states: { ...card.hass!.states, 'sensor.solar_power': { ...old, last_updated: '2026-11-01T12:00:00Z' } } } as typeof card.hass;
      });
      assert.deepEqual([await uses(), (await rows())[1]], ['', 'Solar panels No news for too long'], 'the home’s own module knows that power never stands still');
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  {
    name: 'a heater that needs a reset by hand is never switched from Energy: its button leads to its readings', scenario: 'townhouse-energy',
    async check(page) {
      const boiler = row(page, 'Boiler');
      assert.match(await boiler.innerText(), /2\.10 kW/);
      assert.equal(await boiler.getByRole('button').count(), 1);
      await boiler.getByRole('button').click();
      await page.locator('#sheet.open .meter[open]').waitFor();
      assert.deepEqual(await page.evaluate(() => [window.calls, window.events]), [[], []]);
    },
  },
  {
    name: 'an empty tab says what belongs there, and gives an administrator the words for an LLM', scenario: 'energy-empty',
    async check(page) {
      const box = page.locator('#device-tab');
      assert.match(await box.innerText(), /^Nothing is on this tab yet\. It is for meters/);
      const help = box.getByRole('button');
      await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (text: string) => { window.events.push(text); return Promise.resolve(); } } }); });
      await help.click();
      await page.locator('.toast.on', { hasText: 'Copied' }).waitFor();
      // The next check on this page has the browser's own again.
      await page.evaluate(() => { Reflect.deleteProperty(navigator, 'clipboard'); });
      const [text = ''] = await page.evaluate(() => window.events);
      assert.match(text, /docs\/tabs\.md[\s\S]*Energy/);
      await page.evaluate(() => { const { card } = window.testCard(); card.hass = { ...card.hass, user: { is_admin: false }, states: { ...card.hass.states, 'sun.sun': { state: 'above_horizon', attributes: {} } } } as typeof card.hass; });
      assert.equal(await help.count(), 0);
    },
  },
  {
    name: 'a charger is set from its tab: the current in steps, its mode from a list, and the switch with a second tap', scenario: 'townhouse-energy',
    async check(page) {
      const box = page.locator('#device-tab'), calls = () => page.evaluate(() => window.calls.splice(0));
      assert.match(await box.innerText(), /Car charger · Charging[\s\S]*Full at 12:40\sPM/);
      const up = box.getByRole('button', { name: 'Car charger · Limit: Higher' });
      await up.click();
      await up.click();
      assert.equal(await box.locator('output').innerText(), '20 A', 'they add up before Home Assistant answers');
      await box.locator('select[data-set=mode]').selectOption('off_peak');
      assert.deepEqual(await calls(), [
        'number.set_value {"entity_id":"number.car_charger_limit","value":18}', 'number.set_value {"entity_id":"number.car_charger_limit","value":20}',
        'select.select_option {"entity_id":"select.car_charger_mode","option":"off_peak"}',
      ]);
      const power = box.getByRole('switch');
      assert.equal(await power.getAttribute('aria-checked'), 'true');
      await power.click();
      assert.deepEqual(await calls(), [], 'the first tap only asks');
      await power.click();
      assert.deepEqual(await calls(), ['switch.turn_off {"entity_id":"switch.car_charger"}']);
      assert.equal(await power.getAttribute('aria-checked'), 'false');
      // Somebody else switches it on again, and then off between two taps here.
      await setState(page, 'switch.car_charger', 'off');
      await setState(page, 'switch.car_charger', 'on');
      await power.click();
      await setState(page, 'switch.car_charger', 'off');
      assert.equal(await power.getAttribute('data-armed'), null, 'it no longer waits');
      await power.click();
      assert.deepEqual(await calls(), [], 'that was the second tap for “off”: nothing is switched on');
      await setState(page, 'switch.car_charger', 'on');
      await power.click();
      assert.notEqual(await power.getAttribute('data-armed'), null);
      await setState(page, 'switch.car_charger', 'off');
      await setState(page, 'switch.car_charger', 'on');
      assert.equal(await power.getAttribute('data-armed'), null, 'nor when it is back as it was');
      await power.click();
      assert.deepEqual(await calls(), []);
      await setState(page, 'number.car_charger_limit', 'unavailable');
      await up.waitFor({ state: 'detached', timeout: 9000 });
      assert.match(await box.innerText(), /Limit · Offline/);
    },
  },
  {
    name: 'the heart leads to every device of the home over the plan, for everybody, and Escape and its ✕ lead back', scenario: 'townhouse-energy',
    async check(page) {
      const box = page.locator('#overlay.over-devices.open'), heart = page.locator('#alc');
      await page.evaluate(() => { const { card } = window.testCard(); card.hass = { ...card.hass, user: { is_admin: false } } as typeof card.hass; });
      await heart.click();
      assert.equal(await page.locator('[data-status=settings]').count(), 0);
      await page.locator('[data-status=devices]').click();
      await box.waitFor();
      assert.equal(await page.locator('dialog.status').count(), 0, 'the window has closed');
      const names = await box.locator('h3').allTextContents();
      assert.equal(names.at(-1), 'The whole home');
      assert.ok(names.includes('Garage') && names.includes('Landing'), 'rooms of both floors');
      await page.keyboard.press('Escape');
      await box.waitFor({ state: 'detached' });
      await heart.click();
      await page.locator('[data-status=devices]').click();
      await box.getByRole('button', { name: 'Car charger · Limit: Higher' }).click();
      assert.deepEqual(await page.evaluate(() => window.calls.splice(0)), ['number.set_value {"entity_id":"number.car_charger_limit","value":18}']);
      await box.locator('[data-wash]').first().click();
      await box.waitFor({ state: 'detached' });
      assert.ok(await page.locator('.head [data-tab=chores][aria-current]').count(), 'an appliance has its details in Chores');
      await heart.click();
      await page.locator('[data-status=devices]').click();
      await box.locator('[data-overlay=close]').click();
      await box.waitFor({ state: 'detached' });
    },
  },
  {
    name: 'what is wrong shows on Energy too, and in a home without Security', scenario: 'townhouse-energy',
    async check(page) {
      await setState(page, 'alarm_control_panel.house', 'triggered');
      assert.equal(await page.locator('#danger').innerText(), 'House alarm · Triggered');
      await page.evaluate(() => window.changeHome({ 'home.tabs': ['home'] }));
      assert.equal(await page.locator('#danger').innerText(), 'House alarm · Triggered');
      assert.match(await page.locator('#sum1').innerText(), /^House alarm/);
    },
  },
  ...([['en', 1], ['en', 1.5], ['is', 1], ['is', 1.5]] as const).map(([language, scale]): Behavior => ({
    name: `six tabs fit every screen beside the summary: names that don’t fit give way to symbols, and stay for a screen reader (${language}, text × ${scale})`,
    scenario: 'townhouse',
    async check(page) {
      const size = page.viewportSize()!;
      await page.evaluate((language) => window.changeHome({ 'home.language': language }), language);
      if (scale > 1) await largerText(page, scale);
      for (const [width, height] of [[320, 640], [390, 844], [600, 900], [768, 1024], [1024, 768], [1400, 900]] as const) {
        await page.setViewportSize({ width, height });
        // The browser takes in the size a moment later, and the card once it has heard of it.
        await page.waitForFunction((width) => innerWidth === width, width);
        await page.evaluate(() => new Promise<void>((done) => {
          const heard = new ResizeObserver(() => { heard.disconnect(); requestAnimationFrame(() => requestAnimationFrame(() => done())); });
          heard.observe(window.testCard().card);
        }));
        for (const name of ['security', 'chores', 'home']) {
          await tab(page, name).click();
          const where = `${width} pixels, ${name}`;
          const { found, chip, sum } = await page.evaluate(() => {
            const { root } = window.testCard();
            const nav = [...root.querySelectorAll('.panels')].find((one) => one.clientWidth)!;
            const box = (el: Element) => { const { left, right, top, width } = el.getBoundingClientRect(); return { left, right, top: Math.round(top), width: Math.round(width) }; };
            return {
              chip: box(root.querySelector('#alc')!), sum: box(root.querySelector('#sum')!).width,
              found: Array.from(nav.children, (el) => {
                const all = box(el), name = el.querySelector('span')!, text = box(name), sign = text.width <= 1;
                return { name: el.textContent, ...all, open: el.hasAttribute('aria-current'), sign, cut: text.width > all.width + 1 || (!sign && name.scrollWidth > name.clientWidth) };
              }),
            };
          });
          assert.equal(found.length, 6, where);
          assert.equal(new Set(found.map(({ top }) => top)).size, 1, `${where}: they are on more than one line`);
          for (const one of found) {
            assert.ok(one.name && !one.cut && one.left >= 0 && one.right <= width + 1 && one.width >= 43 && !(one.open && one.sign), `${where}: ${JSON.stringify(one)}`);
          }
          assert.ok(chip.right <= width && sum >= 90, `${where}: the button for warnings ends at ${chip.right}, the summary has ${sum}`);
        }
      }
      await page.setViewportSize(size);
    },
  })),
];
