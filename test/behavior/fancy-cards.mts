import assert from 'node:assert/strict';
import type { Behavior } from './common.mts';

export const fancyCards: Behavior[] = [{
  name: 'a room without a sensor shows what its thermostat reads, and says why it has no history', scenario: 'heating',
  async check(page) {
    await page.evaluate(() => window.changeHome({ chart: null, 'rooms.living.temperature': null, 'rooms.living.humidity': null }));
    const row = page.locator('.room', { hasText: 'Living room' });
    assert.equal(await row.locator('b').textContent(), '22.4°');
    assert.equal(await row.locator('.plot').textContent(), 'No sensor');
    assert.equal(await page.locator('.reading strong').textContent(), '22.4°');
    assert.match(await page.locator('.detail').textContent() ?? '', /this room has no sensor for it/);
    await page.locator('.target button').last().click();
    assert.match(await row.textContent() ?? '', /Target 22\.5°/);
  },
}, {
  name: 'a target just tapped is still sent when the card leaves the page', scenario: 'heating',
  async check(page) {
    await page.locator('[data-a=target][data-step="1"]').click({ timeout: 2000 });
    await page.evaluate(() => window.testCard().card.remove());
    await page.waitForTimeout(500);
    const calls = await page.evaluate(() => window.calls);
    assert.equal(calls.length, 1);
    assert.match(calls[0]!, /^climate\.set_temperature /);
  },
}, {
  name: 'the hour picked on the heating chart survives updates, also while the slider is held', scenario: 'heating',
  async check(page) {
    const slider = page.locator('.chart input');
    const label = page.locator('.reading span');
    const update = (current: number) => page.evaluate((current) => {
      const { card } = window.testCard();
      const id = 'climate.demo_living_room_thermostat';
      const h = card.hass;
      card.hass = { ...h, states: { ...h.states, [id]: { ...h.states[id]!, attributes: { ...h.states[id]!.attributes, current_temperature: current, temperature: current } } } };
    }, current);
    const box = (await slider.boundingBox())!;
    await page.mouse.move(box.x + box.width * .25, box.y + box.height / 2);
    await page.mouse.down();
    const element = await slider.elementHandle();
    await update(19);
    assert.ok(await element!.evaluate((el) => el.isConnected), 'the slider is not replaced under the finger');
    await page.mouse.move(box.x + box.width * .5, box.y + box.height / 2);
    const [hour, text] = [await slider.inputValue(), await label.textContent()];
    assert.match(text ?? '', /Hourly average/);
    await page.mouse.up();
    await page.locator('.target', { hasText: '19.0°' }).waitFor({ timeout: 1000 }); // the update that waited
    await update(18);
    await page.locator('.target', { hasText: '18.0°' }).waitFor({ timeout: 1000 });
    assert.deepEqual([await slider.inputValue(), await label.textContent()], [hour, text]);
    await slider.press('End');
    assert.equal(await label.textContent(), 'Temperature now');
    assert.deepEqual(await page.evaluate(() => window.calls), []);
  },
}, {
  name: 'the heating chart gives hourly averages for each reading, and a room opens its thermostat', scenario: 'heating',
  async check(page) {
    await page.locator('.chart input').fill('10');
    assert.match(await page.locator('.reading span').innerText(), /Hourly average/);
    assert.deepEqual(await page.evaluate(() => [window.events, window.calls]), [[], []]);
    await page.locator('[data-metric=humidity]').click();
    assert.equal(await page.locator('.room b').first().textContent(), '39%');
    assert.equal(await page.locator('[data-metric=valve]').count(), 0, 'no radiator in this home says how far it is open');
    await page.locator('.room').first().click();
    await page.evaluate(() => window.changeHome({ 'rooms.living.valve': 'sensor.demo_valve' }));
    await page.evaluate(() => {
      const { card } = window.testCard();
      card.hass = { ...card.hass, states: { ...card.hass.states, 'sensor.demo_valve': { state: '35' } } };
    });
    await page.locator('[data-metric=valve]').click();
    assert.equal(await page.locator('.room b').first().textContent(), '35%');
  },
}];
