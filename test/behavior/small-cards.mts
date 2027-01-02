// The small cards. Much of what they do is shared with other cards, and is checked here because a small card has little else.
import assert from 'node:assert/strict';
import type { States } from '../harness.ts';
import { overPhone, setState } from './common.mts';
import type { Behavior } from './common.mts';
import { W } from '../states.mts';

export const smallCards: Behavior[] = [
  {
    name: 'the library clears search text when the viewer changes on the same connection', scenario: 'music-playing',
    async check(page) {
      await page.locator('[data-pl=lib]').first().click();
      const library = page.locator('home-music-library');
      await library.locator('[data-t=search]').click();
      await library.locator('#q').fill('previous search');
      await library.evaluate(browser => {
        if (!('hass' in browser) || !browser.hass || typeof browser.hass !== 'object') throw new Error('Missing library host');
        browser.hass = { ...browser.hass, user: { id: 'another' } };
      });
      await library.locator('[data-t=search]').click();
      assert.equal(await library.locator('#q').inputValue(), '');
    },
  },
  {
    name: 'the music library fills a phone between its camera and its home bar', scenario: 'music-playing',
    async check(page) {
      await page.locator('[data-pl=lib]').first().click();
      await overPhone(page, 'home-music-library');
    },
  },
  {
    name: 'Escape closes the music library, also from its search box', scenario: 'music-playing',
    async check(page) {
      // Without limits of their own: on a slow machine the library's first clicks take seconds.
      await page.locator('[data-pl=lib]').first().click();
      const library = page.locator('home-music-library');
      await library.locator('[data-t=search]').click();
      await library.locator('#q').fill('jazz');
      await page.keyboard.press('Escape');
      await library.waitFor({ state: 'detached' });
    },
  },
  {
    name: 'a tab of the library opens, also right after somebody typed in its search box', scenario: 'music-playing',
    async check(page) {
      await page.evaluate(() => {
        const { card } = window.testCard();
        const found = (title: string) => ({ title, media_class: 'album', media_content_id: title, media_content_type: 'music', can_play: true, can_expand: true });
        const answers = (id: string | undefined) => (id ? { children: [found(`One of the ${id}`)] } : { response: { result: [found('What was typed')] } });
        // Later than the search would have begun.
        card.hass = { ...card.hass, callWS: ({ media_content_id: id }) => new Promise((answer) => { setTimeout(() => answer(answers(id)), 700); }) };
      });
      await page.locator('[data-pl=lib]').first().click();
      const library = page.locator('home-music-library');
      await library.locator('[data-t=search]').click();
      await library.locator('#q').fill('jazz');
      await library.locator('[data-t=albums]').click();
      await library.locator('.tname', { hasText: 'One of the albums' }).waitFor();
    },
  },
  {
    name: 'a room’s tile is a button for the keyboard too', scenario: 'rooms-now',
    async check(page) {
      await page.locator('[data-id=kitchen]').focus();
      for (const key of ['Enter', 'Space', 'ArrowDown']) await page.keyboard.press(key);
      const calls = await page.evaluate(() => window.calls);
      assert.equal(calls.length, 2, calls.join());
      for (const call of calls) assert.match(call, /^light\.turn_o(?:n|ff) .*demo_kitchen/);
    },
  },
  {
    name: 'a washer’s button that was never pressed looks like one that works, and one that is away doesn’t', scenario: 'washer-ready',
    async check(page) {
      const button = page.locator('[data-act=start]');
      for (const [state, looks] of [['unknown', '1'], ['unavailable', '0.45']] as const) {
        await setState(page, `button.${W}start`, state);
        assert.equal(await button.evaluate((el) => getComputedStyle(el).opacity), looks, state);
      }
    },
  },
  {
    name: 'a room’s tile stays the same one while its light changes, so its focus and its glow go on. Another home gets new ones', scenario: 'rooms-now',
    async check(page) {
      const result = await page.evaluate(async () => {
        const { card, root } = window.testCard();
        const room = 'kitchen';
        const tile = window.testElement(root, `[data-id="${room}"]`, HTMLElement), shine = window.testElement(tile, '.shine', SVGElement);
        const [glow] = shine.getAnimations();
        tile.focus();
        const { hass } = card;
        const lights = Object.keys(hass.states).filter((id) => id.startsWith('light.'));
        const blue = (id: string) => ({ ...hass.states[id]!, attributes: { ...hass.states[id]!.attributes, rgb_color: [1, 2, 3] } });
        card.hass = { ...hass, states: { ...hass.states, ...Object.fromEntries(lights.map((id) => [id, blue(id)])) } };
        const same = [shine.getAttribute('fill'), tile.style.getPropertyValue('--g'), root.activeElement === tile, !!glow && shine.getAnimations()[0] === glow];
        await window.changeHome({ 'rooms.kitchen.name': 'Scullery' });
        return [...same, tile.isConnected, root.querySelector(`[data-id="${room}"] .rn`)?.textContent];
      });
      assert.deepEqual(result, ['rgb(1,2,3)', 'rgb(1,2,3)', true, true, false, 'Scullery']);
    },
  },
  {
    name: 'the clothes in a washer go on turning while the time that is left changes', scenario: 'washer-running',
    async check(page) {
      const result = await page.evaluate((id) => {
        const { card, root } = window.testCard();
        const turning = () => window.testElement(root, '.drum.on', SVGElement).getAnimations()[0];
        const [before, { hass }] = [turning(), card];
        card.hass = { ...hass, states: { ...hass.states, [id]: { ...hass.states[id]!, state: '0.5' } } };
        return [!!before && turning() === before, root.querySelector('.sub')?.textContent];
      }, `sensor.${W}remaining_program_time`);
      assert.deepEqual(result, [true, 'Cotton · 30 min left']);
    },
  },
  {
    name: 'the volume follows its player again after somebody has moved it with the keys', scenario: 'music-playing',
    async check(page) {
      const result = await page.evaluate(() => {
        const { card, root } = window.testCard();
        const slider = window.testElement(root, '.pl-v', HTMLInputElement);
        const shown = () => [slider.value, slider.style.getPropertyValue('--p')].join(' ');
        slider.value = '80';
        for (const type of ['input', 'change']) slider.dispatchEvent(new Event(type, { bubbles: true }));
        const moved = shown();
        // The player is as loud as before, and its next song starts.
        const { hass } = card, id = 'media_player.demo_lounge_audio', player = hass.states[id]!;
        card.hass = { ...hass, states: { ...hass.states, [id]: { ...player, attributes: { ...player.attributes, media_title: 'Next' } } } };
        return [moved, shown(), root.contains(slider)];
      });
      assert.deepEqual(result, ['80 80%', '35 35%', true]);
    },
  },
  {
    name: 'a drag on a dial that is broken off leaves the dial as it was, and the card draws on', scenario: 'climate-now',
    async check(page) {
      const result = await page.evaluate(() => {
        const { card, root } = window.testCard();
        const ring = window.testElement(root, '.hit', SVGPathElement);
        const shown = () => {
          const svg = root.querySelector('.cell svg')!;
          return [...['cx', 'cy', 'r'].map((name) => svg.querySelector('.mk')!.getAttribute(name)), svg.querySelector('.tg')!.textContent].join(' ');
        };
        const fire = (type: string, part: number) => {
          const { x, y } = ring.getPointAtLength(part * ring.getTotalLength()).matrixTransform(ring.getScreenCTM()!);
          ring.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 1, clientX: x, clientY: y }));
        };
        const before = shown();
        fire('pointerdown', 0.5);
        fire('pointermove', 0.9);
        const held = shown();
        fire('pointercancel', 0.9);
        const after = shown();
        const { hass } = card, id = ring.dataset.e!, thermostat = hass.states[id]!;
        card.hass = { ...hass, states: { ...hass.states, [id]: { ...thermostat, attributes: { ...thermostat.attributes, temperature: 18 } } } };
        return { moved: held !== before, back: after === before, next: root.querySelector('.tg')?.textContent, calls: window.calls };
      });
      assert.deepEqual(result, { moved: true, back: true, next: 'target 18.0°', calls: [] });
    },
  },
  {
    name: 'press feedback is immediate, does not stack, and never sends a command on pointerdown',
    scenario: 'vacuum-docked',
    async check(page) {
      const result = await page.evaluate(() => {
        const { root } = window.testCard();
        const button = window.testElement(root, '.go', HTMLButtonElement);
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
    name: 'a card whose home changes updates the lock target without duplicating listeners',
    scenario: 'hero-night',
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
      await page.locator('.chips button[data-act="lock"]').click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['lock.lock {"entity_id":"lock.replacement"}']);
    },
  },
  {
    name: 'the clouds drift on when the sun moves and when a lamp goes on', scenario: 'hero-cloudy',
    async check(page) {
      const { before, after, moved, lit } = await page.evaluate(async () => {
        const { card, root } = window.testCard();
        const drift = () => window.testElement(root, '.bg g[style*=drift]', SVGElement).getAnimations()[0]!;
        const sun = () => window.testElement(root, '.bg circle[fill="url(#sunGlow)"]', SVGElement).getAttribute('cx');
        const windows = () => window.testElement(root, '.bg rect[x="70"]', SVGElement).getAttribute('fill');
        const [was, dark] = [sun(), windows()];
        drift().currentTime = 500_000;
        await drift().ready;
        const before = Number(drift().currentTime);
        const { states } = card.hass;
        const off = Object.fromEntries(Object.entries(states).map(([id, one]) => [id, id.startsWith('light.') ? { ...one!, state: 'off' } : one]));
        card.hass = { ...card.hass, states: { ...off, 'sun.sun': { state: 'above_horizon', attributes: { elevation: 12, azimuth: 230 } } } };
        return { before, after: Number(drift().currentTime), moved: sun() !== was, lit: windows() !== dark };
      });
      assert.deepEqual([moved, lit], [true, true], 'the picture is another one');
      assert.ok(after >= before && after < before + 2000, `from ${before} to ${after}`);
    },
  },
  {
    name: 'a sky has its clouds at once, apart from each other, and they stay where they are when the weather brings more', scenario: 'hero-cloudy',
    async check(page) {
      const weather = (state: string) => setState(page, 'weather.demo_forecast_home', state);
      /** Where the middle of each cloud begins, from 0 at the left edge of the banner to 1 at the right one. */
      const clouds = () => page.evaluate(() => {
        const { root } = window.testCard();
        const sky = window.testElement(root, '.bg', SVGElement).getBoundingClientRect();
        return [...root.querySelectorAll('.bg g[style*=drift]')].map((cloud) => {
          const drift = cloud.getAnimations()[0]!;
          drift.pause();
          drift.currentTime = 0;
          const { x, width } = cloud.getBoundingClientRect();
          return (x + width / 2 - sky.x) / sky.width;
        });
      });
      for (const [state, count] of [['partlycloudy', 2], ['cloudy', 4], ['snowy', 5], ['pouring', 6]] as const) {
        await weather('sunny');
        assert.deepEqual(await clouds(), []);
        await weather(state);
        const seen = await clouds();
        assert.equal(seen.length, count, state);
        assert.ok(seen.filter((x) => x > 0 && x < 1).length >= Math.min(count, 4), `${state}: ${seen}`);
        const apart = seen.toSorted((a, b) => a - b).map((x, i, all) => x - (all[i - 1] ?? -1));
        assert.ok(Math.min(...apart) > 0.08, `${state}: ${seen}`);
      }
      await weather('partlycloudy');
      const before = await clouds();
      await weather('rainy');
      const after = await clouds();
      for (const [i, x] of before.entries()) assert.ok(Math.abs(after[i]! - x) < 0.001, `from ${before} to ${after}`);
    },
  },
  {
    name: 'the temperature outside is the forecast’s while the home’s own sensor is silent, and says so', scenario: 'hero-night',
    async check(page) {
      const report = (age: number) => page.evaluate((age) => {
        const { card, root } = window.testCard();
        const h = card.hass, id = 'sensor.demo_balcony_air_temperature', weather = 'weather.demo_forecast_home';
        card.hass = { ...h, states: {
          ...h.states, [id]: { ...h.states[id]!, state: '-2', last_reported: new Date(Date.now() - age).toISOString() },
          [weather]: { ...h.states[weather]!, attributes: { ...h.states[weather]!.attributes, temperature: 4 } },
        } };
        return window.testElement(root, '.temp', HTMLElement).innerText;
      }, age);
      const [old, fresh] = [await report(7 * 3600000), await report(0)];
      assert.match(old, /4°[\s\S]*forecast/i);
      assert.match(fresh, /-2°/);
      assert.doesNotMatch(fresh, /forecast/i);
    },
  },
  {
    name: 'no tap unlocks the door: the lock opens Home Assistant’s own dialog', scenario: 'hero-day-rain',
    async check(page) {
      await page.locator('.chips button', { hasText: 'Door locked' }).click();
      assert.deepEqual(await page.evaluate(() => [window.calls, window.events]), [[], ['more-info lock.demo_front']]);
    },
  },
  {
    name: 'a lock that is missing, unknown or jammed never shows as locked', scenario: 'hero-offline',
    async check(page) {
      for (const state of [null, 'unknown', 'unavailable', 'jammed']) {
        const chips = await page.evaluate((state) => {
          const states: States = state ? { 'lock.demo_front': { state, attributes: {} } } : {};
          const { card, root } = window.testCard();
          card.hass = window.makeHass(states);
          return Array.from(root.querySelectorAll('.chips > *'), (chip) => chip.textContent ?? '');
        }, state);
        assert.ok(chips.some((text) => /^Door|^Lock/.test(text)), `${state}: ${chips.join()}`);
        assert.doesNotMatch(chips.join(), /Door locked/, String(state));
      }
    },
  },
  {
    name: 'of a range, the end nearest to the finger moves', scenario: 'climate-townhouse',
    async check(page) {
      await page.evaluate(() => {
        const { card } = window.testCard();
        const h = card.hass, id = 'climate.downstairs';
        const attributes = { ...h.states[id]!.attributes, temperature: null, target_temp_low: 66, target_temp_high: 74, hvac_action: 'cooling' };
        card.hass = { ...h, states: { ...h.states, [id]: { state: 'heat_cool', attributes } } };
      });
      const dial = page.locator('.cell', { hasText: 'Living room' });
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
    name: 'without a floor plan the light of each room counts', scenario: 'hero-townhouse',
    async check(page) {
      const lights = page.locator('.chips > *').first();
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
    name: 'a room with lights in no group is on when any of them is, and a tap turns all of them off', scenario: 'rooms-townhouse',
    async check(page) {
      await setState(page, 'light.kitchen_ceiling_1', 'off');
      const tile = page.locator('.rt').filter({ hasText: 'Kitchen' }); // its group is off, and the shelf beside the group is on
      assert.match(await tile.getAttribute('class') ?? '', /\bon\b/);
      await tile.click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['homeassistant.turn_off {"entity_id":["switch.kitchen_shelf"]}']);
    },
  },
  {
    name: 'a private module works at once, and one that fails while a card draws leaves the card as it was without it', scenario: 'washer-ready',
    async check(page) {
      const laundry = () => page.locator('.status').textContent();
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
    name: 'what can’t be drawn is told to Home Assistant once for each card, and it comes back by itself', scenario: 'vacuum-docked',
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
        const failed = () => [root, map.shadowRoot!].map(({ textContent }) => /Card error/.test(textContent ?? ''));
        for (let i = 0; i < 3; i++) card.hass = map.hass = broken();
        const during = failed();
        card.hass = map.hass = { ...hass };
        return { told, during, after: failed() };
      });
      assert.deepEqual([said.during, said.after], [[true, true], [false, false]]);
      const where = said.told.map((text) => /Home cards: (.*) can’t be drawn: odd robot/.exec(text)?.[1]);
      assert.deepEqual(where.sort(), ['fancy-vacuum-card', 'floorplan-panel-card'], 'each once');
    },
  },
  {
    name: 'what the robot’s dock does shows as it goes on, also when only an attribute says so', scenario: 'vacuum-cleaning',
    async check(page) {
      await setState(page, 'sensor.demo_robot_status', 'multitaskstationworking');
      await page.evaluate(() => {
        const { card } = window.testCard();
        const h = card.hass, id = 'vacuum.demo_robot_robot_cleaner', robot = h.states[id]!;
        card.hass = { ...h, states: { ...h.states, [id]: { ...robot, attributes: { ...robot.attributes, 'base_station_working_status-2-18': JSON.stringify({ progress: 87 }) } } } };
      });
      assert.match(await page.locator('.stt').textContent() ?? '', /87%/);
    },
  },
];
