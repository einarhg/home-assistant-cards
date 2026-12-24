import assert from 'node:assert/strict';
import { overPhone } from './common.mts';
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
    name: 'a device module is added in a box of its own, one that doesn’t run can’t be saved, and an empty box deletes it', scenario: 'fine',
    async check(page) {
      await page.evaluate(() => {
        const { card } = window.testCard();
        const { callWS } = card.hass;
        card.hass.callWS = (message) => {
          if (message.type === 'lovelace/config/save') window.settings = (message as unknown as { config: { home_cards: unknown } }).config.home_cards;
          if (message.type === 'lovelace/config') return Promise.resolve({ home_cards: window.settings });
          return message.type === 'lovelace/dashboards/list' ? Promise.resolve([{ url_path: 'home-cards' }]) : callWS(message);
        };
      });
      const modules = () => page.evaluate(() => (window.settings as { modules?: Record<string, string> }).modules);
      const code = page.locator('textarea[data-module]');
      const toast = page.locator('.toast.on');
      const save = async (says: RegExp) => {
        await page.locator('[data-a=save]').click();
        await toast.filter({ hasText: says }).waitFor({ timeout: 2000 });
      };
      await page.locator('[data-a=edit]').click();
      await page.locator('.new input').fill('My robot');
      await page.locator('[data-a=module]').click();
      assert.match(await toast.textContent() ?? '', /small letters/);
      assert.equal(await code.count(), 0);
      await page.locator('.new input').fill('my-robot');
      await page.locator('[data-a=module]').click();
      await page.locator('summary', { hasText: 'my-robot' }).click();
      assert.equal(await page.locator('.check').textContent(), 'No mistakes', 'what a new one starts as');
      await code.fill('const a = 1;');
      assert.match(await page.locator('.check').textContent() ?? '', /modules\.my-robot expected the code of a device module/);
      await code.fill('export default () => ({');
      await save(/Not saved: the module my-robot doesn’t run/);
      assert.equal(await modules(), undefined);
      await code.fill('export default () => ({});');
      await save(/Saved/);
      assert.deepEqual(await modules(), { 'my-robot': 'export default () => ({});' });
      await page.locator('summary', { hasText: 'Private modules' }).click();
      assert.ok(await page.getByText('my-robot: no device asks for it').isVisible());
      await page.locator('[data-a=edit]').click();
      assert.doesNotMatch(await page.locator('textarea').first().inputValue(), /my-robot/);
      await page.locator('summary', { hasText: 'my-robot' }).click();
      await code.fill('');
      await save(/Saved/);
      assert.equal(await modules(), undefined);
    },
  },
  {
    name: 'what the page says at the bottom of the screen can be read there, on a phone too', scenario: 'fine',
    async check(page) {
      await page.locator('[data-a=edit]').click();
      await page.locator('[data-a=module]').click(); // without a name, which has a long answer
      await overPhone(page, '.toast.on');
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
  {
    name: 'an open page loads newer cards by itself, but not while the settings are in the editor', scenario: 'fine',
    async check(page) {
      let loaded = 0;
      page.on('load', () => { loaded++; });
      await page.evaluate(() => sessionStorage.clear());
      await page.locator('[data-a=edit]').click(); // the page is in use, too
      await page.evaluate(() => {
        const { card } = window.testCard();
        const theirs = { home_cards: { ...(window.settings as object), made_later: true } }; // these cards don't know it
        const file = { change_type: 'updated', item: { url: '/card.js?v=newer', type: 'module' } };
        card.hass = {
          ...card.hass,
          callWS: () => Promise.resolve(theirs),
          connection: { ...card.hass.connection, subscribeMessage: (tell) => { setTimeout(() => tell([file]), 0); return Promise.resolve(() => {}); } },
        };
      });
      await page.waitForTimeout(300);
      assert.equal(loaded, 0);
      const again = page.waitForEvent('load');
      await page.locator('[data-a=cancel]').click();
      await again;
      assert.equal(await page.evaluate(() => sessionStorage.getItem('home-cards-loaded-for')), 'http://cards.test/card.js?v=newer');
      await page.evaluate(() => sessionStorage.clear());
    },
  },
];
