// The page of the settings on every size of screen: what saves can always be reached, and the keyboard goes where the eye does.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { largerText, resize, wholeAt400 } from './common.mts';
import type { Behavior } from './common.mts';
import { keepSaved } from './home-settings.mts';

/** How much of each button at the bottom can be seen past everything that cuts it off, and whether a tap in its middle is a tap on it. */
const saveButtons = (page: Page) => page.evaluate(() => {
  const { root } = window.testCard();
  return [...root.querySelectorAll<HTMLElement>('.save>nav .btn')].map((button) => {
    const box = button.getBoundingClientRect();
    let { top, bottom, left, right } = box;
    for (let at: Element | null = button.parentElement; at; at = at.parentElement ?? (at.getRootNode() as ShadowRoot).host ?? null) {
      const look = getComputedStyle(at), edge = at.getBoundingClientRect();
      if (look.overflowY !== 'visible') [top, bottom] = [Math.max(top, edge.top), Math.min(bottom, edge.bottom)];
      if (look.overflowX !== 'visible') [left, right] = [Math.max(left, edge.left), Math.min(right, edge.right)];
    }
    const seen = Math.max(0, Math.min(bottom, innerHeight) - top) * Math.max(0, Math.min(right, innerWidth) - left) / (box.width * box.height);
    const hit = root.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return { name: button.dataset.a!, seen: Math.round(seen * 100), hit: button.matches(':disabled') || !!hit && button.contains(hit), y: Math.round(box.y) };
  });
});
const SIZES = [[1280, 800], [1024, 600], [844, 390], [667, 375], [390, 844], [320, 640]] as const;

async function reachable(page: Page, state: string, buttons: readonly string[]) {
  for (const [width, height] of SIZES) {
    await resize(page, width, height);
    const found = await saveButtons(page), where = `${state} at ${width} × ${height}`;
    assert.deepEqual(found.map(({ name }) => name), buttons, where);
    assert.ok(found.every(({ seen, hit }) => seen >= 99 && hit), `${where}: ${JSON.stringify(found)}`);
    assert.equal(new Set(found.map(({ y }) => y)).size, 1, `${where}: they stand in one row`);
  }
}
const nameField = (page: Page) => page.locator('[name="devices/1/name"]');

/** What has the keyboard, by what it does, and how far down it begins. */
const focused = (page: Page) => page.evaluate(() => {
  const el = window.testCard().root.activeElement as HTMLElement | null;
  // Firefox stops at a box that scrolls, before what is in it.
  const part = !el ? '' : el.matches('.body,.scroll,.content,.task-list') ? 'scroller' : el.closest('header') ? 'header' : el.closest('.overview') ? 'overview' : el.closest('.task-list') ? 'directory' : el.closest('.dock') ? 'dock' : 'page';
  return { part, does: el?.getAttribute('name') ?? el?.dataset.a ?? el?.localName ?? '' };
});
async function walk(page: Page, key: 'Tab' | 'Shift+Tab', until: string) {
  const parts: string[] = [];
  for (let n = 0; n < 60; n++) {
    await page.keyboard.press(key);
    const { part } = await focused(page);
    if (part && part !== 'scroller' && parts.at(-1) !== part) parts.push(part);
    if (part === until || !part) break;
  }
  return parts;
}

