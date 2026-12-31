import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { Behavior } from './common.mts';

/** What is set less often is folded below the program. */
const unfold = (page: Page) => page.locator('.finer summary').first().click();

export const laundryPanel: Behavior[] = [
  {
    name: 'an idle washer has its program at hand and says the rest in a line, which opens and stays open', scenario: 'ready',
    async check(page) {
      const program = page.locator('select').first(), spin = page.locator('select[data-sel$=spin_speed]'), line = page.locator('.finer summary');
      assert.ok(await program.isVisible() && await page.locator('[data-a=wstart]').first().isVisible());
      assert.equal(await spin.isVisible(), false);
      assert.match(await line.innerText(), /Temperature 30°C · Spin 800 rpm/);
      assert.ok((await line.boundingBox())!.height >= 43.9);
      await line.click();
      await spin.selectOption('rpm400');
      assert.ok(await spin.isVisible(), 'a choice doesn’t fold it');
      assert.match(await line.innerText(), /Spin 400 rpm/);
    },
  },
  {
    name: 'a newer washer choice cancels the delayed retry', scenario: 'ready',
    async check(page) {
      const temp = page.locator('select[data-sel$=washing_temperature]');
      await unfold(page);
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
    name: 'a choice that the machine refuses goes back to what it was, and its list keeps the focus', scenario: 'ready',
    async check(page) {
      const speed = page.locator('select[data-sel$=spin_speed]');
      await unfold(page);
      const before = await speed.inputValue();
      await page.evaluate(() => { window.testCard().card.hass.callService = () => Promise.reject(new Error('busy')); });
      await speed.focus();
      await speed.selectOption('rpm400');
      await page.waitForFunction((before) =>
        window.testElement(window.testCard().root, 'select[data-sel$=spin_speed]', HTMLSelectElement).value === before, before);
      assert.ok(await speed.evaluate((el) => (el.getRootNode() as ShadowRoot).activeElement === el));
    },
  },
  {
    name: 'any other button disarms the washer’s Stop', scenario: 'ready',
    async check(page) {
      const stop = page.locator('[data-a=wstop]');
      const start = page.locator('[data-a=wstart]').first();
      await unfold(page);
      await stop.click();
      assert.ok(await page.locator('[data-a=wstop].arm').isVisible());
      await start.click();
      assert.equal(await page.locator('[data-a=wstop].arm').count(), 0);
      await stop.click();
      await page.locator('select[data-sel$=spin_speed]').selectOption('rpm400');
      await stop.click();
      const pressed = () => page.evaluate(() => window.calls.filter((call) => call.startsWith('button.press')));
      assert.equal((await pressed()).length, 1, 'only Start');
      await stop.click();
      assert.equal((await pressed()).length, 2, 'two taps in a row still stop it');
    },
  },
];
