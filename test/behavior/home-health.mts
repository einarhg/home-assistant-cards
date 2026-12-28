import assert from 'node:assert/strict';
import { enterOnButton } from './common.mts';
import type { Behavior } from './common.mts';

export const homeHealth: Behavior[] = [
  {
    name: 'power links only inspect the appliance and a disappearing group gives way', scenario: 'groups',
    async check(page) {
      const groups = page.locator('nav [data-filter]');
      assert.equal(await groups.count(), 4);
      await page.locator('[data-filter=off]').click();
      await page.locator('.row').click();
      await page.locator('.do [data-entity="sensor.demo_washing_machine_power_state"]').click();
      assert.deepEqual(await page.evaluate(() => window.calls), []);
      await page.evaluate(() => {
        const { card } = window.testCard(), h = card.hass;
        const states = { ...h.states };
        delete states['select.demo_program'];
        card.hass = { ...h, states };
      });
      await page.locator('[data-filter=off]').waitFor({ state: 'detached' });
      assert.equal(await groups.count(), 3);
      assert.equal(await page.locator('[aria-pressed=true]').getAttribute('data-filter'), 'attention');
    },
  },
  {
    name: 'an unavailable check stays visible with no findings', scenario: 'quiet',
    async check(page) {
      assert.ok(await page.locator('.healthy').isVisible());
      assert.ok(await page.getByText('Automation traces unavailable.').isVisible());
      assert.equal(await page.locator('[data-filter]').count(), 0);
    },
  },
  {
    name: 'the shared action follows the diagnostics and a refused ignore keeps the finding', scenario: 'battery',
    async check(page) {
      assert.ok(await page.locator('h3[data-filter=attention]').isVisible());
      await page.locator('.detail summary').click();
      assert.ok(await page.locator('.item').isVisible());
      await page.evaluate(() => { window.testCard().card.hass.callWS = () => Promise.reject(new Error('Refused')); });
      await page.locator('details + .scope [data-a=ignore]').click();
      await page.locator('.toast.on').waitFor();
      assert.ok(await page.locator('.row[aria-expanded=true]').isVisible());
      assert.equal(await page.locator('[data-a=undo]').count(), 0);
    },
  },
  {
    name: 'Home health starts with what needs attention, and an administrator can ignore a finding', scenario: 'health',
    async check(page) {
      assert.equal(await page.locator('nav [aria-pressed=true]').getAttribute('data-filter'), 'attention');
      const lamp = page.locator('.row').filter({ hasText: 'Desk lamp' });
      await page.locator('[data-filter=review]').click();
      await lamp.click({ timeout: 3000 });
      assert.equal(await page.locator('[data-a=ignore]').count(), 0, 'only for administrators');
      const saved = await page.evaluate(async () => {
        const { card, root } = window.testCard();
        const h = card.hass;
        let saved: Record<string, unknown> | undefined;
        card.hass = { ...h, user: { is_admin: true }, callWS: (msg) => {
          if (msg.type === 'lovelace/config') return Promise.resolve({ home_cards: window.settings });
          if (msg.type === 'lovelace/dashboards/list') return Promise.resolve([{ url_path: 'home-cards' }]);
          if (msg.type !== 'lovelace/config/save') return h.callWS(msg);
          const { config } = msg as unknown as { config: { home_cards: Record<string, unknown> } };
          saved = config.home_cards;
          window.settings = saved;
          return Promise.resolve();
        } } as typeof h;
        await new Promise((resolve) => setTimeout(resolve, 50));
        if (!root.textContent?.includes('for everyone in this home')) throw new Error('Ignore needs to explain its scope');
        window.testElement(root, '[data-a=ignore]', HTMLButtonElement).click();
        await new Promise((resolve) => setTimeout(resolve, 100));
        return (saved?.home as Record<string, unknown> | undefined)?.ignored_findings;
      });
      assert.deepEqual(saved, ['light.demo_gone#offline']);
      assert.equal(await lamp.count(), 0);
      await page.locator('[data-filter=ignored]').click({ timeout: 3000 });
      assert.equal(await page.locator('[data-a=heed]').textContent({ timeout: 3000 }), 'Stop ignoring'); // the row is still open
    },
  },
  {
    name: 'Home health filters what needs a look, and a finding opens its entity', scenario: 'health',
    async check(page) {
      await page.locator('[data-filter=review]').click({ timeout: 3000 });
      const automation = page.locator('.row').filter({ hasText: 'automation.demo_old_test' });
      await enterOnButton(automation);
      await automation.and(page.locator('[aria-expanded=true]')).waitFor({ timeout: 3000 });
      assert.ok(await automation.evaluate((el) => (el.getRootNode() as ShadowRoot).activeElement === el), 'the row keeps the focus');
      await page.locator('.do [data-entity="automation.demo_old_test"]').click();
      assert.deepEqual(await page.evaluate(() => [window.events, window.calls]), [['more-info automation.demo_old_test'], []]);
    },
  },
];
