import assert from 'node:assert/strict';
import { fitsPhone, inNoTime, swipe } from './common.mts';
import type { Behavior } from './common.mts';

export const lightsPanel: Behavior[] = [
  fitsPhone('now'),
  {
    name: 'keyboard can dim a room and open it without changing a second light', scenario: 'now',
    async check(page) {
      const slider = page.locator('.rooms [data-rooms=bar]').first().getByRole('slider');
      assert.equal(await slider.getAttribute('tabindex'), '0');
      assert.equal(await slider.locator('button').count(), 0);
      await slider.press('End');
      await slider.press('ArrowLeft');
      await slider.press('Home');
      await slider.press('ArrowRight');
      await slider.press('Enter');
      const calls = await page.evaluate(() => window.calls);
      assert.equal(calls.length, 4);
      assert.match(calls[1]!, /"brightness_pct":98/);
      assert.match(calls[2]!, /light.turn_off/);
      assert.match(calls[3]!, /"brightness_pct":2/);
      await page.locator('#s-room .rt b', { hasText: 'Kitchen' }).waitFor();
    },
  },
  {
    name: 'picking a room changes no light and survives updates, on a phone with a way back', scenario: 'now',
    async check(page) {
      const room = page.locator('#s-room .rt b');
      assert.equal(await room.textContent(), 'Living room');
      await page.locator('.rooms [data-i="0"].lvb').click();
      assert.equal(await room.textContent(), 'Kitchen');
      await page.evaluate(() => {
        const { card } = window.testCard();
        card.hass = { ...card.hass, states: {} };
      });
      assert.equal(await room.textContent(), 'Kitchen');
      assert.equal(await page.locator('.rooms .sel').getAttribute('data-i'), '0');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('#s-list').waitFor({ state: 'hidden', timeout: 3000 });
      await page.locator('[data-a=back]').click();
      assert.ok(await page.locator('#s-list').isVisible());
      await page.locator('#s-room').waitFor({ state: 'hidden', timeout: 3000 });
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  {
    name: 'a row switches its room and lamps, and dims only the lamps that can', scenario: 'now',
    async check(page) {
      const calls = () => page.evaluate(() => window.calls.splice(0));
      await page.locator('[data-rooms=lamp][title=Mirror]').click();
      await page.evaluate(() => {
        const { card } = window.testCard();
        const h = card.hass;
        const on = (id: string) => ({ ...h.states[id], state: 'on', attributes: { ...h.states[id]?.attributes, brightness: 100 } });
        const ids = ['light.demo_hue_smart_plug_1', 'light.demo_bathroom_ceiling', 'light.demo_color_temperature_light_1_2', 'light.demo_color_temperature_light_2_2'];
        card.hass = { ...h, states: { ...h.states, ...Object.fromEntries(ids.map((id) => [id, on(id)])) } };
      });
      assert.deepEqual(await calls(), ['light.turn_on {"entity_id":["light.demo_hue_smart_plug_1"]}']);
      const bar = page.locator('.rooms [data-i="4"].lvb');
      const box = (await bar.boundingBox())!;
      await page.mouse.move(box.x + box.width * .6, box.y + 8);
      await inNoTime(page, async () => {
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * .8, box.y + 8, { steps: 4 });
        await page.mouse.up();
      });
      assert.equal(await page.locator('#s-room .rt b').textContent(), 'Living room', 'a drag opens no room');
      const [dim, ...rest] = await calls();
      assert.match(dim!, /color_temperature_light_2_2.*color_temperature_light_1_2.*"brightness_pct":80/);
      assert.doesNotMatch(dim!, /smart_plug/);
      assert.deepEqual(rest, []);
      await page.waitForTimeout(900); // the bar keeps the new level until HA has had time to report it
      await bar.locator('[data-rooms=switch]').click();
      const [off] = await calls();
      assert.match(off!, /turn_off.*light\.demo_bathroom"/);
    },
  },
  {
    name: 'a finger dims a room in the list like a mouse does, and opens nothing', scenario: 'now', finger: true,
    async check(page) {
      await swipe(page, '.rooms [data-i="0"].lvb', [.45, .3], [.7, .3]);
      const [dim, ...rest] = await page.evaluate(() => window.calls);
      assert.match(dim ?? 'nothing sent', /light\.turn_on .*"brightness_pct":(?:69|70|71)/);
      assert.deepEqual(rest, []);
      assert.equal(await page.locator('#s-room .rt b').textContent(), 'Living room', 'a drag opens no room');
    },
  },
  {
    name: 'a group membership change cancels an adjustment before release', scenario: 'room-hallway',
    async check(page) {
      await page.locator('[data-light=adjust][data-n="0"]').click({ timeout: 2000 });
      const box = (await page.locator('.adjust [data-lv=brightness]').boundingBox())!;
      await page.mouse.move(box.x + box.width / 3, box.y + box.height / 2);
      await page.mouse.down();
      assert.equal(await page.locator('.adjust [data-lv=brightness].drag').count(), 1);
      await page.evaluate(() => {
        const { card } = window.testCard();
        const h = card.hass, id = 'light.demo_hallway';
        const group = h.states[id]!;
        card.hass = { ...h, states: { ...h.states, [id]: {
          ...group, attributes: { ...group.attributes, entity_id: ['light.demo_hue_color_lamp_3'] },
        } } };
      });
      await page.mouse.up();
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  {
    name: 'the open room, its row and its panel say the same, and Escape or a tap beside it closes the panel', scenario: 'now',
    async check(page) {
      const text = (selector: string) => page.locator(selector).textContent();
      const level = await text('.lamps .all .lvb-v');
      assert.match(level ?? '', /^\d+%$/);
      assert.equal(await text('.rooms .sel .lvb-v'), level);
      assert.ok((await text('.room .rt span'))?.endsWith(`· ${level}`));
      const panel = page.locator('.adjust');
      for (const close of [() => page.keyboard.press('Escape'), () => page.mouse.click(5, 5), () => panel.locator('.x').click()]) {
        await page.locator('[data-light=adjust][data-n=all]').click();
        assert.ok(await panel.isVisible());
        await close();
        await panel.waitFor({ state: 'detached', timeout: 2000 });
      }
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  {
    name: 'cancel and lost capture restore the warmth value and allow further updates', scenario: 'adjust-lamp',
    async check(page) {
      const result = await page.evaluate(() => {
        const { card, root } = window.testCard();
        const bar = () => window.testElement(root, '.adjust [data-lv=ctk]', HTMLElement);
        const value = () => bar().querySelector('.lvb-v')?.textContent;
        const values = [value()];
        for (const end of ['pointercancel', 'lostpointercapture']) {
          const slider = bar();
          const fire = (type: string) => slider.dispatchEvent(new PointerEvent(type, {
            bubbles: true, pointerId: 1, isPrimary: true, clientX: slider.getBoundingClientRect().right,
          }));
          fire('pointerdown');
          if (value() === values[0]) throw new Error('Warmth preview did not start');
          fire(end);
          values.push(value());
        }
        const h = card.hass, id = 'light.demo_hue_color_lamp_3';
        card.hass = { ...h, states: { ...h.states, [id]: {
          state: 'on', attributes: { ...h.states[id]!.attributes, color_temp_kelvin: 3000 },
        } } };
        return [values, value(), window.calls];
      });
      assert.deepEqual(result, [['2028K', '2028K', '2028K'], '3000K', []]);
    },
  },
];
