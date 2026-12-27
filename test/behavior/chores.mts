// Chores on the Home Map: the rooms on the plan, the words on the button and what the robot gets are always the same.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { Behavior } from './common.mts';

/** The rooms that show as picked, what the button says, and what a tap on it sends. */
async function cleaning(page: Page) {
  const go = page.locator('[data-cl=go]');
  const [picked, says] = [await page.locator('.rchip.chosen .n').allTextContents(), await go.textContent()];
  await page.evaluate(() => { window.calls = []; });
  await go.click();
  if (!picked.length) await go.click(); // the whole home takes a second tap
  return { picked, says, sent: await page.evaluate(() => window.calls) };
}
const everywhere = (robot: string, floor = '') => ({ picked: [], says: 'Clean everywhere' + floor, sent: [`vacuum.start {"entity_id":"${robot}"}`] });

async function pickKitchen(page: Page) {
  await page.locator('.head [data-tab=chores]').click();
  await page.locator('.rchip', { hasText: 'Kitchen' }).click();
  assert.equal(await page.locator('[data-cl=go]').textContent(), 'Clean kitchen');
}

export const chores: Behavior[] = [
  {
    name: 'even all the mapped zones can be a subset of a home', scenario: 'now',
    async check(page) {
      await page.evaluate(() => window.changeHome({ 'devices.0.rooms': { kitchen: 11 } }));
      await pickKitchen(page);
      const { sent } = await cleaning(page);
      assert.equal(sent.length, 1);
      assert.match(sent[0]!, /"11"/);
    },
  },
  {
    name: 'a new map reusing a zone number cannot inherit the room', scenario: 'now',
    async check(page) {
      await pickKitchen(page);
      await page.evaluate(() => {
        const { card } = window.testCard(), h = card.hass, id = 'vacuum.demo_robot_robot_cleaner';
        const layout = { rooms: [{ id: 11 }, { id: 12 }], map_uid: 2 };
        card.hass = { ...h, states: { ...h.states, [id]: { state: 'docked', attributes: { 'vacuum.room_information': JSON.stringify(layout) } } } };
      });
      assert.equal(await page.locator('.rchip.chosen').count(), 0);
      assert.equal(await page.locator('.rchip.no', { hasText: 'Kitchen' }).count(), 1);
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  {
    name: 'the robot drives on from where it was when its card is drawn again', scenario: 'chores-cleaning',
    async check(page) {
      const { before, after, battery } = await page.evaluate(async () => {
        const { card, root } = window.testCard();
        const steer = () => window.testElement(root, '.bot .b', SVGElement).getAnimations()[0]!;
        steer().currentTime = 5000;
        await steer().ready;
        const before = Number(steer().currentTime);
        const h = card.hass;
        card.hass = { ...h, states: Object.fromEntries(Object.entries(h.states).map(([id, one]) => [id, /battery_level$/.test(id) ? { ...one, state: '63' } : one])) };
        return { before, after: Number(steer().currentTime), battery: root.querySelector('.bat text')!.textContent };
      });
      assert.equal(battery, '63', 'the card was not drawn again');
      assert.ok(before >= 5000 && after >= before && after < before + 2000, `from ${before} to ${after}`);
    },
  },
  {
    name: 'a room picked for the robot is forgotten when the settings match its map anew', scenario: 'now',
    async check(page) {
      await pickKitchen(page);
      await page.evaluate(() => window.changeHome({ 'devices.0.rooms.kitchen': 99 }));
      assert.deepEqual(await cleaning(page), everywhere('vacuum.demo_robot_robot_cleaner'));
    },
  },
  {
    name: 'a picked room that the robot’s map no longer has is not cleaned in secret', scenario: 'now',
    async check(page) {
      await pickKitchen(page);
      await page.evaluate(() => {
        const { card } = window.testCard();
        const h = card.hass;
        const id = 'vacuum.demo_robot_robot_cleaner';
        const { rooms } = (window.settings as { devices: { rooms: Record<string, number> }[] }).devices[0]!;
        const left = Object.entries(rooms).filter(([room]) => room !== 'kitchen').map(([, number]) => ({ id: number }));
        card.hass = { ...h, states: { ...h.states, [id]: { ...h.states[id], state: 'docked', attributes: { 'vacuum.room_information': JSON.stringify({ rooms: left, map_uid: 2 }) } } } };
      });
      assert.deepEqual(await cleaning(page), everywhere('vacuum.demo_robot_robot_cleaner'));
    },
  },
  {
    name: 'a room picked on one floor is not sent to the robot of another', scenario: 'townhouse-chores',
    async check(page) {
      assert.equal(await page.locator('[data-cl=go]').textContent(), 'Clean kitchen');
      await page.evaluate(() => {
        const { card } = window.testCard();
        const h = card.hass;
        const { attributes = {} } = h.states['vacuum.downstairs']!; // one that cleans rooms
        card.hass = { ...h, states: { ...h.states, 'vacuum.upstairs': { state: 'docked', attributes } } };
      });
      await page.locator('[data-floor][aria-pressed=false]').click();
      assert.deepEqual(await cleaning(page), everywhere('vacuum.upstairs', ' · Upstairs'));
    },
  },
  {
    name: 'the robot’s settings, dock and upkeep are side by side on its card, also on an unfolded phone held sideways', scenario: 'now',
    async check(page) {
      const size = page.viewportSize()!;
      await page.locator('.head [data-tab=chores]').click();
      await page.setViewportSize({ width: 829, height: 690 });
      try {
        await page.waitForFunction(() => window.testCard().card.classList.contains('medium'), undefined, { timeout: 3000 });
        const boxes = await page.evaluate(() => ['', ' [data-cl=settings]', ' [data-cl=dock]', ' [data-cl=parts]'].map((part) => {
          const { left, right, top, bottom } = window.testCard().root.querySelector('#chore-vac' + part)!.getBoundingClientRect();
          return { left, right, top, bottom };
        }));
        const [card, ...buttons] = boxes;
        for (const { left, right, top, bottom } of buttons) {
          assert.ok(left > card!.left && right < card!.right && bottom < card!.bottom, 'inside the card');
          assert.equal(top, buttons[0]!.top, 'in one row');
        }
      } finally {
        await page.setViewportSize(size);
      }
    },
  },
];
