import assert from 'node:assert/strict';
import { fitsPhone, inNoTime, swipe } from './common.mts';
import type { Behavior } from './common.mts';

export const lightsPanel: Behavior[] = [{
  name: 'the window of a lamp is called after it, and after a bulb while that is picked', scenario: 'adjust-bulbs',
  async check(page) {
    const name = () => page.locator('dialog.adjust').getAttribute('aria-label');
    const lamp = await name(), bulb = page.locator('.bulbs button[aria-pressed=false]:enabled').first(), its = await bulb.getAttribute('aria-label');
    assert.ok(lamp);
    await bulb.click();
    assert.equal(await name(), its);
  },
}, 
  fitsPhone('now'),
  {
    name: 'lamp buttons stay finger sized in a crowded room', scenario: 'now',
    async check(page) {
      await page.setViewportSize({ width: 360, height: 740 });
      const lamps = page.locator('.rooms .lamp');
      await lamps.first().waitFor();
      assert.ok(await lamps.evaluateAll((buttons) => buttons.every((button) => button.getBoundingClientRect().width >= 40)));
    },
  },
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
      await page.locator('#s-list').waitFor({ state: 'hidden' });
      await page.locator('[data-a=back]').click();
      assert.ok(await page.locator('#s-list').isVisible());
      await page.locator('#s-room').waitFor({ state: 'hidden' });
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
    name: 'the only lamp that goes with a room is on top, and one on its own below', scenario: 'room-one-apart',
    async check(page) {
      const names = (section: number) => page.locator('.room .sec').nth(section).locator('.lvb-n').allTextContents();
      assert.deepEqual([await names(0), await names(1)], [['Ceiling'], ['TableOn its own']]);
      await page.locator('.room .sec').nth(1).locator('[data-light=switch]').first().click();
      assert.match((await page.evaluate(() => window.calls)).join(), /^light\.turn_o/);
    },
  },
  {
    name: 'the scenes used most are right below the room’s light, and More has the rest', scenario: 'now',
    async check(page) {
      await page.locator('.rooms .lvb', { hasText: 'Living room' }).locator('.lvb-n').click();
      const scenes = page.locator('.room .lamps:has(>.all)+.scn [data-light=scene]:visible');
      const more = page.locator('.room .scn summary');
      assert.equal(await scenes.count(), 3);
      assert.equal(await more.textContent(), 'More');
      await more.click();
      assert.equal(await scenes.count(), 8);
      await more.click();
      assert.equal(await scenes.count(), 3);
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
      await page.locator('[data-light=adjust][data-n="0"]').click();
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
    name: 'a lamp is set as a whole until one of its bulbs is picked, and as a whole again the next time', scenario: 'adjust-bulbs',
    async check(page) {
      const bulbs = ['6', '8', '5', '7'].map((n) => `light.demo_extended_color_light_${n}`);
      const menu = page.locator('.adjust'), picked = menu.locator('.bulbs [aria-pressed=true]');
      const sent = () => page.evaluate(() => window.calls.splice(0).map((call) => [...call.matchAll(/light\.demo_\w+/g)].map(([id]) => id)));
      assert.equal(await picked.textContent(), 'All');
      assert.equal(await menu.locator('.bulbs button').count(), 5);
      await menu.getByRole('button', { name: 'Blue' }).click();
      assert.deepEqual((await sent()).flat().sort(), [...bulbs].sort());

      await menu.locator('.bulbs button').nth(2).click();
      assert.equal(await picked.textContent(), '2');
      assert.deepEqual(await sent(), [], 'picking one changes nothing');
      await menu.getByRole('button', { name: 'Blue' }).click();
      await menu.getByRole('button', { name: 'Candle' }).click();
      await menu.getByRole('slider', { name: 'Brightness' }).press('ArrowRight');
      // Another bulb shows at once, also when the last one has just been dimmed.
      await menu.locator('.bulbs button').nth(3).click();
      assert.equal(await picked.textContent(), '3');
      await menu.locator('[data-light=power]').click();
      assert.deepEqual(await sent(), [[bulbs[1]], [bulbs[1]], [bulbs[1]], [bulbs[2]]]);

      await page.keyboard.press('Escape');
      await menu.waitFor({ state: 'detached' });
      await page.locator('[data-light=adjust][data-n="0"]').click();
      assert.equal(await picked.textContent(), 'All');
    },
  },
  {
    name: 'a bulb that left its lamp is no longer picked, and one that blinks shows which it is', scenario: 'adjust-bulb',
    async check(page) {
      const picked = page.locator('.adjust .bulbs [aria-pressed=true]');
      assert.equal(await picked.textContent(), '2');
      assert.ok(await page.locator('.adjust .bulbs button').nth(4).isDisabled(), 'an offline one can’t be picked');
      await page.locator('.adjust [data-light=blink]').click();
      await page.locator('.adjust [data-lv=brightness]').press('ArrowRight'); // the panel isn't drawn again for a moment after that
      const [call, dimmed] = await page.evaluate(() => window.calls);
      assert.match(dimmed!, /brightness_pct/);
      assert.match(call!, /light\.demo_extended_color_light_8.*"flash":"short"|"flash":"short".*light\.demo_extended_color_light_8/);
      await page.evaluate(() => {
        const { card, root } = window.testCard(), { 'light.demo_extended_color_light_8': _gone, ...states } = card.hass.states;
        card.hass = { ...card.hass, states };
        root.querySelector<HTMLElement>('.adjust [data-light=white]')!.click();
      });
      assert.equal((await page.evaluate(() => window.calls)).length, 2, 'a tap never sets more than the panel shows');
      await page.waitForFunction(() => window.testCard().root.querySelector('.adjust .bulbs [aria-pressed=true]')?.textContent === 'All', null);
    },
  },
  {
    name: 'the ring on a scale is where the finger is, and its colour strength keeps the hue', scenario: 'adjust-bulbs',
    async check(page) {
      const at = async (what: string, part: number) => {
        const bar = page.locator(`.adjust [data-lv=${what}]`), box = (await bar.boundingBox())!;
        const x = box.x + box.height / 2 + (box.width - box.height) * part;
        await page.mouse.move(x, box.y + box.height / 2);
        await page.mouse.down();
        const ring = await bar.evaluate((el) => {
          const mark = el.querySelector('b')!;
          for (const move of mark.getAnimations()) move.finish();
          const { left, width } = mark.getBoundingClientRect();
          return left + width / 2;
        });
        await page.mouse.up();
        assert.ok(Math.abs(ring - x) < 2, `${what}: the ring is at ${ring}, the finger at ${x}`);
      };
      await at('colour', 0.5);
      await at('strength', 0.25);
      const calls = await page.evaluate(() => window.calls.map((call) => JSON.parse(call.match(/"hs_color":(\[[^\]]*\])/)![1]!) as number[]));
      const [[hue, kept], [same, strength]] = calls as [[number, number], [number, number]];
      assert.deepEqual([kept, same], [66, 37]);
      // A step of the strength is a pixel wide, and engines round where the bar is.
      assert.ok(Math.abs(hue - 180) <= 2 && Math.abs(strength - 25) <= 1, `${hue}, ${strength}`);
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
        await panel.waitFor({ state: 'detached' });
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
        const value = () => bar().parentElement?.querySelector('output')?.textContent;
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
