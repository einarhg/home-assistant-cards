import assert from 'node:assert/strict';
import type { Behavior } from './common.mts';

export const laundryPanel: Behavior[] = [
  {
    name: 'a newer washer choice cancels the delayed retry', scenario: 'ready',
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
    name: 'a choice that the machine refuses goes back to what it was, and its list keeps the focus', scenario: 'ready',
    async check(page) {
      const speed = page.locator('select[data-sel$=spin_speed]');
      const before = await speed.inputValue();
      await page.evaluate(() => { window.testCard().card.hass.callService = () => Promise.reject(new Error('busy')); });
      await speed.focus();
      await speed.selectOption('rpm400');
      await page.waitForFunction((before) =>
        window.testElement(window.testCard().root, 'select[data-sel$=spin_speed]', HTMLSelectElement).value === before, before, { timeout: 3000 });
      assert.ok(await speed.evaluate((el) => (el.getRootNode() as ShadowRoot).activeElement === el));
    },
  },
  {
    name: 'any other button disarms the washer’s Stop', scenario: 'ready',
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
];
