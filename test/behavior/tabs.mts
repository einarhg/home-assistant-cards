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
      return { tab: el.dataset.tab ?? 'more', open: el.hasAttribute('aria-current'), cut, text: name.textContent, ...all, top: el.offsetTop }; // where it lies, also while it springs back from a tap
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
          assert.equal(new Set(shown.map(({ top }) => top)).size, 1, `${where}: they are on more than one line: ${JSON.stringify(shown.map(({ tab, top, height }) => [tab, top, height]))}`);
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
    name: 'the menu behind More stays on the screen, however low that is, and its last entry can be tapped', scenario: 'townhouse',
    async check(page) {
      const own = Array.from({ length: 10 }, (_, n) => collection(`own-${n}`, n === 4 ? 'Downstairs lighting and media controls' : `Collection ${n + 1}`));
      await page.evaluate((own) => window.changeHome({ 'home.tabs': ['home', 'lights', 'climate', 'chores', 'security', 'energy'], 'home.collections': own }), own);
      const inside = async (where: string) => {
        const box = await menu(page).evaluate((el) => {
          const { left, right, top, bottom } = el.getBoundingClientRect();
          return { left, right, top, bottom, wide: el.scrollWidth - el.clientWidth };
        });
        const { width, height } = page.viewportSize()!;
        assert.ok(box.left >= 7.9 && box.top >= 7.9 && box.right <= width - 7.9 && box.bottom <= height - 7.9 && box.wide <= 0, `${where}: ${JSON.stringify(box)}`);
        const anchor = (await more(page).boundingBox())!;
        assert.ok(box.bottom <= anchor.y || box.top >= anchor.y + anchor.height, `${where}: it lies over its own button`);
      };
      for (const [width, height, scale] of [[844, 390, 1], [320, 640, 1], [390, 844, 1], [1024, 768, 1], [667, 375, 1], [390, 844, 1.5]] as const) {
        const where = `${width} × ${height}, text × ${scale}`;
        await resize(page, width, height);
        if (scale > 1) await largerText(page, scale);
        await open(page, 'home');
        await more(page).click();
        await inside(where);
        const last = menu(page).locator('button').last();
        await last.scrollIntoViewIfNeeded();
        const hit = await last.evaluate((el) => {
          const { x, y, width, height, top, bottom } = el.getBoundingClientRect(), dialog = el.closest('dialog')!.getBoundingClientRect();
          const at = (el.getRootNode() as ShadowRoot).elementFromPoint(x + width / 2, y + height / 2);
          return el.contains(at) && top >= dialog.top && bottom <= dialog.bottom && height >= 47.9;
        });
        assert.ok(hit, `${where}: all of the last one shows`);
        await last.click();
        assert.equal(await page.locator('.panels:visible [aria-current]').getAttribute('data-tab'), 'own-9', where);
        // A long name is cut short in the bar, in letters that can be read, and whole behind More.
        await open(page, 'own-4');
        const tab = page.locator('.panels:visible [aria-current] span');
        const size = await tab.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
        assert.ok(size >= 11, `${where}: its letters have ${size} pixels`);
        assert.equal(await page.locator('.panels:visible').getByRole('button', { name: 'Downstairs lighting and media controls' }).count(), 1);
        if (await tab.evaluate((el) => el.scrollWidth > el.clientWidth + 1)) {
          await more(page).click();
          await inside(where);
          const whole = menu(page).locator('[data-tab=own-4]');
          assert.equal(await whole.getAttribute('aria-current'), 'page', where);
          assert.ok(await whole.locator('span').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `${where}: its whole name`);
          await page.keyboard.press('Escape');
        }
      }
    },
  },
  {
    name: 'a phone that turns takes the open menu along, and one that isn’t needed any more goes and leaves the keyboard on the open tab', scenario: 'townhouse',
    async check(page) {
      await page.evaluate((own) => window.changeHome({ 'home.collections': own }), LONG);
      await resize(page, 390, 844);
      await more(page).click();
      await resize(page, 844, 390);
      const box = (await menu(page).boundingBox())!, anchor = (await more(page).boundingBox())!;
      assert.ok(box.y >= anchor.y + anchor.height && box.y + box.height <= 390 && box.x + box.width <= 844, JSON.stringify([box, anchor]));
      assert.deepEqual(await menu(page).locator('button').evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.tab)), (await look(page)).hidden);
      await page.keyboard.press('Escape');
      await page.evaluate(() => window.changeHome({ 'home.collections': [] }));
      await resize(page, 320, 640);
      await more(page).click();
      await resize(page, 1400, 900);
      assert.equal(await menu(page).count(), 0);
      assert.equal(await page.evaluate(() => (window.testCard().root.activeElement as HTMLElement | null)?.dataset.tab), 'home');
    },
  },
  {
    name: 'when a phone turns while the menu behind More is open, the keyboard comes back to what shows, whatever closes it', scenario: 'townhouse',
    async check(page) {
      const own = Array.from({ length: 13 }, (_, n) => collection(`own-${n}`, `Collection ${n + 1}`));
      await page.evaluate((own) => window.changeHome({ 'home.collections': own }), own);
      const sizes = [[320, 640], [844, 390]] as const;
      /** The tab, or More, that has the keyboard and shows. */
      const active = () => page.evaluate(() => {
        const el = window.testCard().root.activeElement as HTMLElement | null;
        return !el?.offsetWidth ? '' : el.hasAttribute('data-moretabs') ? 'more' : el.dataset.tab ?? el.localName;
      });
      const has = (what: string) => page.waitForFunction((what) => {
        const el = window.testCard().root.activeElement as HTMLElement | null;
        return !!el?.offsetWidth && (el.hasAttribute('data-moretabs') ? 'more' : el.dataset.tab) === what;
      }, what);
      const turn = (n: number) => resize(page, sizes[n % 2]![0], sizes[n % 2]![1]);
      await turn(0);
      await open(page, 'energy');
      for (const n of [0, 1, 2, 3]) {
        await turn(n);
        await more(page).focus();
        await page.keyboard.press('Enter');
        // It stays with the same one, though the list has others above it now.
        await menu(page).locator('[data-tab=own-9]').focus();
        await turn(n + 1);
        assert.equal(await active(), 'own-9', `${n}: the one that had it`);
        if (n % 2) await page.mouse.click(4, sizes[(n + 1) % 2]![1] / 2);
        else await page.keyboard.press('Escape');
        await has('more');
        await page.keyboard.press('Enter');
        assert.equal(await menu(page).count(), 1, `${n}: and the next key works`);
        await page.keyboard.press('Escape');
        await has('more');
      }
      // One is picked after the turn, and Back closes it.
      await more(page).click();
      await turn(1);
      await menu(page).locator('[data-tab=own-12]').click();
      await has('own-12');
      await page.waitForTimeout(50);
      assert.equal(await active(), 'own-12', 'nothing takes it away again');
      await more(page).click();
      await turn(0);
      await page.evaluate(() => history.back());
      await page.locator('.low [data-tab=home][aria-current]').waitFor();
      assert.equal(await menu(page).count(), 0);
      await page.waitForFunction(() => !!(window.testCard().root.activeElement as HTMLElement | null)?.offsetWidth);
    },
  },
  {
    name: 'going back to a tab changes no rule of the style, which would cost the browser a look at the whole page', scenario: 'evening',
    async check(page) {
      const changes = await page.evaluate(async () => {
        const { root } = window.testCard(), styles = [...root.querySelectorAll('style')], watch = new MutationObserver(() => {});
        for (const style of styles) watch.observe(style, { childList: true, characterData: true, subtree: true });
        const go = (tab: string) => { [...root.querySelectorAll<HTMLElement>(`.panels [data-tab=${tab}]`)].find((el) => el.offsetWidth)!.click(); };
        const round = () => ['climate', 'lights'].forEach(go); // on the two others the robot steps aside, each as far as it has to
        round();
        watch.takeRecords();
        round();
        return styles.length > 1 ? watch.takeRecords().length : 'the rules have no style of their own';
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
