import assert from 'node:assert/strict';
import type { States } from '../harness.ts';
import { overPhone, setState, singleTap } from './common.mts';
import type { Behavior } from './common.mts';

export const overviewPanel: Behavior[] = [
  {
    name: 'the three quick actions sit above room controls even on phones', scenario: 'now',
    async check(page) {
      await page.setViewportSize({width:360,height:740});
      assert.deepEqual(await page.locator('#s-actions button').allTextContents(), ['Goodnight','All off','Open downstairs door']);
      assert.ok((await page.locator('#s-actions').boundingBox())!.y < (await page.locator('#s-rooms').boundingBox())!.y);
    },
  },
  {
    name: 'a newer washer choice cancels the delayed retry', scenario: 'washer-ready',
    async check(page) {
      const temp = page.locator('select[data-sel$=washing_temperature]');
      await temp.selectOption('gc90');
      await temp.selectOption('gc20');
      await page.evaluate(() => {
        const {card} = window.testCard(), h = card.hass;
        const id = Object.keys(h.states).find(id => id.endsWith('washing_temperature'))!;
        card.hass = {...h,states:{...h.states,[id]:{state:'gc20',attributes:{options:['gc20','gc90']}}}};
      });
      const calls = await page.evaluate(() => window.calls.filter(x => x.startsWith('select.')));
      assert.equal(calls.length,1);
      assert.match(calls[0]!, /gc20/);
    },
  },
  {
    name: 'any other button disarms the washer’s Stop', scenario: 'washer-ready',
    async check(page) {
      const stop = page.locator('[data-a=wstop]');
      const start = page.locator('[data-a=wstart]').first();
      await stop.click({ timeout: 2000 });
      assert.ok(await page.locator('[data-a=wstop].arm').isVisible());
      await start.click({ timeout: 2000 });
      assert.equal(await page.locator('[data-a=wstop].arm').count(), 0);
      await stop.click({ timeout: 2000 });
      await page.locator('select[data-sel$=spin_speed]').selectOption('rpm400');
      await stop.click({ timeout: 2000 });
      const pressed = () => page.evaluate(() => window.calls.filter((call) => call.startsWith('button.press')));
      assert.equal((await pressed()).length, 1, 'only Start');
      await stop.click({ timeout: 2000 });
      assert.equal((await pressed()).length, 2, 'two taps in a row still stop it');
    },
  },
  {
    name: 'the music library fills a phone between its camera and its home bar', scenario: 'now',
    async check(page) {
      await page.locator('[data-pl=lib]').first().click({ timeout: 2000 });
      await overPhone(page, 'home-music-library');
    },
  },
  {
    name: 'Escape closes the music library, also from its search box', scenario: 'now',
    async check(page) {
      await page.locator('[data-pl=lib]').first().click({ timeout: 2000 });
      const library = page.locator('home-music-library');
      await library.locator('[data-t=search]').click({ timeout: 2000 });
      await library.locator('#q').fill('jazz');
      await page.keyboard.press('Escape');
      await library.waitFor({ state: 'detached', timeout: 1000 });
    },
  },
  {
    name: 'press feedback is immediate, does not stack, and never sends a command on pointerdown',
    scenario: 'morning-busy',
    async check(page) {
      const result = await page.evaluate(() => {
        const { root } = window.testCard();
        const button = window.testElement(root, '.lockb', HTMLButtonElement);
        const press = (el: Element) => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true }));
        const effects = (el: Element) => el.getAnimations().filter((a) =>
          a.effect instanceof KeyframeEffect && a.effect.getKeyframes().some((k) => k.boxShadow));
        const before = getComputedStyle(button).boxShadow;
        press(button);
        press(button);
        const after = getComputedStyle(button).boxShadow;
        const animations = effects(button);
        animations.forEach((a) => a.finish());
        return [before !== after, animations.length, before === getComputedStyle(button).boxShadow, window.calls];
      });
      assert.deepEqual(result, [true, 1, true, []]);
    },
  },
  {
    name: 'a reconfigured Overview updates the lock target without duplicating listeners',
    scenario: 'morning-busy',
    async check(page) {
      await page.evaluate(async () => {
        const { card } = window.testCard();
        const id = 'lock.replacement';
        const h = card.hass;
        card.hass = { ...h, states: { ...h.states, [id]: { ...h.states['lock.demo_front']!, state: 'unlocked' } } };
        await window.changeHome({ 'devices.6.entity': id });
        card.remove();
        document.body.appendChild(card);
      });
      await page.locator('.lockb[data-a="lock"]').click({ timeout: 3000 });
      assert.deepEqual(await page.evaluate(() => window.calls), ['lock.lock {"entity_id":"lock.replacement"}']);
    },
  },
  {
    name: 'the weather panel and chart drop stale balcony data and recover on a new report',
    scenario: 'morning-busy',
    async check(page) {
      const [old, fresh] = await page.evaluate(() => {
        const { card, root } = window.testCard();
        const id = 'sensor.demo_balcony_air_temperature';
        const weather = 'weather.demo_forecast_home';
        const h = card.hass;
        const reportedWeather = h.states[weather];
        if (!reportedWeather) throw new Error('Missing fake weather state');
        const report = (age: number) => {
          const states = {
            ...h.states,
            [id]: { ...h.states[id], state: '-2', last_reported: new Date(Date.now() - age).toISOString() },
            [weather]: { ...reportedWeather, attributes: { ...reportedWeather.attributes, temperature: 4 } },
          };
          card.hass = { ...h, states };
          return {
            panel: window.testElement(root, '#s-weather .wnow', HTMLElement).innerText,
            legend: window.testElement(root, `#s-history [data-e="${id}"] b`, HTMLElement).textContent ?? '',
          };
        };
        return [report(7 * 3600000), report(0)];
      });
      assert.match(old.panel, /4(?:\.0)?°[\s\S]*forecast/i);
      assert.equal(old.legend, '–');
      assert.match(fresh.panel, /-2(?:\.0)?°/);
      assert.doesNotMatch(fresh.panel, /forecast/i);
      assert.match(fresh.legend, /-2(?:\.0)?°/);
    },
  },
  {
    name: 'a silent outside sensor goes by its own name, and is not mentioned when there is none', scenario: 'offline',
    async check(page) {
      const title = (path: string, value: unknown) => page.evaluate(async ({ path, value }) => {
        await window.changeHome({ [path]: value });
        return window.testCard().root.querySelector('#s-weather .ttl')?.textContent;
      }, { path, value });
      assert.equal(await title('rooms.balcony.name', 'Garden & shed'), 'Weather · Garden & shed not reporting');
      assert.equal(await title('home.outside', null), 'Weather');
    },
  },
  {
    name: 'no tap unlocks the door: the lock opens Home Assistant’s own dialog', scenario: 'morning-busy',
    async check(page) {
      await page.locator('.lockb', { hasText: 'Locked' }).click({ timeout: 3000 });
      await page.locator('.chip', { hasText: 'Door locked' }).click({ timeout: 3000 });
      assert.deepEqual(await page.evaluate(() => [window.calls, window.events]), [[], ['more-info lock.demo_front', 'more-info lock.demo_front']]);
    },
  },
  singleTap('[data-e="script.demo_open_downstairs_door"]', 'Open downstairs door', 'script.turn_on {"entity_id":"script.demo_open_downstairs_door"}'),
  singleTap('[data-e="script.demo_lights_out"]', 'All off', 'script.turn_on {"entity_id":"script.demo_lights_out"}'),
  singleTap('[data-e="script.demo_goodnight"]', 'Goodnight', 'script.turn_off {"entity_id":"script.demo_goodnight"}'), // it runs, so that stops it
  {
    name: 'a pending or rejected script produces no success toast',
    scenario: 'morning-busy',
    async check(page) {
      const result = await page.evaluate(async () => {
        const { card, root } = window.testCard();
        const visible = () => !!root.querySelector('.toast.on');
        let reject: ((reason: Error) => void) | undefined;
        card.hass.callService = () => new Promise<void>((_, fail) => { reject = fail; });
        window.testElement(root, '[data-e="script.demo_lights_out"]', HTMLButtonElement).click();
        await Promise.resolve();
        const pending = visible();
        if (!reject) throw new Error('Service was not called');
        reject(new Error('simulated service failure'));
        await new Promise(requestAnimationFrame);
        return [pending, root.querySelector('.toast.on')?.textContent];
      });
      assert.deepEqual(result, [false, 'Command failed']);
    },
  },
  {
    name: 'missing, unknown and jammed devices never show an all-clear',
    scenario: 'offline',
    async check(page) {
      for (const state of [null, 'unknown', 'unavailable', 'jammed']) {
        const [security, health] = await page.evaluate((state) => {
          const { card, root } = window.testCard();
          const states: States = {};
          const lock = 'lock.demo_front';
          if (state) {
            for (const id of [lock, 'binary_sensor.demo_smoke_detector_smoke', 'binary_sensor.demo_door_sensor_contact']) {
              states[id] = { state: state === 'jammed' && id !== lock ? 'unknown' : state, attributes: {} };
            }
          }
          card.hass = window.makeHass(states);
          return ['#s-security', '#s-health'].map((s) => window.testElement(root, s, HTMLElement).innerText);
        }, state);
        assert.ok(security != null && health != null);
        assert.doesNotMatch(security, /Closed|Clear|Unlock…/i);
        assert.match(security, /Offline\s*Front door/i);
        assert.match(security, /Offline\s*Smoke/i);
        assert.doesNotMatch(health, /secured|No smoke detected/i);
        assert.match(health, state === 'jammed' ? /jammed/i : /lock is offline/i);
        assert.match(health, /Smoke detector offline/i);
      }
    },
  },
  {
    name: 'Home health starts with what needs attention, and an administrator can ignore a finding', scenario: 'health',
    async check(page) {
      assert.equal(await page.locator('nav [aria-pressed=true]').getAttribute('data-filter'), 'attention');
      const lamp = page.locator('.row').filter({ hasText: 'Desk lamp' });
      await page.locator('[data-filter=review]').click();
      await lamp.click({ timeout: 3000 });
      assert.equal(await page.locator('[data-a=ignore]').count(), 0, 'only for administrators');
      const saved = await page.evaluate(async () => {
        const { card, root } = window.testCard();
        const h = card.hass;
        let saved: Record<string, unknown> | undefined;
        card.hass = { ...h, user: { is_admin: true }, callWS: (msg) => {
          if (msg.type === 'lovelace/config') return Promise.resolve({ home_cards: window.settings });
          if (msg.type === 'lovelace/dashboards/list') return Promise.resolve([{ url_path: 'home-cards' }]);
          if (msg.type !== 'lovelace/config/save') return h.callWS(msg);
          const { config } = msg as unknown as { config: { home_cards: Record<string, unknown> } };
          saved = config.home_cards;
          window.settings = saved;
          return Promise.resolve();
        } } as typeof h;
        await new Promise((resolve) => setTimeout(resolve, 50));
        window.testElement(root, '[data-a=ignore]', HTMLButtonElement).click();
        await new Promise((resolve) => setTimeout(resolve, 100));
        return (saved?.home as Record<string, unknown> | undefined)?.ignored_findings;
      });
      assert.deepEqual(saved, ['light.demo_gone']);
      assert.equal(await lamp.count(), 0);
      await page.locator('[data-filter=ignored]').click({ timeout: 3000 });
      assert.equal(await page.locator('[data-a=heed]').textContent({ timeout: 3000 }), 'Stop ignoring'); // the row is still open
    },
  },
  {
    name: 'Home health filters what needs a look, and a finding opens its entity', scenario: 'health',
    async check(page) {
      await page.locator('[data-filter=review]').click({ timeout: 3000 });
      const automation = page.locator('.row').filter({ hasText: 'automation.demo_old_test' });
      await automation.click();
      await page.locator('[data-entity="automation.demo_old_test"]').click();
      assert.deepEqual(await page.evaluate(() => [window.events, window.calls]), [['more-info automation.demo_old_test'], []]);
    },
  },
  {
    name: 'of a range, the end nearest to the finger moves', scenario: 'townhouse',
    async check(page) {
      await page.evaluate(() => {
        const { card } = window.testCard();
        const h = card.hass, id = 'climate.downstairs';
        const attributes = { ...h.states[id]!.attributes, temperature: null, target_temp_low: 66, target_temp_high: 74, hvac_action: 'cooling' };
        card.hass = { ...h, states: { ...h.states, [id]: { state: 'heat_cool', attributes } } };
      });
      const dial = page.locator('.dc', { hasText: 'Living room' });
      assert.equal(await dial.locator('.tg').textContent(), '66.0–74.0°');
      assert.equal(await dial.locator('.mk').count(), 2);
      const high = (await dial.locator('.mk').nth(1).boundingBox())!;
      await page.mouse.move(high.x + high.width / 2, high.y + high.height / 2);
      await page.mouse.down();
      await page.mouse.move(high.x + high.width / 2 + 12, high.y + high.height / 2 + 12, { steps: 3 });
      await page.mouse.up();
      const [call, ...more] = await page.evaluate(() => window.calls);
      assert.match(call!, /^climate\.set_temperature .*"target_temp_low":66,"target_temp_high":7[5-9]/);
      assert.deepEqual(more, []);
    },
  },
  {
    name: 'without a floor plan the light of each room counts', scenario: 'townhouse',
    async check(page) {
      const lights = page.locator('#s-head .chip').first();
      const front = await page.evaluate(() => {
        const { devices } = window.settings as { devices: { opening?: string }[] };
        return devices.findIndex(({ opening }) => opening);
      });
      await page.evaluate((change) => window.changeHome(change), { plan: null, [`devices.${front}.opening`]: null });
      assert.equal(await lights.textContent(), '3 lights on');
      await setState(page, 'light.kids_room', 'off');
      assert.equal(await lights.textContent(), '2 lights on');
    },
  },
  {
    name: 'a room with lights in no group is on when any of them is, and a tap turns all of them off', scenario: 'townhouse',
    async check(page) {
      await setState(page, 'light.kitchen_ceiling_1', 'off');
      const tile = page.locator('.rt').filter({ hasText: 'Kitchen' }); // its group is off, and the shelf beside the group is on
      assert.match(await tile.getAttribute('class') ?? '', /\bon\b/);
      await tile.click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['homeassistant.turn_off {"entity_id":["light.kitchen_all","switch.kitchen_shelf"]}']);
    },
  },
  {
    name: 'the speaker that plays shows, also when it isn’t the main one', scenario: 'townhouse',
    async check(page) {
      const name = page.locator('#s-music .pl-k');
      assert.match(await name.textContent() ?? '', /Kitchen/);
      await setState(page, 'media_player.kitchen', 'idle');
      await setState(page, 'media_player.bedroom', 'playing');
      assert.match(await name.textContent() ?? '', /Now playing · Bedroom/);
      await page.locator('#s-music [data-pl=pp]').click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['media_player.media_play_pause {"entity_id":"media_player.bedroom"}']);
    },
  },
  {
    name: 'a private module works at once, and one that fails while a card draws leaves the card as it was without it', scenario: 'now',
    async check(page) {
      const laundry = () => page.locator('#s-laundry').textContent();
      const usual = await laundry();
      const use = (code: string) => page.evaluate((code) => window.changeHome({ modules: { 'home-connect': code } }), code);
      await use('export default ({ base }) => ({ read: (hass, it) => ({ ...base.read(hass, it), error: true }) });');
      assert.match(await laundry() ?? '', /Error/);
      // What it says in the console is expected here.
      await page.evaluate(() => { console.error = (text: unknown) => window.events.push(String(text)); });
      await use('export default ({ base }) => ({ read: (hass, it) => ({ ...base.read(hass, it), error: it.nothing.there }) });');
      assert.equal(await laundry(), usual);
      const said = await page.evaluate(() => window.events);
      assert.equal(said.length, 1);
      assert.match(said[0]!, /"home-connect" isn't used: .*there/); // each browser in its own words
      assert.doesNotMatch(await page.evaluate(() => window.testCard().root.textContent ?? ''), /Card error/);
    },
  },
  {
    name: 'what can’t be drawn is told to Home Assistant once, the rest stays, and it comes back by itself', scenario: 'now',
    async check(page) {
      const said = await page.evaluate(async () => {
        const told: string[] = [];
        // Home Assistant's page listens like this.
        window.addEventListener('error', (event) => { told.push(event.message); event.preventDefault(); });
        const { card, root } = window.testCard();
        const { hass } = card;
        const broken = () => ({ ...hass, states: { ...hass.states, get 'vacuum.demo_robot_robot_cleaner'(): never { throw new Error('odd robot'); } } });
        const map = document.createElement('floorplan-panel-card') as typeof card;
        map.setConfig({});
        document.body.append(map);
        const text = () => [root.querySelector('#s-vacuum')?.textContent, !!root.querySelector('#s-rooms')?.textContent, /Card error/.test(map.shadowRoot!.textContent ?? '')];
        for (let i = 0; i < 3; i++) card.hass = map.hass = broken();
        const during = text();
        card.hass = map.hass = { ...hass };
        return { told, during, after: text() };
      });
      assert.deepEqual(said.during, ['Error: odd robot', true, true]);
      const where = said.told.map((text) => /Home cards: (.*) can’t be drawn: odd robot/.exec(text)?.[1]);
      assert.deepEqual(where.sort(), ['floorplan-panel-card', 'health on overview-panel-card', 'vacuum on overview-panel-card'], 'each once');
      assert.doesNotMatch(String(said.after[0]), /Error/);
      assert.equal(said.after[2], false);
    },
  },
  {
    name: 'the short report leads to the page with everything', scenario: 'now',
    async check(page) {
      await page.locator('#s-health [data-a=nav]').first().click({ timeout: 3000 });
      assert.deepEqual(await page.evaluate(() => [window.events, window.calls]), [['navigate /overview/health'], []]);
    },
  },
];
