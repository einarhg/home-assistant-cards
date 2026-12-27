// A room picked in All rooms of the Climate tab: its chart is large over the plan, with the others small below it.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { enterOnButton, largerText } from './common.mts';
import type { Behavior } from './common.mts';

const large = (page: Page) => page.locator('#overlay .one');
const names = (page: Page, tiles: string) => page.locator(`#overlay ${tiles} .rd-n`).allTextContents();
const still = (page: Page) => page.locator('#overlay.open:not(.moving)').waitFor({ timeout: 3000 });
/** Once nothing in the list moves any more. */
const settled = (page: Page) => page.evaluate(() => Promise.all(window.testCard().root.getElementById('overlay')!.getAnimations({ subtree: true })
  .map((one) => one.finished.catch(() => {}))));
async function openRooms(page: Page) {
  await page.locator('[data-tab=climate]:visible').first().click();
  await page.locator('#climate-all [data-overlay]').click();
  await still(page);
}
/** What can't be seen of the large chart, or is too small for a finger. */
const wrong = (page: Page) => page.evaluate(() => {
  const { root } = window.testCard();
  const tile = root.querySelector('#overlay .one')!, box = (el: Element) => el.getBoundingClientRect();
  const [its, list, head, choices] = [box(tile), box(root.querySelector('#climate-days')!), box(root.querySelector('.head')!), box(root.querySelector('.over-head')!)];
  const texts = Array.from(tile.querySelectorAll('.rd-n,.rd-v,.btn,.cr-key span,.day-y span,.day-x b')).filter((el) => box(el).width);
  const outside = texts.filter((el) => box(el).left < its.left || box(el).right > its.right + 0.5 || box(el).top < its.top || box(el).bottom > its.bottom + 0.5);
  const pill = box(tile.querySelector('.btn')!);
  return [
    ...outside.map((el) => `${el.textContent} is cut off`),
    ...(its.top < Math.max(list.top, head.bottom) - 1 ? [`its top is at ${its.top}, below ${list.top} and ${head.bottom}`] : []),
    ...(box(tile.querySelector('.day-in')!).height < 70 ? [`the chart is ${box(tile.querySelector('.day-in')!).height} high`] : []),
    ...(texts.some((el) => el.matches('.day-y span')) && box(tile.querySelector('.day-x b')!).width ? [] : ['no degrees or no times']),
    ...(pill.height < 43 || pill.width < 43 ? [`its button is ${pill.width} × ${pill.height}`] : []),
    ...(choices.width > root.getElementById('stage')!.clientWidth + 1 ? ['the choices are too wide'] : []),
  ];
});
const PHONE = { width: 390, height: 844 }, DESK = { width: 1400, height: 900 };

