// A tap reaches what it says, and nothing else: also when a button waits for a second tap, when another floor shows, and when two rooms share
// a light or a robot's zone.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { setState } from './common.mts';
import type { Behavior } from './common.mts';

const ROBOT = 'vacuum.demo_robot_robot_cleaner';
const calls = (page: Page) => page.evaluate(() => window.calls.splice(0));
const said = (page: Page) => page.locator('.toast.on').textContent();

/** Gives the home these buttons, each with a second tap. */
const giveButtons = (page: Page, names: readonly string[]) => page.evaluate((names) => window.changeHome({
  actions: names.map((name, i) => ({ run: `script.fictional_${i}`, name: `Open the ${name.toLowerCase()}`, short: name, confirm: true })),
}), names);

/** One robot's rooms as it knows them: the kitchen and the living room are one. */
const SHARED = { 'devices.0.rooms': { kitchen: 11, living: 11, bedroom: 17 }, 'devices.0.map_id': null };

export const rightTargetOnMap: Behavior[] = [
  {
    name: 'a button that waits for a second tap keeps its place, so the same spot confirms it and nothing else', scenario: 'phone',
    async check(page) {
      const size = page.viewportSize()!;
      // The middle and near each edge of all of them, where the row holds two, three or more
      for (const [width, names] of [[320, ['Downstairs', 'Out', 'Garage door']], [360, ['Downstairs', 'Out', 'Garage door']],
        [375, ['Downstairs', 'Pond', 'Goodnight']], [390, ['Terrace', 'Out', 'Downstairs door']]] as const) {
        await page.setViewportSize({ width, height: 812 });
        await giveButtons(page, names);
        const buttons = page.locator('[data-action]');
        assert.equal(await buttons.count(), names.length);
        for (const [i, name] of names.entries()) for (const part of [0.5, 0.08, 0.92]) {
          const button = buttons.nth(i);
          await button.scrollIntoViewIfNeeded();
          const boxes = () => buttons.evaluateAll((all) => (all as HTMLElement[]).map((one) => [one.offsetLeft, one.offsetTop, one.offsetWidth, one.offsetHeight].join()));
          const [before, box] = [await boxes(), (await button.boundingBox())!];
          const tap = () => page.mouse.click(box.x + box.width * part, box.y + box.height / 2);
          await tap();
          assert.equal(await button.innerText(), 'Tap again');
          assert.equal(await button.getAttribute('aria-label'), `Tap again: Open the ${name.toLowerCase()}`);
          assert.equal(await said(page), `Tap again: Open the ${name.toLowerCase()}`);
          assert.deepEqual(await boxes(), before, `${name} moves something at ${width}`);
          assert.deepEqual(await calls(page), []);
          await tap();
          assert.deepEqual(await calls(page), [`script.turn_on {"entity_id":"script.fictional_${i}"}`], `${name} at ${width}`);
          assert.equal(await button.innerText(), name);
        }
      }
      await page.setViewportSize(size);
    },
  },
  {
    name: 'the message about a button that waits leaves the button free, on low and nearly square screens too', scenario: 'phone',
    async check(page) {
      const size = page.viewportSize()!;
      for (const [width, height] of [[320, 568], [375, 667], [375, 726], [390, 844], [690, 741], [1280, 800]] as const) {
        await page.setViewportSize({ width, height });
        await giveButtons(page, ['Goodnight', 'Downstairs', 'Out']);
        for (const i of [0, 1, 2]) {
          const button = page.locator('[data-action]').nth(i);
          await button.click();
          const message = page.locator('.toast.on', { hasText: 'Tap again: ' });
          await message.waitFor({ timeout: 3000 });
          // It slides to its place
          await message.evaluate((el) => Promise.all(el.getAnimations().map((one) => one.finished)));
          const [box, waits] = [(await message.boundingBox())!, (await button.boundingBox())!];
          const apart = box.y + box.height <= waits.y || box.y >= waits.y + waits.height || box.x + box.width <= waits.x || box.x >= waits.x + waits.width;
          assert.ok(apart, `${width} × ${height}: the message lies over button ${i + 1}`);
          assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, `${width} × ${height}: it is off the screen`);
          await button.click();
        }
      }
      await page.setViewportSize(size);
    },
  },
  {
    name: 'whatever else is tapped, a button no longer waits', scenario: 'now',
    async check(page) {
      await page.evaluate(() => window.changeHome({ actions: [
        { run: 'script.door', name: 'Door', confirm: true }, { run: 'script.other', name: 'Other', confirm: true }, { run: 'scene.film', name: 'Film' },
      ] }));
      const [door, other, film] = ['script.door', 'script.other', 'scene.film'].map((run) => page.locator(`[data-action="${run}"]`));
      const elsewhere = [() => other!.click(), () => film!.click(), () => page.locator('.rchip', { hasText: 'Kitchen' }).click(),
        async () => { await page.locator('.head [data-tab=lights]').click(); await page.locator('.head [data-tab=home]').click(); }];
      for (const go of elsewhere) {
        await door!.click();
        await go();
        await page.keyboard.press('Escape');
        if (await page.locator('#sheet.open').count()) await page.locator('#sheet [data-act=close]').click();
        assert.equal(await door!.innerText(), 'Door');
        await calls(page);
        await door!.click();
        assert.deepEqual(await calls(page), [], 'one tap opened it');
        await page.locator('.head [data-tab=lights]').click();
        await page.locator('.head [data-tab=home]').click();
      }
    },
  },
  {
    name: 'on another floor the panel for lights shows a room of that floor, and the last one again on the way back', scenario: 'townhouse',
    async check(page) {
      await page.locator('.head [data-tab=lights]').click();
      await page.locator('.rchip', { hasText: 'Kitchen' }).click();
      const name = page.locator('#lights-room .rh b');
      assert.equal(await name.textContent(), 'Kitchen');
      await page.locator('[data-floor=upper]').click();
      const upstairs = (await name.textContent())!;
      assert.ok((await page.locator('.rchip .n').allTextContents()).includes(upstairs), `${upstairs} isn’t on this floor`);
      await calls(page);
      await page.locator('#lights-room .rh [data-light=switch]').click();
      for (const call of await calls(page)) assert.doesNotMatch(call, /kitchen|living|hall|garage/);
      await page.locator('[data-floor=ground]').click();
      assert.equal(await name.textContent(), 'Kitchen');
      // One of the other floor, in the list of all of them
      await page.locator('[data-overlay=lights]').click();
      await page.locator('#overlay.moving').waitFor({ state: 'detached' });
      await page.locator('#lights-rooms .lvb', { hasText: 'Study' }).locator('.lvb-n').click();
      assert.equal(await name.textContent(), 'Study');
      assert.equal(await page.locator('.floors [aria-pressed=true]').getAttribute('data-floor'), 'upper');
    },
  },
  {
    name: 'a floor without lamps offers none of another floor', scenario: 'townhouse',
    async check(page) {
      await page.evaluate(() => {
        const { plan, rooms } = window.settings as { plan: { floors: { rooms: Record<string, { lamps?: unknown }> }[] }; rooms: Record<string, { light?: string }> };
        const upper = Object.keys(plan.floors[1]!.rooms);
        return window.changeHome(Object.fromEntries(upper.flatMap((id) => [[`plan.floors.1.rooms.${id}.lamps`, null], ...(rooms[id]!.light ? [[`rooms.${id}.light`, null]] : [])])));
      });
      await page.locator('.head [data-tab=lights]').click();
      await page.locator('[data-floor=upper]').click();
      assert.equal(await page.locator('#lights-room').textContent(), 'No lamps on this floor');
      assert.equal(await page.locator('#lights-room button').count(), 0);
    },
  },
  {
    name: 'a robot picked by hand stays on its floor, and one on another floor says which it cleans', scenario: 'townhouse-chores',
    async check(page) {
      const [go, on] = [page.locator('[data-cl=go]'), page.locator('.floors [aria-pressed=true]')];
      await setState(page, 'vacuum.upstairs', 'docked');
      await page.locator('[data-cl=robot]', { hasText: 'Dusty' }).click();
      await page.locator('[data-floor=upper]').click();
      assert.equal(await page.locator('[data-cl=robot][aria-pressed=true]').textContent(), 'Sweeps');
      assert.equal(await go.innerText(), 'Clean everywhere · Upstairs');
      await page.locator('[data-cl=robot]', { hasText: 'Dusty' }).click();
      assert.equal(await on.getAttribute('data-floor'), 'ground', 'the floor of the robot shows');
      assert.equal(await go.innerText(), 'Clean everywhere · Downstairs');
      // The only robot is downstairs
      await page.evaluate(() => window.changeHome({ devices: (window.settings as { devices: { id: string }[] }).devices.filter(({ id }) => id !== 'robot-up') }));
      await page.locator('[data-floor=upper]').click();
      assert.equal(await go.innerText(), 'Clean everywhere · Downstairs');
      await calls(page);
      await go.click();
      assert.deepEqual(await calls(page), []);
      assert.equal(await go.innerText(), 'Tap again: Clean everywhere · Downstairs');
      await go.click();
      assert.deepEqual(await calls(page), ['vacuum.start {"entity_id":"vacuum.downstairs"}']);
    },
  },
  {
    name: 'rooms that a robot knows as one are named together, on the button and in what it is asked', scenario: 'now',
    async check(page) {
      await page.evaluate((changes) => window.changeHome(changes), SHARED);
      const clean = page.locator('#sheet [data-act=cleanroom]');
      for (const [room, says, asked, zone] of [['Living room', 'Vacuum kitchen and living room', 'kitchen and living room', '11'],
        ['Bedroom', 'Vacuum this room', 'bedroom', '17']] as const) {
        await page.locator('.rchip', { hasText: room }).first().click();
        assert.equal(await clean.textContent(), says);
        await clean.click();
        assert.match((await calls(page)).join(), new RegExp(`"params":\\["${zone}"\\]`));
        assert.equal(await said(page), `The vacuum was asked to clean the ${asked}`);
        await page.locator('#sheet [data-act=close]').click();
      }
      await page.locator('.rchip', { hasText: 'Office' }).click();
      assert.equal(await clean.count(), 0, 'a room it can’t clean on its own');
      await page.locator('#sheet [data-act=close]').click();
      await page.locator('.head [data-tab=chores]').click();
      await page.locator('.rchip', { hasText: 'Kitchen' }).click();
      assert.equal(await page.locator('[data-cl=go]').textContent(), 'Clean kitchen and living room');
    },
  },
  {
    name: 'a robot without a connection gets no command, and nothing says that it cleans before it does', scenario: 'now',
    async check(page) {
      await page.locator('.head [data-tab=chores]').click();
      const clean = page.locator('[data-cl=go]');
      await clean.click();
      await clean.click();
      assert.deepEqual(await calls(page), [`vacuum.start {"entity_id":"${ROBOT}"}`]);
      assert.doesNotMatch(await page.locator('.cl-st').textContent() ?? '', /^(?:Clean|Vacuum)ing/);
      await setState(page, ROBOT, 'unavailable');
      assert.ok(await clean.isDisabled());
      await page.locator('.head [data-tab=home]').click();
      await page.locator('.rchip', { hasText: 'Kitchen' }).click();
      assert.ok(await page.locator('#sheet [data-act=cleanroom]').isDisabled());
      await page.locator('#sheet [data-act=close]').click();
      await page.locator('.head [data-tab=chores]').click();
      assert.ok(await clean.isDisabled());
      assert.deepEqual(await calls(page), []);
    },
  },
];

