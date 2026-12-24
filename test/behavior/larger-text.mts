// What people see who made the text on their phone larger, or everything on it: words stay whole and apart.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { largerText } from './common.mts';
import type { Behavior } from './common.mts';

/** An unfolded phone in portrait whose owner made everything larger: nearly square, and narrower than 600 pixels. */
const UNFOLDED = { width: 598, height: 719 };

/** Which of these things that show lie on each other, by ID. */
const collisions = (page: Page) => page.evaluate(() => {
  const { root } = window.testCard();
  const shown = Array.from(root.querySelectorAll('.rchip,.over>.bd:not(.bad,.warn)'), (el) => ({ el, box: el.getBoundingClientRect() })).filter(({ box }) => box.width);
  return shown.flatMap(({ el, box }, i) => shown.slice(i + 1).filter(({ box: other }) =>
    Math.min(box.right, other.right) - Math.max(box.left, other.left) > 1.5 && Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top) > 1.5)
    .map(({ el: other }) => `${el.id} ${other.id}`));
});

const has = (page: Page, ...layouts: string[]) => page.waitForFunction((names) => {
  const { card } = window.testCard();
  return names.every((name) => card.classList.contains(name));
}, layouts, { timeout: 3000 });

export const largerTextOnMap: Behavior[] = [{
  name: 'the buttons under the plan share a row, and their icons keep their shape', scenario: 'phone',
  async check(page) {
    for (const width of [360, 390, UNFOLDED.width]) {
      await page.setViewportSize({ width, height: 844 });
      const boxes = (selector: string) => page.locator(selector).evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
      const rows = new Set((await boxes('#rc-act button')).map(({ y }) => y));
      assert.ok(rows.size <= (width < 400 ? 2 : 1), `${rows.size} rows at ${width}`);
      for (const icon of await boxes('#rc-act ha-icon')) assert.equal(icon.width, icon.height);
    }
  },
}, {
  name: 'on an unfolded phone with larger text the plan is large, and its labels and badges are clear of each other', scenario: 'now',
  async check(page) {
    await page.setViewportSize(UNFOLDED);
    await largerText(page, 1.5);
    await has(page, 'medium', 'stacked', 'narrow');
    const { width, height } = (await page.locator('#plan').boundingBox())!;
    assert.ok(width > height && width > 0.7 * UNFOLDED.width, `${width} × ${height}`);
    for (const tab of ['home', 'climate', 'chores']) {
      await page.locator(`.low [data-tab=${tab}]`).click({ timeout: 3000 });
      assert.deepEqual(await collisions(page), [], tab);
    }
    await page.locator('.low [data-tab=home]').click({ timeout: 3000 });
    const [button, bar] = [(await page.locator('#rc-act button').first().boundingBox())!, (await page.locator('.low').boundingBox())!];
    assert.ok(button.y + button.height <= bar.y, 'the first buttons show');
  },
}, {
  name: 'where two lines don’t fit, a label keeps the name, or in Climate the reading, and has both again with room', scenario: 'now',
  async check(page) {
    const lines = () => page.evaluate(() => Array.from(window.testCard().root.querySelectorAll<HTMLElement>('.rchip'), (chip) =>
      ['.n', '.v'].filter((line) => chip.querySelector<HTMLElement>(line)!.offsetWidth).join('')));
    const before = await lines();
    await page.setViewportSize({ width: 390, height: 844 });
    await largerText(page, 1.5);
    await has(page, 'isport');
    const home = await lines();
    assert.ok(home.filter((l) => l === '.n').length > before.filter((l) => l === '.n').length);
    assert.ok(home.every((l) => l.startsWith('.n')), 'every room has its name');
    await page.locator('.low [data-tab=climate]').click({ timeout: 3000 });
    assert.ok((await lines()).includes('.v'));
    await page.locator('.low [data-tab=home]').click({ timeout: 3000 });
    await page.setViewportSize({ width: 1400, height: 1300 });
    await page.waitForFunction(() => !window.testCard().card.classList.contains('isport'), undefined, { timeout: 3000 });
    assert.deepEqual(await lines(), before);
  },
}, {
  name: 'larger text puts the panel below the plan, where it has room', scenario: 'now',
  async check(page) {
    await page.setViewportSize({ width: 884, height: 752 });
    await page.waitForFunction(() => window.testCard().card.matches('.medium:not(.stacked)'), undefined, { timeout: 3000 });
    await largerText(page, 1.5);
    await has(page, 'stacked', 'narrow');
  },
}];

/** Text that is wider than the element it is in, or than the screen. */
const tooWide = (page: Page, selector: string) => page.locator(selector).evaluateAll((all) => all.filter((el) => {
  const { left, right } = el.getBoundingClientRect();
  return el.scrollWidth > el.clientWidth + 1 || left < 0 || right > innerWidth;
}).map((el) => el.textContent));

export const largerTextOnRobot: Behavior[] = [{
  name: 'with larger text the robot’s name, what it does and its choices are whole', scenario: 'docked',
  async check(page) {
    for (const width of [360, UNFOLDED.width]) {
      await page.setViewportSize({ width, height: UNFOLDED.height });
      if (width === 360) await largerText(page, 1.5);
      assert.deepEqual(await tooWide(page, '.h1,.h2,.chip,.st,.seg button,.pb'), [], String(width));
    }
  },
}];

export const largerTextOnHealth: Behavior[] = [{
  name: 'the filters of Home health fill their rows, with larger text too', scenario: 'health',
  async check(page) {
    const rows = () => page.locator('nav').evaluate((nav) => {
      const end = nav.getBoundingClientRect().right;
      const rights = new Map<number, number>();
      for (const { top, right } of Array.from(nav.children, (button) => button.getBoundingClientRect())) rights.set(top, Math.max(rights.get(top) ?? 0, right));
      return [...rights.values()].map((right) => Math.round(end - right));
    });
    await page.setViewportSize(UNFOLDED);
    assert.deepEqual(await rows(), [4]);
    await largerText(page, 1.5);
    assert.deepEqual(await rows(), [4]);
    await page.setViewportSize({ width: 360, height: 740 });
    assert.deepEqual(await rows(), [4, 4]);
    assert.deepEqual(await tooWide(page, 'nav button'), []);
  },
}];
