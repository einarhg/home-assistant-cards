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
        return found;
      });
      assert.deepEqual(problems, []);
    },
  };
}

export const SMOKE = 'binary_sensor.demo_smoke_detector_smoke';

/** Changes one entity's state. */
export const setState = (page: Page, id: string, state: string) => page.evaluate(({ id, state }) => {
  const { card } = window.testCard();
  const h = card.hass;
  card.hass = { ...h, states: { ...h.states, [id]: { ...h.states[id], state } } };
}, { id, state });
