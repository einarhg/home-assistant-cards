import assert from 'node:assert/strict';
import { setState } from './common.mts';
import type { Behavior } from './common.mts';

export const vacuumPanel: Behavior[] = [{
  name: 'late vacuum pictures cannot replace a newer image or restore a missing map', scenario: 'cleaning',
  async check(page) {
    const result = await page.evaluate(() => {
      const { card, root } = window.testCard();
      const h = card.hass;
      const loads: HTMLImageElement[] = [];
      const Original = window.Image;
      // Control only the preloads. The displayed image uses the normal fixture route.
      window.Image = class extends Original {
        override set src(url: string) {
          this.dataset.url = url;
          loads.push(this);
        }
      };
      const change = (name?: string) => {
        const attributes = name ? { entity_picture: '/api/image_proxy/' + name } : {};
        card.hass = { ...h, states: { ...h.states, 'image.demo_robot_live_map': { state: 'idle', attributes } } };
      };
      const image = () => root.querySelector<HTMLImageElement>('.map img')?.src.split('/').pop();
      try {
        change('first');
        change('second');
        loads[1]!.dispatchEvent(new Event('load'));
        loads[0]!.dispatchEvent(new Event('load'));
        const newest = image();
        change('third');
        change();
        loads[2]!.dispatchEvent(new Event('load'));
        return [newest, image() ?? null, root.querySelector('.map')?.textContent];
      } finally { window.Image = Original; }
    });
    assert.deepEqual(result, ['second', null, 'Map not available']);
  },
}, {
  name: 'attribute-only dock progress updates', scenario: 'dock-busy',
  async check(page) {
    await page.evaluate(() => {
      const {card} = window.testCard();
      const h = card.hass, id = 'vacuum.demo_robot_robot_cleaner', robot = h.states[id]!;
      card.hass = {...h, states:{...h.states,[id]:{...robot,attributes:{...robot.attributes,
        'base_station_working_status-2-18': JSON.stringify({progress:87})}}}};
    });
    assert.match(await page.locator('.side .st').first().textContent({timeout:1500}) ?? '', /87%/);
  },
}, {
  name: 'the enlarged map stays open through updates and shows the latest picture until it is tapped', scenario: 'cleaning',
  async check(page) {
    await page.locator('.map').click({ timeout: 2000 });
    await page.evaluate(() => {
      const { card } = window.testCard();
      const h = card.hass;
      card.hass = { ...h, states: { ...h.states, 'sensor.demo_robot_cleaning_area': { state: '1900' },
        'image.demo_robot_live_map': { state: 'idle', attributes: { entity_picture: '/api/image_proxy/newer' } } } };
    });
    assert.match(await page.locator('.side .sub').first().textContent() ?? '', /19\.0 m²/);
    assert.match(await page.locator('.zoom img').getAttribute('src', { timeout: 2000 }) ?? '', /newer$/);
    await page.locator('.zoom').click({ timeout: 2000 });
    await setState(page, 'sensor.demo_robot_cleaning_area', '1950');
    assert.equal(await page.locator('.zoom').count(), 0);
  },
}, {
  name: 'a message stays when what it reports redraws the page', scenario: 'docked',
  async check(page) {
    await page.locator('[data-a=locate]').click({ timeout: 2000 });
    await page.locator('.toast.on').waitFor({ timeout: 1000 });
    await setState(page, 'sensor.demo_robot_battery_level', '97');
    assert.match(await page.locator('.bat text').first().textContent() ?? '', /97/);
    assert.equal(await page.locator('.toast.on').textContent(), 'Robot is saying hello');
    await page.locator('.toast.on').waitFor({ state: 'detached', timeout: 4000 });
    await page.evaluate(() => { window.testCard().card.hass.callService = () => Promise.reject(new Error('refused')); });
    await page.locator('[data-a=opt]:not(.on)').first().click({ timeout: 2000 });
    await page.waitForFunction(() => window.testCard().root.querySelector('.toast.on')?.textContent === 'Command failed', undefined, { timeout: 1000 });
  },
}];
