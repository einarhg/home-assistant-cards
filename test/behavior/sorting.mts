// Lists in the settings that somebody puts in order: with a mouse, a finger, the keys, or two taps. And what the button Add opens.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { resize } from './common.mts';
import type { Behavior } from './common.mts';
import { keepSaved } from './home-settings.mts';

const handles = (page: Page, list: string) => page.locator(`[data-sort="${list}"]`);
/** What the things of a list are called, from the names of their handles, in their order on the screen. */
const names = async (page: Page, list: string) => {
  const all = await handles(page, list).evaluateAll((all) => all.map((el) => [el.getBoundingClientRect().top, /^Move (.*), \d+ of \d+$/.exec(el.getAttribute('aria-label')!)![1]!] as const));
  return all.sort(([a], [b]) => a - b).map(([, name]) => name);
};
const middle = async (page: Page, list: string, n: number) => {
  const { x, y, width, height } = (await handles(page, list).nth(n).boundingBox())!;
  return [x + width / 2, y + height / 2] as const;
};
/** Drags the handle of thing `n` to where the one of thing `to` is, and past it. */
async function drag(page: Page, list: string, n: number, to: number, held?: () => Promise<unknown>) {
  await handles(page, list).nth(n).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const [x, y] = await middle(page, list, n), way = Math.sign(to - n);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 3, y + way * 8, { steps: 2 });
  await page.locator('.held').waitFor();
  // What was open is folded now, so the other one may be somewhere else.
  const [, end] = await middle(page, list, to);
  await page.mouse.move(x + 3, end + way * 4, { steps: 5 });
  await held?.();
  await page.mouse.up();
}
const isStill = (page: Page) => page.evaluate(() => {
  const { root } = window.testCard();
  return !root.querySelector('.sorting,.held') && [...root.querySelectorAll<HTMLElement>('[data-sorts]')].every((el) => !el.style.transform);
});
const noArrows = (page: Page) => page.locator('.content ha-icon[icon="mdi:arrow-up"],.content ha-icon[icon="mdi:arrow-down"]').count();

