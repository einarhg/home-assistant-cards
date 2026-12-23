import assert from 'node:assert/strict';
import type { Behavior } from './common.mts';

export const lightsPanel: Behavior[] = [
  {
    name: 'picking a room changes no light and survives updates, on a phone with a way back', scenario: 'now',
    async check(page) {
      const room = page.locator('#s-room .rt b');
      assert.equal(await room.textContent(), 'Living room');
      await page.locator('.rows [data-i="0"].lvb').click();
      assert.equal(await room.textContent(), 'Kitchen');
      await page.evaluate(() => {
        const { card } = window.testCard();
        card.hass = { ...card.hass, states: {} };
      });
      assert.equal(await room.textContent(), 'Kitchen');
      assert.equal(await page.locator('.rows .sel').getAttribute('data-i'), '0');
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
      await page.locator('[data-a=lamp][title=Mirror]').click();
      await page.evaluate(() => {
        const { card } = window.testCard();
        const h = card.hass;
        const on = (id: string) => ({ ...h.states[id], state: 'on', attributes: { ...h.states[id]?.attributes, brightness: 100 } });
        const ids = ['light.demo_hue_smart_plug_1', 'light.demo_bathroom_ceiling', 'light.demo_color_temperature_light_1_2', 'light.demo_color_temperature_light_2_2'];
        card.hass = { ...h, states: { ...h.states, ...Object.fromEntries(ids.map((id) => [id, on(id)])) } };
      });
      assert.deepEqual(await calls(), ['light.turn_on {"entity_id":"light.demo_hue_smart_plug_1"}']);
      const bar = page.locator('.rows [data-i="4"].lvb');
      const box = (await bar.boundingBox())!;
      await page.mouse.move(box.x + box.width * .6, box.y + 8);
      // Sent together: on a busy computer a pause between them would be a hold, which opens the room.
      await Promise.all([page.mouse.down(), page.mouse.move(box.x + box.width * .8, box.y + 8, { steps: 4 })]);
      await page.mouse.up();
      assert.equal(await page.locator('#s-room .rt b').textContent(), 'Living room', 'a drag opens no room');
      const [dim, ...rest] = await calls();
      assert.match(dim!, /bathroom_ceiling.*"brightness_pct":80/);
      assert.doesNotMatch(dim!, /smart_plug/);
      assert.deepEqual(rest, []);
      await page.waitForTimeout(900); // the bar keeps the new level until HA has had time to report it
      await bar.locator('[data-a=switch]').click();
      const [off] = await calls();
      assert.match(off!, /turn_off.*smart_plug_1/);
    },
  },
  {
    name: 'a group membership change cancels an adjustment before release', scenario: 'now',
    async check(page) {
      await page.locator('.lt[data-e="light.demo_hallway"] [data-a=sheet]').click({ timeout: 2000 });
      const box = (await page.locator('#s-sheet [data-lv=bri]').boundingBox())!;
      await page.mouse.move(box.x + box.width / 3, box.y + box.height / 2);
      await page.mouse.down();
      assert.equal(await page.locator('#s-sheet [data-lv=bri].drag').count(), 1);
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
      assert.equal(await page.locator('#s-sheet .sheet').count(), 0);
    },
  },
  {
    name: 'cancel and lost capture restore the warmth value and allow further updates', scenario: 'sheet-lamp',
    async check(page) {
      const result = await page.evaluate(() => {
        const { card, root } = window.testCard();
        const bar = () => window.testElement(root, '#s-sheet [data-lv=ctk]', HTMLElement);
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
        const h = card.hass, id = bar().dataset.e!;
        card.hass = { ...h, states: { ...h.states, [id]: {
          state: 'on', attributes: { ...h.states[id]!.attributes, color_temp_kelvin: 3000 },
        } } };
        return [values, value(), window.calls];
      });
      assert.deepEqual(result, [['2028K', '2028K', '2028K'], '3000K', []]);
    },
  },
];
