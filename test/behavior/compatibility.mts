import assert from 'node:assert/strict';
import { earlier } from '../earlier.mts';
import { keepSaved } from './home-settings.mts';
import type { Behavior } from './common.mts';

export const compatibility: Behavior[] = earlier.map(({ release, card, status, settings }) => ({
  name: 'version ' + release + ' dashboard and private module survive a settings edit',
  scenario: 'washer-ready',
  async check(page) {
    const mount = (config: Record<string, string>, document: unknown) => page.evaluate(async ({ config, document }) => {
      const states = { 'sensor.demo_power': { state: '0' }, 'sensor.demo_drum': { state: '112' }, 'sensor.demo_cycle': { state: 'ready' } };
      await window.mount(config.type!.slice(7), config, states, { user: { id: 'editor', is_admin: true }, settings: document });
    }, { config, document });
    const draw = async (document: unknown) => {
      await mount(card, document);
      await page.locator('.status').filter({ hasText: status }).waitFor({ state: 'attached', timeout: 3000 });
    };
    await draw(settings);
    await mount({ type: 'custom:home-settings-card' }, settings);
    await keepSaved(page);
    await page.locator('[data-a=rooms]').click();
    await page.locator('[data-room=utility]').click();
    await page.locator('input[name=name]').fill('Laundry');
    await page.locator('[data-a=save]').click();
    await page.locator('.saved').waitFor();
    const saved = await page.evaluate(() => window.settings);
    assert.deepEqual(saved, { ...settings, rooms: { utility: { name: 'Laundry' } } });
    await draw(saved);
  },
}));