export const roomEnlarged: Behavior[] = [
  {
    name: 'a room picked in All rooms gets a large chart there, with the others to pick beside it', scenario: 'climate-rooms',
    async check(page) {
      const panel = page.locator('#climate-room');
      for (const size of [DESK, PHONE]) {
        await page.setViewportSize(size);
        await page.waitForFunction((phone) => window.testCard().card.classList.contains('isport') === phone, size === PHONE);
        await still(page);
        await page.locator('#overlay button.rd[data-v=bedroom]').click();
        await settled(page);
        assert.deepEqual([await names(page, '.one'), (await names(page, '.few')).sort()], [['Bedroom'], ['Balcony', 'Bathroom', 'Kitchen', 'Living room', 'Office']]);
        assert.match((await large(page).textContent())!, /19\.5°[^]*TargetHeated for 14 hAverages of 15 min/);
        assert.equal(await panel.locator('.cr-name').textContent(), 'Bedroom');
        assert.equal(await panel.locator('[data-climate=raise]').count(), 1);
        assert.equal(await panel.locator('.cr-day').count(), 0, 'not the same chart twice');
        await page.locator('#overlay .few[data-v=living]').click();
        await settled(page);
        assert.deepEqual([await names(page, '.one'), await panel.locator('.cr-name').textContent()], [['Living room'], 'Living room']);
        assert.deepEqual(await wrong(page), []);
        await large(page).locator('.btn').click();
        await settled(page);
        assert.equal((await names(page, '.rd')).length, 6);
        assert.equal(await page.locator('#overlay .sel .rd-n').textContent(), 'Living room');
        assert.equal(await panel.locator('.cr-day').count(), 1);
      }
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  {
    name: 'Escape and Back go from a large chart to all rooms, and then to the map', scenario: 'climate-rooms',
    async check(page) {
      const bedroom = page.locator('#overlay button.rd[data-v=bedroom]');
      await still(page);
      await bedroom.click();
      await page.keyboard.press('Escape');
      assert.deepEqual([await large(page).count(), await page.locator('#overlay.open').count()], [0, 1]);
      await bedroom.click();
      assert.equal(await large(page).count(), 1);
      await page.goBack();
      await large(page).waitFor({ state: 'detached', timeout: 3000 });
      assert.equal(await page.locator('#overlay.open').count(), 1);
      await page.keyboard.press('Escape');
      await page.locator('#overlay.open').waitFor({ state: 'detached', timeout: 3000 });
      await openRooms(page);
      assert.equal(await large(page).count(), 0, 'it starts with all of them');
    },
  },
  {
    name: 'a large chart shows what is picked above it, and a room without it makes way for the others', scenario: 'climate-rooms',
    async check(page) {
      const choice = (name: string) => page.locator('#climate-metric button', { hasText: name });
      await page.locator('#overlay button.rd[data-v=bedroom]').click();
      await choice('Valve').click();
      assert.equal(await large(page).locator('.rd-v').textContent(), '9%');
      assert.match((await large(page).locator('.cr-key').textContent())!, /^Averages of 30 min$/);
      assert.deepEqual(await names(page, '.few'), ['Living room']);
      await choice('Temperature').click();
      await page.locator('#overlay .few[data-v=kitchen]').click();
      await choice('Valve').click();
      assert.deepEqual([await large(page).count(), (await names(page, '.rd')).sort()], [0, ['Bedroom', 'Living room']]);
      await page.keyboard.press('Escape');
      await page.locator('#overlay.open').waitFor({ state: 'detached', timeout: 3000 });
    },
  },
  {
    name: 'with a keyboard a room gets large and small again without losing the place', scenario: 'climate-rooms',
    async check(page) {
      const focused = () => page.evaluate(() => {
        const el = window.testCard().root.activeElement;
        return `${el?.closest<HTMLElement>('[data-tile]')?.dataset.tile} ${el?.textContent?.trim().slice(0, 9)}`;
      });
      await enterOnButton(page.locator('#overlay button.rd[data-v=bedroom]')); // the list may still be opening
      assert.equal(await focused(), 'bedroom All rooms');
      await page.keyboard.press('Enter');
      assert.match(await focused(), /^bedroom Bedroom/);
      assert.equal(await large(page).count(), 0);
    },
  },
  {
    name: 'a room on another floor gets large with its floor, and keeps what is shown', scenario: 'townhouse',
    async check(page) {
      await openRooms(page);
      const floor = () => page.locator('.floors [aria-pressed=true]').textContent();
      const before = await floor();
      await page.locator('#climate-metric button', { hasText: 'Humidity' }).click();
      await page.locator('#overlay button.rd[data-v=bath]').click();
      assert.deepEqual([await names(page, '.one'), await names(page, '.few')], [['Bathroom'], ['Living room']]);
      assert.notEqual(await floor(), before);
      assert.equal(await page.locator('#climate-metric [aria-pressed=true]').textContent(), 'Humidity');
      await page.locator('#climate-metric button', { hasText: 'Temperature' }).click();
      await page.locator('#overlay .few[data-v=garden]').click();
      assert.deepEqual([await names(page, '.one'), await page.locator('#climate-room .cr-name').textContent()], [['Garden'], 'Garden'], 'one that is on no plan too');
      await page.locator('#overlay .x').click();
      await page.locator('#overlay.open').waitFor({ state: 'detached', timeout: 3000 });
      await page.locator('#climate-all [data-overlay]').click();
      await still(page);
    },
  },
  {
    name: 'a large chart is in sight and has room for its numbers on any phone, also with larger text', scenario: 'climate-rooms',
    async check(page) {
      const found: string[] = [];
      for (const text of [1, 1.5]) {
        if (text > 1) await largerText(page, text);
        for (const [width, height] of [[326, 836], [360, 640], [375, 667], [598, 719], [844, 390], [1024, 600]] as const) {
          await page.setViewportSize({ width, height });
          await page.waitForFunction((wide) => window.testCard().root.getElementById('root')!.clientWidth === wide, width);
          for (const room of ['balcony', 'bedroom']) {
            const back = large(page).locator('.btn');
            if (await back.count()) await back.click();
            await page.locator(`#overlay button.rd[data-v=${room}]`).click();
            await settled(page);
            if (room === 'bedroom') found.push(...(await wrong(page)).map((what) => `${width} × ${height}, text × ${text}: ${what}`));
          }
        }
      }
      assert.deepEqual(found, []);
    },
  },
];
