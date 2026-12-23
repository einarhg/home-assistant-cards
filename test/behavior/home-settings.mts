import assert from 'node:assert/strict';
import type { Behavior } from './common.mts';

export const homeSettings: Behavior[] = [
  {
    name: 'a mistake is named while typing and can’t be saved, and what is saved keeps the rest of the page', scenario: 'fine',
    async check(page) {
      await page.evaluate(() => {
        const { card } = window.testCard();
        const { callWS } = card.hass;
        window.calls = [];
        card.hass.callWS = (message) => {
          if (message.type === 'lovelace/config/save') {
            window.calls.push(JSON.stringify(message));
            window.settings = (message as unknown as { config: { home_cards: unknown } }).config.home_cards;
          }
          return message.type === 'lovelace/dashboards/list' ? Promise.resolve([{ url_path: 'home-cards' }]) : callWS(message);
        };
      });
      await page.locator('[data-a=edit]').click();
      const editor = page.locator('textarea');
      const text = await editor.inputValue();
      await editor.fill(text.replace('"Kitchen"', '5'));
      assert.match(await page.locator('.check').textContent() ?? '', /rooms\.kitchen\.name expected some text, got 5/);
      assert.ok(await page.locator('[data-a=save]').isDisabled());
      await editor.fill(text.replace('"Kitchen"', '"Galley"'));
      assert.equal(await page.locator('.check').textContent(), 'No mistakes');
      await page.locator('[data-a=save]').click();
      await page.locator('.toast.on').waitFor({ timeout: 2000 });
      const [saved, ...more] = await page.evaluate(() => window.calls.map((call) => JSON.parse(call)));
      assert.equal(more.length, 0);
      assert.equal(saved.url_path, 'home-cards');
      assert.equal(saved.config.home_cards.rooms.kitchen.name, 'Galley');
      assert.equal(saved.config.views.length, 1);
      assert.equal(await page.locator('textarea').count(), 0);
    },
  },
  {
    name: 'settings that somebody else changed meanwhile are not replaced, and the editor keeps what was typed', scenario: 'fine',
    async check(page) {
      await page.locator('[data-a=edit]').click();
      const editor = page.locator('textarea');
      const mine = (await editor.inputValue()).replace('"Kitchen"', '"Galley"');
      await editor.fill(mine);
      await page.evaluate(() => {
        const { card } = window.testCard();
        const theirs = { home_cards: { ...(window.settings as object), chart: [] } };
        card.hass.callWS = (message) => {
          if (message.type === 'lovelace/config/save') window.calls.push('saved');
          return Promise.resolve(message.type === 'lovelace/dashboards/list' ? [{ url_path: 'home-cards' }] : theirs);
        };
      });
      await page.locator('[data-a=save]').click();
      const toast = page.locator('.toast.on');
      await toast.waitFor({ timeout: 2000 });
      assert.equal(await toast.textContent(), 'Not saved: somebody changed the settings meanwhile');
      assert.deepEqual([await editor.inputValue(), await page.evaluate(() => window.calls)], [mine, []]);
    },
  },
  {
    name: 'what somebody types survives updates from Home Assistant', scenario: 'phone-draft',
    async check(page) {
      await page.locator('textarea').fill('{"version": 2');
      await page.evaluate(() => {
        const { card } = window.testCard();
        card.hass = { ...card.hass, states: {} };
      });
      assert.equal(await page.locator('textarea').inputValue(), '{"version": 2');
      assert.match(await page.locator('.check').textContent() ?? '', /isn't JSON/);
      await page.locator('[data-a=cancel]').click();
      assert.ok(await page.locator('[data-a=draft]').isVisible());
    },
  },
];