export const settingsLayout: Behavior[] = [
  wholeAt400('fine', 'article>header>h2'), wholeAt400('form-room', 'article>header>h2'),
  {
    name: 'Cancel, Review and Save can be seen and tapped on every screen, whatever is open above them', scenario: 'form-devices',
    async check(page) {
      await keepSaved(page);
      await reachable(page, 'unchanged', ['cancel', 'save']);
      await nameField(page).fill('Washer in the laundry');
      await reachable(page, 'edited', ['cancel', 'review', 'save']);
      await page.locator('.save .changes summary').first().click();
      await reachable(page, 'edited, with the changes open', ['cancel', 'review', 'save']);
      // A mistake is what somebody has to read first, so it is in sight above the changes.
      await page.locator('[name="devices/1/icon"]').fill('no icon');
      await reachable(page, 'with a mistake', ['cancel', 'save']);
      const [area, first] = await Promise.all(['.save', '.save .check li'].map((one) => page.locator(one).first().boundingBox()));
      assert.ok(first!.y >= area!.y - 1 && first!.y + 20 < area!.y + area!.height, 'the mistake is in sight');
      await page.locator('[name="devices/1/icon"]').fill('');
      // Somebody else gives the same washer another name.
      await page.evaluate(() => {
        const settings = structuredClone(window.settings) as { devices: { name?: string }[] };
        settings.devices[1]!.name = 'Theirs';
        window.settings = settings;
      });
      await page.locator('.save>nav [data-a=save]').click();
      await page.locator('.refused').waitFor();
      await reachable(page, 'with a conflict', ['cancel', 'save']);
      await resize(page, 667, 375);
      await page.locator('.save>nav [data-a=cancel]').click();
      assert.ok(await page.locator('dialog.discard').isVisible(), 'a real tap on Cancel asks first');
      await page.locator('[data-a=keep]').click();
      assert.equal(await nameField(page).inputValue(), 'Washer in the laundry');
      assert.deepEqual(await page.evaluate(() => window.calls), [], 'and nothing was saved');
    },
  },
  {
    name: 'with larger text the buttons that save stay in sight on a phone too', scenario: 'form-devices',
    async check(page) {
      await nameField(page).fill('Washer X');
      await largerText(page, 1.5);
      for (const [width, height] of [[320, 640], [390, 844]] as const) {
        await resize(page, width, height);
        const found = await saveButtons(page);
        assert.equal(found.length, 3);
        assert.ok(found.every(({ seen, hit }) => seen >= 99 && hit), `${width}: ${JSON.stringify(found)}`);
      }
    },
  },
  {
    name: 'the keyboard goes through the settings in the order in which a phone shows them, and back', scenario: 'fine',
    async check(page) {
      await resize(page, 390, 844);
      await page.locator('[data-a=create]').focus();
      await page.keyboard.press('Tab');
      assert.equal((await focused(page)).does, 'task-search', 'the search is below the button that adds');
      assert.deepEqual(await walk(page, 'Tab', 'dock'), ['overview', 'page', 'directory', 'dock'].filter((part, i) => i || part));
      assert.deepEqual(await walk(page, 'Shift+Tab', 'header'), ['directory', 'page', 'overview', 'header']);
      assert.equal(await page.locator('[tabindex]:not([tabindex="0"],[tabindex="-1"])').count(), 0, 'no order of its own');
      // Beside each other the directory comes first, as it is seen.
      await resize(page, 1280, 800);
      await page.locator('[name=task-search]').focus();
      assert.deepEqual((await walk(page, 'Tab', 'overview')), ['header', 'directory', 'overview']);
    },
  },
  {
    name: 'short fields stand beside each other on a wide screen, an entity has the whole width, and a phone has one column', scenario: 'form-devices',
    async check(page) {
      const places = () => Promise.all(['[name="devices/1/name"]', '[name="devices/1/icon"]', '[data-at="devices/1/entity"]']
        .map(async (one) => (await page.locator(`.field:has(${one})`).first().boundingBox())!));
      await resize(page, 1280, 800);
      const [name, icon, entity] = await places();
      assert.ok(Math.abs(name!.y - icon!.y) < 2 && icon!.x > name!.x + name!.width, 'the name and the icon are a pair');
      assert.ok(entity!.width > name!.width * 1.9, 'the entity has the whole width');
      await resize(page, 390, 844);
      const [above, below] = await places();
      assert.ok(below!.y > above!.y + above!.height - 1 && Math.abs(above!.width - below!.width) < 1);
    },
  },
  {
    name: 'whatever has the keyboard is never behind the buttons that save, on low screens and with larger text', scenario: 'phone-draft',
    async check(page) {
      const sizes = [[667, 375], [844, 390], [480, 272], [320, 640]] as const;
      for (const scale of [1, 1.5]) {
        if (scale > 1) await largerText(page, scale);
        for (const [width, height] of sizes) {
          const where = `${width} × ${height}, text × ${scale}`;
          await resize(page, width, height);
          const room = await page.evaluate(() => {
            const { root } = window.testCard(), save = root.querySelector('.save')!.getBoundingClientRect(), box = root.querySelector('.scroll')!.getBoundingClientRect();
            return Math.min(save.top, box.bottom) - Math.max(0, box.top);
          });
          assert.ok(room >= (height < 300 ? 90 : 150), `${where}: ${Math.round(room)} pixels are left to work in`);
          await page.locator('.first-draft .go').focus();
          const seen: string[] = [], hidden: string[] = [];
          for (let n = 0; n < 24; n++) {
            await page.keyboard.press('Tab');
            const at = await page.evaluate(() => {
              const { root } = window.testCard(), el = root.activeElement as HTMLElement | null;
              if (!el?.closest('.scroll')) return null;
              const { top, bottom, left, width } = el.getBoundingClientRect(), hit = root.elementFromPoint(left + width / 2, (top + bottom) / 2);
              return { name: el.getAttribute('aria-label') ?? el.textContent!.trim(), clear: !!hit && (el.contains(hit) || hit.contains(el)) && bottom <= root.querySelector('.save')!.getBoundingClientRect().top + 1 };
            });
            if (!at) break;
            seen.push(at.name);
            if (!at.clear) hidden.push(at.name);
          }
          assert.ok(seen.length > 8, `${where}: ${seen.length}`);
          assert.deepEqual(hidden, [], where);
          assert.ok(await page.locator('.save [data-a=save]').isVisible());
        }
      }
    },
  },
  {
    name: 'the parts of General and of a room are short names, each on one line beside its symbol', scenario: 'form-home',
    async check(page) {
      for (const [width, height] of [[1600, 900], [1100, 760], [900, 1000]] as const) {
        await resize(page, width, height);
        const rows = await page.locator('.topics .topic>.row').evaluateAll((all) => all.map((el) => ({ name: el.textContent!.trim(), height: Math.round(el.getBoundingClientRect().height) })));
        assert.ok(rows.length > 6);
        if (width > 1000) assert.equal(new Set(rows.map(({ height }) => height)).size, 1, JSON.stringify(rows));
      }
    },
  },
];
