import assert from 'node:assert/strict';
import type { Behavior } from './common.mts';

export const fancyCards: Behavior[] = [{
  name: 'a room without a sensor shows what its thermostat reads, and says why it has no history', scenario: 'heating',
  async check(page) {
    await page.evaluate(() => window.changeHome({ chart: null, 'rooms.living.temperature': null, 'rooms.living.humidity': null }));
    const row = page.locator('.room', { hasText: 'Living room' });
    assert.equal(await row.locator('b').textContent(), '22.4°');
    assert.equal(await row.locator('.plot').textContent(), 'No sensor');
    assert.match(await page.locator('.cr-now').textContent() ?? '', /^22\.4° now/);
    assert.match(await page.locator('.detail').textContent() ?? '', /this room has no sensor for it/);
    await page.locator('[data-a=raise]').click();
    assert.match(await row.textContent() ?? '', /Target 22\.5°/);
  },
}, {
  name: 'a target just tapped is still sent when the card leaves the page', scenario: 'heating',
  async check(page) {
    await page.locator('[data-a=raise]').click({ timeout: 2000 });
    await page.evaluate(() => window.testCard().card.remove());
    await page.waitForTimeout(500);
    const calls = await page.evaluate(() => window.calls);
    assert.equal(calls.length, 1);
    assert.match(calls[0]!, /^climate\.set_temperature /);
  },
}, {
  name: 'the heating chart has numbers and times, and a room opens its thermostat', scenario: 'heating',
  async check(page) {
    assert.deepEqual(await page.locator('.day-y span').allTextContents(), ['20°', '21°', '22°', '23°']);
    assert.deepEqual(await page.locator('.day-x > *').allTextContents(), ['21:00', '03:00', '09:00', '15:00', 'now']);
    await page.locator('[data-v=humidity]').click();
    assert.equal(await page.locator('.room b').first().textContent(), '39%');
    assert.equal(await page.locator('[data-v=valve]').count(), 0, 'no radiator in this home says how far it is open');
    await page.locator('.room').nth(1).click();
    assert.equal(await page.locator('.cr-name').textContent(), 'Bathroom');
    await page.locator('.cr-name').click();
    assert.deepEqual(await page.evaluate(() => window.events), ['more-info climate.demo_bathroom_thermostat']);
    await page.evaluate(() => window.changeHome({ 'rooms.living.valve': 'sensor.demo_valve' }));
    await page.evaluate(() => {
      const { card } = window.testCard();
      card.hass = { ...card.hass, states: { ...card.hass.states, 'sensor.demo_valve': { state: '35' } } };
    });
    assert.match(await page.locator('.cr-do').textContent() ?? '', /35% open/);
    await page.locator('[data-v=valve]').click();
    assert.equal(await page.locator('.room b').first().textContent(), '35%');
    assert.deepEqual(await page.evaluate(() => window.calls), []);
  },
}];
