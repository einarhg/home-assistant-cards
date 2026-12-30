// One household collection on two hosts. Exercise the same confirmed action on both.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { openPage, prepare, readCards } from './page.mts';
import type { Fixture, Scenario } from './fixture-types.mts';
import fancy from './fixtures/fancy-cards.mts';
import map from './fixtures/floorplan-panel.mts';

const browser = await chromium.launch();
try {
  for (const [fixture, name] of [[fancy, 'devices-townhouse'], [map, 'townhouse']] as [Fixture, string][]) {
    const errors: string[] = [];
    const page = await openPage(browser, readCards(), fixture, text => errors.push(text));
    const standalone = fixture === fancy;
    const scenario: Scenario = {
      ...fixture.scenarios.find(s => s.name === name)!,
      config: standalone ? { collection: 'utilities' } : {},
      home(settings) {
        const group = settings.home!.collections![0]!;
        group.map = true;
        group.sections[0]!.links = [{ name: 'History', page: '/utilities/history' }];
        if (standalone) {
          delete settings.plan;
          for (const d of settings.devices ?? []) if (d.kind === 'door') delete d.opening;
        }
      },
    };
    await page.evaluate(args => window.mount(...args), await prepare(page, fixture, scenario));
    page.setDefaultTimeout(5000);
    if (!standalone) await page.locator('.head [data-tab="utilities"]').click();
    const section = page.locator('.dev-room').filter({ has: page.locator('[data-collection="garage"]') });
    assert.equal(await section.locator('a').getAttribute('href'), '/utilities/history');
    assert.match(await section.innerText(), /dryer/i);
    const button = section.locator('[data-collection="garage"]');
    await button.click();
    assert.deepEqual(await page.evaluate(() => window.calls), []);
    await button.click();
    assert.deepEqual(await page.evaluate(() => window.calls), ['script.turn_on {"entity_id":"script.garage_door"}']);
    assert.deepEqual(errors, []);
    console.log(name, 'passed');
    await page.close();
  }
} finally { await browser.close(); }