export const rightTargetOnSmallCards: Behavior[] = [
  {
    name: 'of two rooms with the same main light, a tap reaches the one that was tapped', scenario: 'rooms-now',
    async check(page) {
      for (const order of [['one', 'two'], ['two', 'one']]) {
        await page.evaluate((order) => {
          const { card } = window.testCard(), on = { state: 'on', attributes: {} };
          card.hass = { ...card.hass, states: { 'light.shared': on, 'light.extra_one': on, 'light.extra_two': on } };
          return window.changeHome({
            devices: [], plan: null, films: null, actions: [], home: {},
            // They may even have the same name.
            rooms: Object.fromEntries(order.map((id) => [id, { name: 'Open plan', light: 'light.shared', more_lights: [`light.extra_${id}`] }])),
          });
        }, order);
        for (const [i, id] of order.entries()) {
          await page.locator('.rt').nth(i).click();
          assert.deepEqual(await calls(page), [`light.turn_off {"entity_id":["light.shared","light.extra_${id}"]}`]);
        }
      }
    },
  },
  {
    name: 'the small robot card takes two taps for the whole home, one to go on, and none without a connection', scenario: 'vacuum-docked',
    async check(page) {
      const go = page.locator('[data-act=go]');
      assert.equal(await go.textContent().then((text) => text?.trim()), 'Clean everywhere');
      await go.focus();
      await page.keyboard.down('Enter');
      await page.keyboard.down('Enter');
      await page.keyboard.up('Enter');
      assert.deepEqual(await calls(page), []);
      assert.equal(await page.locator('.stt').textContent(), 'Tap again: Clean everywhere');
      await go.click();
      assert.deepEqual(await calls(page), [`vacuum.start {"entity_id":"${ROBOT}"}`]);
      await setState(page, ROBOT, 'paused');
      await go.click();
      assert.deepEqual(await calls(page), [`vacuum.start {"entity_id":"${ROBOT}"}`]);
      await setState(page, ROBOT, 'unavailable');
      assert.ok(await go.isDisabled());
    },
  },
];

export const rightTargetOnPanel: Behavior[] = [
  {
    name: 'the panel names every room that the robot cleans with this one, and takes two taps for the whole home', scenario: 'home-now',
    async check(page) {
      await page.evaluate((changes) => window.changeHome(changes), SHARED);
      const clean = page.locator('[data-act=cleanup]');
      const show = (room: string) => page.evaluate((room) => window.testCard().card.setConfig({ room }), room);
      assert.equal(await clean.locator('span').first().innerText(), 'Vacuum kitchen and living room');
      await clean.click();
      assert.match((await calls(page)).join(), /"params":\["11"\]/);
      await show('bedroom');
      assert.equal(await clean.locator('span').first().innerText(), 'Vacuum this room');
      await show('office');
      assert.equal(await clean.locator('span').first().innerText(), 'Vacuum everywhere');
      await clean.click();
      assert.deepEqual(await calls(page), []);
      await clean.click();
      assert.deepEqual(await calls(page), [`vacuum.start {"entity_id":"${ROBOT}"}`]);
    },
  },
];
