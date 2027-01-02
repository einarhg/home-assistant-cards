// The home's buttons and the player in the side panel of the Home Map.
import assert from 'node:assert/strict';
import { leaveHolding, setState, singleTap } from './common.mts';
import type { Behavior } from './common.mts';

export const mapActions: Behavior[] = [
  {
    name: 'a room that is being dimmed on the plan stays as it is when the map leaves the page', scenario: 'lights',
    async check(page) {
      // All at once: on a busy computer a mouse that waits before it moves would be a long press.
      const held = await page.locator('.rchip', { hasText: 'Living room' }).evaluate((room) => {
        const { card } = window.testCard(), { x, y } = room.getBoundingClientRect();
        const finger = (type: string, to: number, on: EventTarget = room) => on.dispatchEvent(new PointerEvent(type, {
          bubbles: true, composed: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: x + to, clientY: y + 10,
        }));
        finger('pointerdown', 10);
        finger('pointermove', 40);
        finger('pointermove', 60);
        const held = !!card.shadowRoot!.querySelector('.rchip.held');
        card.remove();
        finger('pointermove', 120, window);
        finger('pointerup', 120, window);
        return held;
      });
      assert.ok(held, 'the room was being dimmed');
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  {
    name: 'a card that leaves the page while its volume is held still shows what plays when it is back', scenario: 'day-busy',
    async check(page) {
      await leaveHolding(page, '.pl-v', 'away');
      await page.evaluate(() => {
        const { card } = window.testCard(), { hass } = card;
        card.hass = { ...hass, states: Object.fromEntries(Object.entries(hass.states).map(([id, state]) =>
          [id, id.startsWith('media_player.') && state ? { ...state, attributes: { ...state.attributes, media_title: 'Another Song' } } : state])) };
      });
      await page.locator('.pl-t', { hasText: 'Another Song' }).first().waitFor();
    },
  },
  {
    name: 'a tap on the badge of a metered heater slides in its room, and the screen stays where it is', scenario: 'heater-heating',
    async check(page) {
      const badge = page.locator('[data-heater]'), sheet = page.locator('#sheet');
      for (const [width, height] of [[1400, 900], [667, 375], [390, 844]] as const) {
        await page.setViewportSize({ width, height });
        if (await sheet.evaluate((el) => el.matches('.open'))) await page.keyboard.press('Escape');
        await page.waitForFunction(() => {
          const el = window.testCard().root.getElementById('sheet')!;
          return !el.matches('.open') && !el.getAnimations().length;
        });
        const farthest = await badge.evaluate(async (el) => {
          const root = el.getRootNode() as ShadowRoot;
          el.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
          let left = 0;
          for (let frame = 0; frame < 30; frame++) {
            left = Math.max(left, ...[root.host, ...root.querySelectorAll('*')].map(({ scrollLeft }) => scrollLeft));
            await new Promise(requestAnimationFrame);
          }
          return left;
        });
        assert.equal(farthest, 0, `at ${width} pixels`);
        assert.ok(await page.locator('.meter[open]').count(), 'its readings are open');
      }
    },
  },
  {
    name: 'a heater that draws a little more has the map drawn only while its readings show, and its badge knows at once', scenario: 'heater-keeping',
    async check(page) {
      const draw = (watts: string, phase?: string) => page.evaluate(([watts, phase]) => {
        const { card, root } = window.testCard(), counted = card as typeof card & { render(): unknown };
        let times = 0;
        counted.render = () => {
          times++;
          return Object.getPrototypeOf(counted).render.call(counted);
        };
        const id = 'sensor.demo_hot_tub_power', says = 'input_select.demo_hot_tub_state', states = { ...card.hass.states }, now = new Date().toISOString();
        states[id] = { ...states[id]!, state: watts!, last_updated: now, last_reported: now };
        if (phase) states[says] = { ...states[says]!, state: phase };
        card.hass = { ...card.hass, states };
        return { times, name: root.getElementById('bd-hot-tub')!.getAttribute('aria-label')!, big: root.querySelector('.meter .big')?.textContent };
      }, [watts, phase]);
      const open = await draw('41');
      assert.ok(open.times && open.big?.includes('41'), JSON.stringify(open));
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !window.testCard().root.querySelector('.sheet.open'));
      await draw('42');
      const { times, name } = await draw('43');
      assert.equal(times, 0);
      assert.match(name, /43 W/);
      const heating = await draw('2140', 'Heating up');
      assert.ok(heating.times);
      assert.match(heating.name, /heating.*2\.14 kW/i);
    },
  },
  {
    name: 'the badge of a metered heater says what it is doing, whole on a phone and still in its own narrow room', scenario: 'heater-keeping',
    async check(page) {
      await page.keyboard.press('Escape');
      const badge = page.locator('#bd-hot-tub'), caption = badge.locator('.lbl');
      assert.match(await badge.getAttribute('aria-label') ?? '', /40 W/, 'how much it draws is in its name');
      assert.doesNotMatch(await caption.textContent() ?? '', /W$/);
      for (const [width, height] of [[1280, 800], [390, 844]] as const) {
        await page.setViewportSize({ width, height });
        // It stays where the tub is, and its words end on the screen, once the card has its layout for this size.
        await page.waitForFunction((wide) => {
          const { root } = window.testCard(), own = root.getElementById('bd-hot-tub')!, { left, right } = own.querySelector('.lbl')!.getBoundingClientRect();
          return root.host.clientWidth === wide && root.host.matches('.isport') === wide < 600 && getComputedStyle(own).translate === 'none' && left >= 0 && right <= wide;
        }, width);
      }
    },
  },
  {
    name: 'what a hot tub was doing is above its draw, for the same hours', scenario: 'heater-in-use',
    async check(page) {
      const doing = page.locator('.meter .track.parts');
      for (const [width, height] of [[1280, 800], [390, 844]] as const) {
        await page.setViewportSize({ width, height });
        // Both at the same moment: the card changes its layout some time after the screen has.
        const [above, below] = await page.locator('.meter .track').evaluateAll((all) => all.map((el) => {
          const { x, width: wide, top, bottom } = el.getBoundingClientRect();
          return { place: [x, wide], top, bottom };
        }));
        assert.deepEqual(above!.place, below!.place);
        assert.ok(above!.bottom < below!.top);
      }
      assert.equal(await page.locator('.meter [data-periodheat]').count(), 2, 'one choice of hours for both');
      const parts = () => doing.locator('i').evaluateAll((all) => all.map((el) => [el.getAttribute('title'), Math.round(parseFloat((el as HTMLElement).style.width))] as const));
      assert.deepEqual((await parts()).map(([, wide]) => wide), [89, 11]);
      const words = page.locator('.meter .key');
      assert.match(await words.textContent() ?? '', /38°.*5 h 20 min.*40 min/);
      await page.locator('[data-periodheat="24"]').click();
      await page.locator('[data-periodheat="24"][aria-pressed=true]').waitFor();
      const day = await parts();
      assert.deepEqual(day.map(([, wide]) => wide), [75, 22, 3], 'before that it was heating up');
      assert.equal(await doing.getAttribute('aria-label'), day.map(([title]) => title).join(', '), 'a reader hears each with its times');
      // Delete the completed entries without touching the current phase.
      await page.evaluate(() => {
        const { hass } = window.testCard().card, ask = hass.callWS;
        hass.callWS = msg => msg.domain === 'calendar' ? Promise.resolve({ response: { 'calendar.demo_hot_tub': { events: [] } } }) : ask(msg);
      });
      const summary = page.locator('.meter > summary');
      await summary.click();
      await summary.click();
      await doing.locator('.gap').waitFor();
      assert.deepEqual((await parts()).map(([, wide]) => wide), [97, 3]);
    },
  },
  {
    name: 'the laundry leads to its washer, and opens itself when it has a lock too or the home has no Chores', scenario: 'now',
    async check(page) {
      const lock = { id: 'laundry-lock', kind: 'lock', name: 'Laundry lock', room: 'laundry', entity: 'lock.laundry' };
      const laundry = page.locator('.rchip', { hasText: 'Laundry' }).first(), sheet = page.locator('#sheet.open');
      await laundry.click();
      await page.locator('.head [data-tab=chores][aria-current]').waitFor();
      assert.equal(await sheet.count(), 0);
      await page.locator('.head [data-tab=home]').click();
      await page.evaluate((lock) => window.changeHome({ devices: [...(window.settings as { devices: unknown[] }).devices, lock] }), lock);
      await laundry.click();
      assert.ok((await sheet.innerText()).includes('Laundry lock'));
      await page.locator('#sheet [data-act=close]').click();
      // In Chores it still shows the washer: the robot doesn't clean there.
      await page.locator('.head [data-tab=chores]').click();
      await laundry.click();
      assert.equal(await page.locator('.toast.on').count(), 0);
      await page.locator('.head [data-tab=home]').click();
      await page.evaluate((id) => window.changeHome({
        'home.tabs': ['home', 'lights'], devices: (window.settings as { devices: { id: string }[] }).devices.filter((one) => one.id !== id),
      }), lock.id);
      await laundry.click();
      await sheet.waitFor();
      assert.deepEqual(await page.evaluate(() => [window.calls, window.events]), [[], []]);
    },
  },
  {
    name: 'keyboard focus follows the room sheet and returns to the map', scenario: 'now',
    async check(page) {
      await page.setViewportSize({ width: 360, height: 740 });
      await page.locator('.compact.isport').first().waitFor();
      const room = page.locator('.rchip', { hasText: 'Living room' }).first();
      // After a mouse too: Firefox then says of no key press that its focus shows.
      await room.click();
      await page.locator('#sheet [data-act=close]:focus').waitFor();
      await page.keyboard.press('Escape');
      await room.press('Enter');
      await page.locator('#sheet [data-act=close]:focus').waitFor();
      assert.equal(await page.locator('#plan [tabindex="0"]').count(), 0);
      await page.keyboard.press('Escape');
      assert.ok(await room.evaluate((el) => el.matches(':focus')));
    },
  },
  {
    name: 'an unavailable curtain cannot be toggled from the plan', scenario: 'now',
    async check(page) {
      await setState(page, 'cover.demo_curtain', 'unavailable');
      const cloth = page.locator('#ct-curtain-1 .fold').first();
      assert.equal(await cloth.getAttribute('d'), null);
      await cloth.dispatchEvent('click');
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  {
    name: 'one Lights tab opens by itself and tracks other rooms without drawn lamps', scenario: 'now',
    async check(page) {
      await page.evaluate(() => window.changeHome({
        'home.tabs': ['lights'], 'plan.floors.0.rooms.kitchen.lamps': [], 'plan.floors.0.rooms.living.lamps': [],
      }));
      assert.equal(await page.locator('[data-tab]').count(), 0);
      await page.locator('[data-overlay=lights]').click();
      await page.locator('#overlay.moving').waitFor({ state: 'detached' });
      const kitchen = page.locator('#lights-rooms .lvb', { hasText: 'Kitchen' }).first();
      await page.evaluate(() => {
        const { card } = window.testCard(), h = card.hass;
        card.hass = { ...h, states: { ...h.states, 'light.demo_kitchen': { state: 'on', attributes: { brightness: 173 } } } };
      });
      assert.equal(await kitchen.locator('.lvb-v').textContent(), '68%');
      await page.evaluate(() => {
        const { card } = window.testCard(), h = card.hass;
        card.hass = { ...h, states: { ...h.states,
          'light.demo_kitchen': { state: 'on', attributes: { entity_id: ['light.group'] } },
          'light.group': { state: 'on', attributes: { entity_id: ['light.bulb'] } },
          'light.bulb': { state: 'on', attributes: { brightness: 51 } },
        } };
      });
      assert.equal(await kitchen.locator('.lvb-v').textContent(), '20%');
      await page.evaluate(() => {
        const { card } = window.testCard(), h = card.hass;
        card.hass = { ...h, states: { ...h.states, 'light.bulb': { state: 'on', attributes: { brightness: 102 } } } };
      });
      assert.equal(await kitchen.locator('.lvb-v').textContent(), '40%');
    },
  },
  {
    name: 'the map can select a room and a lamp with the keyboard', scenario: 'now',
    async check(page) {
      await page.locator('.head [data-tab=lights]').click();
      const room = page.locator('.rchip', { hasText: 'Kitchen' });
      assert.equal(await room.getAttribute('tabindex'), '0');
      await room.press('Enter');
      const lamp = page.locator('.fx:visible').first();
      assert.equal(await lamp.getAttribute('role'), 'button');
      await lamp.press('Space');
      assert.match((await page.evaluate(() => window.calls))[0]!, /^light\./);
    },
  },
  {
    name: 'one script can have buttons on both screens with independent confirmation', scenario: 'now',
    async check(page) {
      await page.evaluate(() => {
        const run = 'script.demo_goodnight';
        return window.changeHome({ actions: [
          { run, name: 'Direct', show: ['room-panel'] }, { run, name: 'First', confirm: true }, { run, name: 'Second', confirm: true },
        ] });
      });
      const buttons = page.locator('button[data-action]');
      for (const index of [0, 1]) {
        await buttons.nth(index).click();
        assert.deepEqual(await page.evaluate(() => window.calls), []);
      }
      await buttons.nth(1).click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['script.turn_on {"entity_id":"script.demo_goodnight"}']);
    },
  },
  singleTap('[data-action="script.demo_goodnight"]', 'Goodnight', 'script.turn_on {"entity_id":"script.demo_goodnight"}', 'now'),
  singleTap('[data-action="script.demo_open_downstairs_door"]', 'Downstairs', 'script.turn_on {"entity_id":"script.demo_open_downstairs_door"}', 'now'),
  // It runs there, so a tap stops it.
  singleTap('[data-action="script.demo_open_downstairs_door"]', 'Downstairs', 'script.turn_off {"entity_id":"script.demo_open_downstairs_door"}', 'day-busy'),
  {
    name: 'a pending or rejected script produces no success toast', scenario: 'now',
    async check(page) {
      const result = await page.evaluate(async () => {
        const { card, root } = window.testCard();
        const visible = () => !!root.querySelector('.toast.on');
        let reject: ((reason: Error) => void) | undefined;
        card.hass.callService = () => new Promise<void>((_, fail) => { reject = fail; });
        window.testElement(root, '[data-action="script.demo_goodnight"]', HTMLButtonElement).click();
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
    name: 'the speaker that plays shows, also when it isn’t the main one', scenario: 'townhouse',
    async check(page) {
      const name = page.locator('#rc-mu .pl-k');
      assert.match(await name.textContent() ?? '', /Kitchen/);
      await setState(page, 'media_player.kitchen', 'idle');
      await setState(page, 'media_player.bedroom', 'playing');
      assert.match(await name.textContent() ?? '', /Now playing · Bedroom/);
      await page.locator('#rc-mu [data-pl=pp]').click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['media_player.media_play_pause {"entity_id":"media_player.bedroom"}']);
    },
  },
];
