// The tabs of the Home Map, as many as a home has: each that shows keeps its name, and the ones without room are behind More.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { largerText, resize } from './common.mts';
import type { Behavior } from './common.mts';

const SIZES = [[320, 640], [390, 844], [600, 900], [768, 1024], [1024, 768], [1400, 900]] as const;
const more = (page: Page) => page.locator('.panels:visible [data-moretabs]'), menu = (page: Page) => page.locator('dialog.more-tabs[open]');
/** What the bar shows, and what is left for the rest of the top bar. */
const look = (page: Page) => page.evaluate(() => {
  const { root } = window.testCard();
  const nav = [...root.querySelectorAll('.panels')].find((one) => one.clientWidth)!;
  const box = (el: Element) => { const { left, right, top, width, height } = el.getBoundingClientRect(); return { left, right, top: Math.round(top), width, height }; };
  return {
    chip: box(root.querySelector('#alc')!).right, sum: box(root.querySelector('#sum')!).width,
    shown: [...nav.querySelectorAll<HTMLElement>('button')].filter((el) => el.offsetWidth).map((el) => {
      const all = box(el), name = el.querySelector('span')!, text = box(name);
      const cut = text.left < all.left - 1 || text.right > all.right + 1 || name.scrollWidth > name.clientWidth + 1;
      return { tab: el.dataset.tab ?? 'more', open: el.hasAttribute('aria-current'), cut, text: name.textContent, ...all };
    }),
    hidden: [...nav.querySelectorAll<HTMLElement>('[data-tab][hidden]')].map((el) => el.dataset.tab!),
  };
});
/** Opens a tab the way somebody does: in the bar, or behind More. */
async function open(page: Page, name: string) {
  const tab = page.locator(`.panels:visible [data-tab="${name}"]`);
  if (await tab.isVisible()) return tab.click();
  await more(page).click();
  await menu(page).locator(`[data-tab="${name}"]`).click();
}
const collection = (id: string, name: string) => ({ id, name, map: true, icon: 'mdi:sprout', sections: [{ name: 'Garage', devices: ['dryer'] }] });
const LONG = [collection('garden', 'Garden and greenhouse'), collection('cellar', 'Wine cellar'), collection('holiday', 'While we are away'), collection('guests', 'For our guests')];