export const sorting: Behavior[] = [
  {
    name: 'the rooms are put in order by dragging, with the keys and with two taps, and saved in that order', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await page.locator('.task-list [data-a=rooms],.task-list [data-task=rooms]').first().click();
      assert.equal(await noArrows(page), 0);
      const before = await names(page, 'rooms');
      assert.ok(before.length > 5);
      await page.locator('.listed [data-room]').first().click();
      await page.locator('header [data-a=parent]').click();
      assert.deepEqual(await names(page, 'rooms'), before, 'room details and sorting share the same list');
      await drag(page, 'rooms', 0, 2, async () => {
        assert.equal(await page.locator('.held').count(), 1, 'it goes along');
        assert.deepEqual(await handles(page, 'rooms').evaluateAll((all) => all.map((el) => el.getAttribute('data-n'))), before.map((_, i) => String(i)), 'nothing has changed yet');
      });
      const [a, b, c, ...rest] = before;
      assert.deepEqual(await names(page, 'rooms'), [b, c, a, ...rest]);
      assert.ok(await isStill(page));
      await drag(page, 'rooms', 3, 0);
      assert.deepEqual((await names(page, 'rooms')).slice(0, 4), [rest[0], b, c, a]);
      // The keys, and the keyboard stays with the room.
      await handles(page, 'rooms').nth(0).focus();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      assert.equal(await page.evaluate(() => window.testCard().root.activeElement?.getAttribute('aria-label')), `Move ${rest[0]!}, 3 of ${before.length}`);
      await page.keyboard.press('ArrowUp');
      assert.deepEqual((await names(page, 'rooms')).slice(0, 4), [b, rest[0], c, a]);
      // Two taps: this one, there.
      await handles(page, 'rooms').nth(1).click();
      assert.equal(await handles(page, 'rooms').nth(1).getAttribute('aria-pressed'), 'true');
      await handles(page, 'rooms').nth(3).click();
      assert.deepEqual(await names(page, 'rooms'), [b, c, a, ...rest]);
      assert.equal(await page.locator('[data-sort][aria-pressed]').count(), 0);
      const ids = (settings: unknown) => Object.keys((settings as { rooms: object }).rooms);
      const was = ids(await page.evaluate(() => window.settings as never));
      await page.locator('.save [data-a=save]').click();
      await page.locator('.saved').waitFor();
      assert.deepEqual(ids(await page.evaluate(() => window.settings as never)), [was[1], was[2], was[0], ...was.slice(3)]);
    },
  },
  {
    name: 'a list within a list is dragged too: the devices of a section, and the sections of a collection, both ways, and saved', scenario: 'form-collections',
    async check(page) {
      await resize(page, 1280, 900);
      await keepSaved(page);
      const list = 'home/collections/0/sections/0/devices', sections = 'home/collections/0/sections';
      const section = page.locator(`[data-do=f-item][data-at="${sections}/0"]`);
      if (await section.getAttribute('aria-expanded') !== 'true') await section.click();
      const before = await names(page, list);
      assert.ok(before.length > 1);
      const isThere = async () => {
        const boxes = await handles(page, list).evaluateAll((all) => all.map((el) => { const { width, height } = el.getBoundingClientRect(); return Math.min(width, height); }));
        assert.ok(boxes.every((side) => side >= 43.9), `the handles are there while one is held: ${boxes.join()}`);
        assert.ok(await page.locator(`[name="${sections}/0/name"]`).isVisible(), 'and what is beside the list');
        assert.ok(await page.locator('.save [data-a=save]').isDisabled(), 'nothing has changed yet');
      };
      await drag(page, list, 0, 1, isThere);
      const [a, b, ...rest] = before;
      assert.deepEqual(await names(page, list), [b, a, ...rest]);
      assert.equal(await page.evaluate(() => window.testCard().root.activeElement?.getAttribute('aria-label')), `Move ${a!}, 2 of ${before.length}`);
      await drag(page, list, 1, 0);
      assert.deepEqual(await names(page, list), before);
      await drag(page, list, 0, 1);
      // Another section, and then the two change places while one of them is open.
      await page.locator(`[data-do=f-add][data-at="${sections}"]`).click();
      await page.locator(`[name="${sections}/1/name"]`).fill('Second');
      const [first] = await names(page, sections);
      await drag(page, sections, 0, 1);
      assert.deepEqual(await names(page, sections), ['Second', first]);
      await drag(page, sections, 1, 0);
      assert.deepEqual(await names(page, sections), [first, 'Second']);
      assert.ok(await isStill(page));
      type Home = { home: { collections: { sections: { name: string; devices?: string[] }[] }[] } };
      const saved = () => page.evaluate(() => window.settings as never) as Promise<Home>, was = (await saved()).home.collections;
      await page.locator('.save [data-a=save]').click();
      await page.locator('.saved').waitFor();
      const now = (await saved()).home.collections, [x, y, ...others] = was[0]!.sections[0]!.devices!;
      assert.deepEqual(now[0]!.sections.map(({ name }) => name), [...was[0]!.sections.map(({ name }) => name), 'Second']);
      assert.deepEqual(now[0]!.sections[0]!.devices, [y, x, ...others]);
      assert.deepEqual(now.slice(1), was.slice(1));
    },
  },
  {
    name: 'a drag that comes to nothing leaves the page where it was: let go at once, Escape, a lost finger, and after the list has scrolled', scenario: 'fine',
    async check(page) {
      await resize(page, 1280, 800);
      await page.locator('.tasks [data-a=devices]').click();
      await page.locator('[data-do=open][data-n="1"]').click();
      const before = await names(page, 'devices'), third = handles(page, 'devices').nth(2);
      await third.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      const top = async () => (await third.boundingBox())!.y, was = await top();
      const calm = async (how: string) => {
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        assert.ok(Math.abs(await top() - was) < 4, `${how}: from ${was} to ${await top()}`);
        assert.ok(await isStill(page), how);
        assert.deepEqual(await names(page, 'devices'), before, how);
        assert.equal(await page.locator('[data-do=open][aria-expanded=true]').getAttribute('data-n'), '1', `${how}: what was open is open`);
        assert.ok(await page.locator('.save [data-a=save]').isDisabled(), how);
      };
      const hold = async (by: number) => {
        const [x, y] = await middle(page, 'devices', 2);
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x, y + by, { steps: 4 });
        await page.locator('.held').waitFor();
      };
      for (const round of ['once', 'twice']) {
        await hold(7);
        await page.mouse.up();
        await calm(`let go ${round}`);
        await hold(60);
        await page.keyboard.press('Escape');
        await page.mouse.up();
        await calm(`Escape ${round}`);
        assert.match(await page.locator('header h2').innerText(), /Devices/);
      }
      await hold(30);
      await third.evaluate((el) => el.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, composed: true, pointerId: 1, isPrimary: true })));
      await page.mouse.up();
      await calm('a lost finger');
      await hold(700);
      await page.waitForTimeout(300);
      await page.keyboard.press('Escape');
      await page.mouse.up();
      await calm('after the list has scrolled');
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  {
    name: 'Escape or a lost finger puts a dragged thing back, and at the edge of the screen the list scrolls', scenario: 'fine',
    async check(page) {
      await resize(page, 390, 500);
      await page.locator('.dock [data-task=rooms]').or(page.locator('.task-list [data-a=rooms]')).first().click();
      const before = await names(page, 'rooms'), [x, y] = await middle(page, 'rooms', 0), last = before.length - 1;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + 70, { steps: 4 });
      await page.keyboard.press('Escape');
      await page.mouse.up();
      assert.deepEqual(await names(page, 'rooms'), before);
      assert.ok(await isStill(page));
      assert.match(await page.locator('header h2').innerText(), /^Rooms$/, 'and the form is still open');
      const { y: top, height } = await page.locator('.save').boundingBox() as { y: number; height: number };
      assert.ok(height > 0);
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, top - 12, { steps: 6 });
      await page.waitForFunction((last) => {
        const { root } = window.testCard(), el = root.querySelector(`[data-sort=rooms][data-n="${last}"]`)!;
        return el.getBoundingClientRect().bottom <= root.querySelector('.save')!.getBoundingClientRect().top + 60;
      }, last);
      await page.waitForTimeout(150);
      await page.mouse.up();
      assert.equal((await names(page, 'rooms')).at(-1), before[0], 'to the end of the list in one go');
    },
  },
  {
    name: 'a finger drags a handle, and scrolls the page beside it', scenario: 'fine', finger: true,
    async check(page) {
      await resize(page, 390, 844);
      await page.locator('.dock [data-task=rooms]').click();
      const before = await names(page, 'rooms'), [x, y] = await middle(page, 'rooms', 1), [, to] = await middle(page, 'rooms', 3);
      const client = await page.context().newCDPSession(page);
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) => client.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x, y }] });
      await client.send('Emulation.setTouchEmulationEnabled', { enabled: true });
      await touch('touchStart', y);
      for (const part of [0.1, 0.3, 0.6, 1]) await touch('touchMove', y + (to + 4 - y) * part);
      await page.locator('.held').waitFor();
      await touch('touchEnd');
      await page.locator('.held').waitFor({ state: 'detached' });
      await client.send('Emulation.setTouchEmulationEnabled', { enabled: false });
      await client.detach();
      const save = page.locator('.save [data-a=cancel]');
      await save.focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('dialog.discard[open]').count(), 1, 'the next key on a button counts');
      await page.locator('[data-a=keep]').click();
      assert.deepEqual((await names(page, 'rooms')).slice(0, 4), [before[0], before[2], before[3], before[1]]);
    },
  },
  {
    name: 'devices, tabs and buttons have a handle each, what is open stays open, and a search has none', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await page.locator('.tasks [data-a=devices]').click();
      const before = await names(page, 'devices');
      await page.locator('[data-do=open][data-n="1"]').click();
      await drag(page, 'devices', 0, 1);
      const [a, b, ...rest] = before;
      assert.deepEqual(await names(page, 'devices'), [b, a, ...rest]);
      assert.equal(await page.locator('[data-do=open][aria-expanded=true]').getAttribute('data-n'), '0', 'the open one has moved up, and is still open');
      await page.locator('[name=find]').fill('door');
      assert.equal(await handles(page, 'devices').count(), 0, 'the next one that is found isn’t the next in the list');
      assert.equal(await noArrows(page), 0);
      await page.locator('.task-list [data-task=home]').click();
      await page.locator('[data-topic=map]').click();
      const tabs = await names(page, 'home/tabs');
      await handles(page, 'home/tabs').nth(1).focus();
      await page.keyboard.press('ArrowUp');
      assert.deepEqual((await names(page, 'home/tabs')).slice(0, 2), [tabs[1], tabs[0]]);
      assert.equal(await noArrows(page), 0);
      await page.locator('.task-list [data-task=buttons]').click();
      assert.ok(await handles(page, 'actions').count() > 1);
      const buttons = await names(page, 'actions');
      await drag(page, 'actions', 1, 0);
      assert.deepEqual((await names(page, 'actions')).slice(0, 2), [buttons[1], buttons[0]]);
    },
  },
  {
    name: 'Add has what a home can have more of, each opens its form with a new one begun, and nothing is saved', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      const add = page.locator('header [data-a=create]'), menu = page.locator('dialog.create');
      const tasks = async () => {
        await add.click();
        const all = await menu.locator('.row').evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.task!));
        await page.keyboard.press('Escape');
        return all;
      };
      const all = await tasks();
      assert.ok(all.length >= 9, all.join());
      const opens: Record<string, string> = {
        room: 'select[name=area]', 'new-device': '[name=wanted],[data-do=found],[data-do=every]', 'new-lamp': '[data-mode=things][aria-pressed=true]',
        'new-furniture': '[data-do=put-piece],[data-do=new-piece][aria-expanded=true]', 'new-opening': '[data-do=new-opening]', 'new-floor': '[name=wide]',
        'new-button': '[name="actions/4/name"],[data-do=open][aria-expanded=true]', 'new-collection': '[name^="home/collections/"]',
        'new-films': '[data-do=end]', 'new-dashboard': '[data-a=make],[name^=card],.content input',
      };
      for (const task of all) {
        await add.click();
        await menu.locator(`[data-task="${task}"]`).click();
        assert.equal(await menu.evaluate((el) => (el as HTMLDialogElement).open), false, task);
        await page.locator(opens[task]!).first().waitFor();
        // An empty one can't be kept: that is said, and Cancel leads out.
        await page.locator('.back').first().click();
        if (await page.locator('dialog.discard[open]').count()) await page.locator('[data-a=discard]').click();
        else if (await page.locator('.save [data-a=cancel]').count()) {
          await page.locator('.save [data-a=cancel]').click();
          if (await page.locator('dialog.discard[open]').count()) await page.locator('[data-a=discard]').click();
        }
        await page.locator('.overview').waitFor();
      }
      assert.equal(await page.evaluate(() => window.calls.length), 0);
    },
  },
  {
    name: 'in every menu of the settings a symbol is close to its text, on every size of screen', scenario: 'fine',
    async check(page) {
      const far = () => page.evaluate(() => {
        const { root } = window.testCard(), found: string[] = [];
        for (const button of root.querySelectorAll<HTMLElement>('button')) {
          const icon = button.querySelector<HTMLElement>(':scope>ha-icon:first-child'), next = icon?.nextSibling && button.textContent!.trim();
          if (!icon || !next || !icon.offsetWidth || !button.offsetWidth) continue;
          const words = document.createRange();
          words.setStartAfter(icon);
          words.setEndAfter(button.lastChild!);
          const from = icon.getBoundingClientRect(), text = [...words.getClientRects()].filter(({ width, left }) => width > 1 && left >= from.right - 1);
          const beside = text.filter(({ top, bottom }) => bottom > from.top && top < from.bottom).map(({ left }) => left - from.right);
          // The box of a text is as wide as its place: only the letters say where it begins.
          const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT), letters: number[] = [];
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (!node.textContent!.trim()) continue;
            const one = document.createRange();
            one.selectNodeContents(node);
            for (const { left, top, bottom, width } of one.getClientRects()) if (width > 1 && bottom > from.top && top < from.bottom) letters.push(left - from.right);
          }
          if (beside.length && letters.length && Math.min(...letters) > 18) found.push(`${button.textContent!.trim().slice(0, 40)}: ${Math.round(Math.min(...letters))}`);
        }
        return found;
      });
      for (const [width, height] of [[390, 844], [768, 1024], [1100, 760], [1600, 900]] as const) {
        await resize(page, width, height);
        for (const task of ['home', 'devices', 'buttons', 'collections', 'plan', 'rooms', 'films']) {
          await page.locator(`.task-list [data-a=${task}]`).first().click();
          assert.deepEqual(await far(), [], `${width} pixels, ${task}`);
          if (task === 'rooms') {
            await page.locator('.listed [data-room]').first().click();
            assert.deepEqual(await far(), [], `${width} pixels, a room`);
            await page.locator('.back').first().click();
          }
          await page.locator('.back').first().click();
          await page.locator('.overview').waitFor();
        }
      }
    },
  },
];
