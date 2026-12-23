// Shared by the checks of what happens when a card is used. No HA credentials or live services.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';

export interface Behavior {
  scenario: string;
  name: string;
  check(page: Page): Promise<void>;
}

export function singleTap(selector: string, label: string, expected: string): Behavior {
  return {
    name: `one tap on ${label} sends exactly one command`,
    scenario: 'morning-busy',
    async check(page) {
      const button = page.locator(selector);
      assert.equal(await button.count(), 1);
      assert.ok((await button.textContent())?.includes(label));
      await button.click({ timeout: 3000 });
      assert.deepEqual(await page.evaluate(() => window.calls), [expected]);
    },
  };
}

/** The wall panel's rule: at its size nothing scrolls or leaves the screen, and all you tap is big enough for a finger. */
export function fitsPanel(scenario: string): Behavior {
  return {
    name: `${scenario} fits the wall panel, with buttons big enough to tap`, scenario,
    async check(page) {
      const problems = await page.evaluate(() => {
        const found: string[] = [];
        const look = (root: ParentNode) => root.querySelectorAll('*').forEach((el) => {
          if (el.shadowRoot && el.localName !== 'ha-icon') look(el.shadowRoot);
          const box = el.getBoundingClientRect();
          const name = `${el.localName}.${el.getAttribute('class')} ${el.textContent?.trim().slice(0, 20)}`;
          if (['auto', 'scroll'].includes(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1) found.push('scrolls: ' + name);
          if (!box.width || !el.matches('button,[data-act],[data-lamp],#lsl,#warm')) return;
          if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) found.push('off screen: ' + name);
          if (Math.min(box.width, box.height) < 43.9) found.push(`small (${Math.round(box.width)} × ${Math.round(box.height)}): ${name}`);
        });
        look(window.testCard().root);
        const words = document.createRange();
        const clock = window.testCard().root.querySelector('.clk');
        if (clock) words.selectNodeContents(clock);
        const chips = Array.from(window.testCard().root.querySelectorAll('.chips .chip'), (chip) => chip.getBoundingClientRect().left);
        if (clock && words.getBoundingClientRect().right > Math.min(...chips)) found.push(`the clock runs into the chips: ${clock.textContent}`);
        return found;
      });
      assert.deepEqual(problems, []);
    },
  };
}

type Place = readonly [x: number, y: number];
/**
 * Drags a finger over an element, from one place in it to another (parts of its size). These are the touches of a phone: a mouse,
 * or an event made in the page, doesn't show that a finger belongs to what it touched first. `held` runs before it lets go.
 */
export async function swipe(page: Page, selector: string, from: Place, to: Place, held?: () => Promise<unknown>) {
  const box = (await page.locator(selector).first().boundingBox())!;
  const at = ([x, y]: Place) => ({ x: box.x + box.width * x, y: box.y + box.height * y });
  const [start, end] = [at(from), at(to)];
  const client = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', part?: number) => client.send('Input.dispatchTouchEvent', {
    type, touchPoints: part == null ? [] : [{ x: start.x + (end.x - start.x) * part, y: start.y + (end.y - start.y) * part }],
  });
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  // Sent together: on a busy computer a pause between them would be a hold.
  await Promise.all([touch('touchStart', 0), ...Array.from({ length: 10 }, (_, i) => touch('touchMove', (i + 1) / 10))]);
  await held?.();
  await page.waitForTimeout(120); // a finger that stops first starts no scrolling on its own
  await touch('touchEnd');
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await client.detach();
}

export const SMOKE = 'binary_sensor.demo_smoke_detector_smoke';

/** Changes one entity's state. */
export const setState = (page: Page, id: string, state: string) => page.evaluate(({ id, state }) => {
  const { card } = window.testCard();
  const h = card.hass;
  card.hass = { ...h, states: { ...h.states, [id]: { ...h.states[id], state } } };
}, { id, state });