export const mapTabs: Behavior[] = [
  ...([['en', 1], ['en', 1.5], ['is', 1], ['de', 1], ['is', 1.5]] as const).map(([language, scale]): Behavior => ({
    name: `six tabs: each that shows keeps its name on every screen, the others are behind More, and the open one always shows (${language}, text × ${scale})`,
    scenario: 'townhouse',
    async check(page) {
      const size = page.viewportSize()!;
      await page.evaluate((language) => window.changeHome({ 'home.language': language }), language);
      if (scale > 1) await largerText(page, scale);
      for (const [width, height] of SIZES) {
        await resize(page, width, height);
        for (const name of ['security', 'chores', 'home']) {
          await open(page, name);
          const where = `${width} pixels, ${name}`, { shown, hidden, chip, sum } = await look(page);
          assert.equal(shown.filter(({ tab }) => tab !== 'more').length + hidden.length, 6, where);
          assert.equal(shown.some(({ tab }) => tab === 'more'), hidden.length > 0, where);
          assert.equal(shown.find((one) => one.open)?.tab, name, where);
          assert.equal(new Set(shown.map(({ top }) => top)).size, 1, `${where}: they are on more than one line`);
          for (const one of shown) {
            assert.ok(one.text && !one.cut && one.left >= 0 && one.right <= width + 1 && one.width >= 43.9 && one.height >= 43.9, `${where}: ${JSON.stringify(one)}`);
          }
          assert.ok(chip <= width && sum >= 90, `${where}: the button for warnings ends at ${chip}, the summary has ${sum}`);
        }
      }
      await page.setViewportSize(size);
    },
  })),
  {
    name: 'one tab has no bar, a few have no More, and with ten every one is reached, in the order of the home', scenario: 'townhouse',
    async check(page) {
      const tabs = ['home', 'lights', 'climate', 'chores', 'security', 'energy'], ids = LONG.map(({ id }) => id);
      const home = (tabs: string[], own: typeof LONG) => page.evaluate(([tabs, own]) => window.changeHome({ 'home.tabs': tabs, 'home.collections': own }), [tabs, own] as const);
      await resize(page, 390, 844);
      await home(['home'], []);
      assert.equal(await page.locator('.panels').count(), 0);
      await home(tabs.slice(0, 4), []);
      assert.deepEqual([(await look(page)).hidden, await more(page).isVisible()], [[], false]);
      await home(tabs, LONG);
      for (const [width, height] of [[390, 844], [1024, 768], [1400, 900]] as const) {
        await resize(page, width, height);
        const { shown, hidden } = await look(page);
        assert.ok(shown.length > 1 && hidden.length, `${width}`);
        await more(page).click();
        assert.deepEqual(await menu(page).locator('button').evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.tab)), hidden);
        assert.deepEqual([...tabs, ...ids].filter((id) => hidden.includes(id)), hidden, 'in their own order');
        const box = (await menu(page).boundingBox())!;
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, `${width}: the menu is on the screen`);
        await page.keyboard.press('Escape');
        for (const id of [...ids, 'energy', 'home']) {
          await open(page, id);
          assert.equal(await page.locator('.panels:visible [aria-current]').getAttribute('data-tab'), id);
          assert.equal(await menu(page).count(), 0);
        }
      }
    },
  },
  {
    name: 'going back to a tab changes no rule of the style, which would cost the browser a look at the whole page', scenario: 'evening',
    async check(page) {
      const changes = await page.evaluate(async () => {
        const { root } = window.testCard(), { insertRule, deleteRule } = CSSStyleSheet.prototype;
        let n = 0;
        CSSStyleSheet.prototype.insertRule = function (...all) { n++; return insertRule.apply(this, all); };
        CSSStyleSheet.prototype.deleteRule = function (...all) { n++; return deleteRule.apply(this, all); };
        const go = (tab: string) => { [...root.querySelectorAll<HTMLElement>(`.panels [data-tab=${tab}]`)].find((el) => el.offsetWidth)!.click(); };
        const round = () => ['climate', 'lights'].forEach(go); // on the two others the robot steps aside, each as far as it has to
        round();
        n = 0;
        round();
        Object.assign(CSSStyleSheet.prototype, { insertRule, deleteRule });
        return n;
      });
      assert.equal(changes, 0);
      assert.ok(await page.locator('#over [data-reach]').count(), 'and small buttons still take a tap beside them');
    },
  },
  {
    name: 'More works with keys alone, gives the keyboard back, and Back and a link lead to what is behind it', scenario: 'townhouse',
    async check(page) {
      await resize(page, 320, 640);
      const active = () => page.evaluate(() => { const el = window.testCard().root.activeElement as HTMLElement | null; return el?.dataset.tab ?? (el?.hasAttribute('data-moretabs') ? 'more' : ''); });
      const { hidden } = await look(page), target = hidden.at(-1)!;
      await more(page).focus();
      await page.keyboard.press('Enter');
      assert.equal(await active(), hidden[0], 'the first one in the menu has the keyboard');
      await page.keyboard.press('Escape');
      assert.deepEqual([await active(), await menu(page).count()], ['more', 0]);
      await more(page).click();
      await page.mouse.click(5, 5);
      assert.equal(await menu(page).count(), 0, 'a tap beside it closes it');
      await more(page).click();
      await menu(page).locator(`[data-tab=${target}]`).focus();
      await page.keyboard.press('Enter');
      assert.equal(await active(), target, 'and goes on from the tab, which shows now');
      assert.equal(await page.evaluate(() => location.hash), `#${target}`);
      await more(page).click();
      await page.evaluate(() => history.back());
      await page.locator('.low [data-tab=home][aria-current]').waitFor();
      assert.equal(await menu(page).count(), 0, 'Back leads to another tab, and nothing lies over it');
      await page.evaluate((target) => { location.hash = target; window.dispatchEvent(new Event('location-changed')); }, target);
      await page.locator(`.low [data-tab=${target}][aria-current]`).waitFor();
      assert.ok(await page.locator(`.low [data-tab=${target}]`).isVisible());
    },
  },
];
