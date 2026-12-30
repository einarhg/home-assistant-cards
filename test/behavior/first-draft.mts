// The first version of the settings, as somebody goes through it: decide, look closer in the forms, come back, and save once.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { Behavior } from './common.mts';
import { putText } from './common.mts';
import { keepSaved } from './home-settings.mts';

const CLIMATE = 'unplaced/climate.demo_office_thermostat', LAMP = 'unplaced/light.demo_dimmable_light_1';
const item = (page: Page, key: string) => page.locator(`[data-item="${key}"]`);
const pick = (page: Page, key: string, room: string) => item(page, key).locator('select').selectOption(room);
/** How many things are still open, as the page says. */
const open = async (page: Page) => Number(await page.locator('.tally li').nth(2).locator('b').textContent());
const saves = (page: Page) => page.evaluate(() => window.calls.length);
type Saved = { rooms: Record<string, Record<string, unknown>>; devices?: unknown[] };
const saved = (page: Page) => page.evaluate(() => window.settings as unknown) as Promise<Saved | undefined>;
const json = async (page: Page) => {
  await page.locator('.first-draft .advanced summary').click();
  await page.locator('.first-draft [data-a=edit]').click();
  return page.locator('.scroll>textarea');
};

export const firstDraft: Behavior[] = [
  {
    name: 'a first draft asks one thing at a time in words, reaches every one of them, and saves nothing by itself', scenario: 'phone-draft',
    async check(page) {
      await keepSaved(page);
      const place = page.locator('[data-group-id=place]'), before = await open(page);
      assert.ok(before > 40);
      assert.ok((await page.locator('[data-do=fd-next]').boundingBox())!.y < 500, 'what to do next is in sight at once');
      assert.equal(await page.locator('textarea').count(), 0, 'no JSON unless somebody asks');
      assert.equal(await item(page, CLIMATE).locator('b').first().textContent(), 'Office thermostat');
      const total = Number(await place.locator('summary b').textContent());
      for (let n = 0; await place.locator('[data-do=fd-more]').count(); n++) {
        assert.ok(n < 10);
        await place.locator('[data-do=fd-more]').click();
        assert.ok(await page.evaluate(() => window.testCard().root.activeElement?.closest('[data-item]')), 'the keyboard goes to the first new one');
      }
      assert.equal(await place.locator('li').count(), total, 'every one can be reached');
      await pick(page, CLIMATE, 'kitchen');
      assert.equal(await open(page), before - 1);
      assert.match(await item(page, CLIMATE).locator('.fd-says').textContent() ?? '', /Decided/);
      await item(page, LAMP).locator('[data-do=fd-later]').click();
      assert.equal(await open(page), before - 2);
      await item(page, LAMP).locator('[data-do=fd-again]').click();
      assert.equal(await open(page), before - 1);
      await place.locator('[data-do=fd-rest]').click();
      await page.locator('[data-do=fd-next]').click();
      const at = await page.evaluate(() => window.testCard().root.activeElement?.closest('[data-group-id]')?.getAttribute('data-group-id'));
      assert.notEqual(at, 'place', 'the next open one is in another group');
      assert.deepEqual([await saves(page), await saved(page)], [0, undefined]);
    },
  },
  {
    name: 'the forms and the JSON editor change the same draft, and Back comes back to it with everything kept', scenario: 'phone-draft',
    async check(page) {
      await keepSaved(page);
      await pick(page, CLIMATE, 'kitchen');
      const back = page.locator('header .back'), title = page.locator('header h2');
      await page.locator('.fd-group:not([data-group-id]) summary').click();
      await page.locator('.first-draft [data-room=kitchen]').click();
      await page.locator('[name=name]').fill('Cook’s kitchen');
      await back.click();
      assert.match(await title.textContent() ?? '', /Your first draft/);
      assert.equal(await page.locator('dialog.discard[open]').count(), 0, 'nothing is lost, so nobody is asked');
      assert.equal(await item(page, CLIMATE).locator('select').inputValue(), 'kitchen');
      const editor = await json(page), text = await editor.inputValue(), draft = JSON.parse(text) as Saved;
      assert.deepEqual([draft.rooms.kitchen!.name, draft.rooms.kitchen!.climate], ['Cook’s kitchen', 'climate.demo_office_thermostat']);
      // What isn't JSON stays to be mended.
      await putText(editor, '{"version": 2');
      await back.click();
      assert.equal(await editor.inputValue(), '{"version": 2');
      delete draft.rooms.kitchen!.climate;
      await putText(editor, JSON.stringify(draft));
      await page.evaluate(() => history.back()); // the browser's Back does the same
      await page.locator('.first-draft').waitFor();
      assert.equal(await item(page, CLIMATE).locator('select').inputValue(), '', 'a change in the text shows here');
      // The overview has the way back too.
      await page.locator('.dock [data-task=overview]').click();
      await page.locator('.suggestion [data-a=draft]').click();
      assert.match(await title.textContent() ?? '', /Your first draft/);
      assert.equal(await saves(page), 0);
    },
  },
  {
    name: 'only Save writes the first draft, once, and Cancel asks and leaves nothing behind', scenario: 'phone-draft',
    async check(page) {
      await keepSaved(page);
      await pick(page, CLIMATE, 'kitchen');
      await page.locator('.save [data-a=cancel]').click();
      await page.locator('[data-a=keep]').click();
      assert.equal(await item(page, CLIMATE).locator('select').inputValue(), 'kitchen');
      await page.locator('.save [data-a=cancel]').click();
      await page.locator('[data-a=discard]').click();
      assert.deepEqual([await saves(page), await saved(page)], [0, undefined]);
      await page.locator('[data-a=draft]').click();
      assert.equal(await item(page, CLIMATE).locator('select').inputValue(), '', 'a new draft begins anew');
      await pick(page, CLIMATE, 'kitchen');
      await page.locator('.save [data-a=save]').click();
      await page.locator('.saved').waitFor();
      assert.equal(await saves(page), 1);
      assert.equal((await saved(page))!.rooms.kitchen!.climate, 'climate.demo_office_thermostat');
      assert.equal(await page.locator('.suggestion [data-a=draft]').count(), 0, 'and it is no draft any more');
    },
  },
  {
    name: 'a home that somebody else set up meanwhile isn’t replaced by the first draft', scenario: 'phone-draft',
    async check(page) {
      await keepSaved(page);
      await pick(page, CLIMATE, 'kitchen');
      const theirs = { version: 2, rooms: { attic: { name: 'Attic', light: 'light.demo_dimmable_light_1' } } };
      await page.evaluate((theirs) => { window.settings = theirs; }, theirs);
      await page.locator('.save [data-a=save]').click();
      await page.locator('.refused').waitFor();
      assert.deepEqual([await saves(page), await saved(page)], [0, theirs]);
      await page.locator('[data-a=merge]').first().click();
      await page.waitForTimeout(100);
      assert.ok(await page.locator('.refused,.suggestion [data-a=draft],.first-draft').count(), 'the draft is still there');
      assert.deepEqual(await saved(page), theirs);
    },
  },
];
