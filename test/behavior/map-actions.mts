// The home's buttons and the player in the side panel of the Home Map.
import assert from 'node:assert/strict';
import { setState, singleTap } from './common.mts';
import type { Behavior } from './common.mts';

export const mapActions: Behavior[] = [
  singleTap('[data-action="script.demo_goodnight"]', 'Goodnight', 'script.turn_on {"entity_id":"script.demo_goodnight"}', 'now'),
  singleTap('[data-action="script.demo_open_downstairs_door"]', 'Downstairs', 'script.turn_on {"entity_id":"script.demo_open_downstairs_door"}', 'now'),
  // It runs there, so a tap stops it.
  singleTap('[data-action="script.demo_open_downstairs_door"]', 'Downstairs', 'script.turn_off {"entity_id":"script.demo_open_downstairs_door"}', 'day-busy'),
  {
    name: 'a pending or rejected script produces no success toast', scenario: 'now',
    async check(page) {
      const result = await page.evaluate(async () => {
        const { card, root } = window.testCard();
        const visible = () => !!root.querySelector('.toast.on');
        let reject: ((reason: Error) => void) | undefined;
        card.hass.callService = () => new Promise<void>((_, fail) => { reject = fail; });
        window.testElement(root, '[data-action="script.demo_goodnight"]', HTMLButtonElement).click();
        await Promise.resolve();
        const pending = visible();
        if (!reject) throw new Error('Service was not called');
        reject(new Error('simulated service failure'));
        await new Promise(requestAnimationFrame);
        return [pending, root.querySelector('.toast.on')?.textContent];
      });
      assert.deepEqual(result, [false, 'Command failed']);
    },
  },
  {
    name: 'the speaker that plays shows, also when it isn’t the main one', scenario: 'townhouse',
    async check(page) {
      const name = page.locator('#rc-mu .pl-k');
      assert.match(await name.textContent() ?? '', /Kitchen/);
      await setState(page, 'media_player.kitchen', 'idle');
      await setState(page, 'media_player.bedroom', 'playing');
      assert.match(await name.textContent() ?? '', /Now playing · Bedroom/);
      await page.locator('#rc-mu [data-pl=pp]').click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['media_player.media_play_pause {"entity_id":"media_player.bedroom"}']);
    },
  },
];
