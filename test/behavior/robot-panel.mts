import assert from 'node:assert/strict';
import { setState } from './common.mts';
import type { Behavior } from './common.mts';

export const robotPanel: Behavior[] = [{
  name: 'a message stays when what it reports redraws the popup', scenario: 'dock',
  async check(page) {
    await page.locator('[data-a=locate]').click({ timeout: 2000 });
    await page.locator('.toast.on').waitFor({ timeout: 1000 });
    await setState(page, 'binary_sensor.demo_robot_mop_status', 'off');
    assert.match(await page.locator('.note').textContent() ?? '', /^Mop pads not attached/);
    assert.equal(await page.locator('.toast.on').textContent(), 'Robot is saying hello');
    await page.locator('.toast.on').waitFor({ state: 'detached', timeout: 4000 });
  },
}, {
  name: 'a setting shows as picked at once, and goes back when Home Assistant refuses it', scenario: 'settings',
  async check(page) {
    const silent = page.locator('[data-a=opt]', { hasText: 'Silent' });
    const carpet = page.locator('[data-a=tog]', { hasText: 'Carpet boost' });
    await silent.click({ timeout: 2000 });
    await carpet.click({ timeout: 2000 });
    assert.deepEqual([await silent.getAttribute('aria-pressed'), await carpet.getAttribute('data-on')], ['true', 'false']);
    assert.deepEqual(await page.evaluate(() => window.calls), [
      'select.select_option {"entity_id":"select.demo_robot_mode","option":"Silent"}', 'switch.turn_off {"entity_id":"switch.demo_robot_carpet_boost"}',
    ]);
    await page.evaluate(() => { window.testCard().card.hass.callService = () => Promise.reject(new Error('refused')); });
    await page.locator('[data-a=opt]', { hasText: 'Strong' }).click({ timeout: 2000 });
    await page.waitForFunction(() => window.testCard().root.querySelector('.toast.on')?.textContent === 'Command failed', undefined, { timeout: 1000 });
    assert.notEqual(await page.locator('[data-a=opt]', { hasText: 'Strong' }).getAttribute('aria-pressed'), 'true');
  },
}];
