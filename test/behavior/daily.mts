// What people use every day: buttons on the plan for a finger, the room's first control in sight, lights that only partly answer, the wall panel at
// its sizes, and small things on the floor plan in the settings.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { setStates } from './common.mts';
import type { Behavior } from './common.mts';
import { keepSaved } from './home-settings.mts';

/** How far around the middle of each button on the plan a tap is one on it, and what a tap in the middle between two of them would be. */
const reaches = (page: Page) => page.evaluate(() => {
  const { root } = window.testCard();
  const all = [...root.querySelectorAll<HTMLElement>('.over>:is(.bd,.spk)')].filter((el) => el.offsetWidth && getComputedStyle(el).visibility === 'visible');
  const owner = (x: number, y: number) => { const hit = root.elementFromPoint(x, y); return all.find((el) => hit && el.contains(hit))?.id ?? hit?.closest('.rchip')?.id ?? ''; };
  return all.map((el) => {
    const { x, y, width, height } = el.getBoundingClientRect(), [cx, cy] = [x + width / 2, y + height / 2];
    const across = (dx: number, dy: number) => { let n = 0; while (n < 30 && owner(cx + dx * n, cy + dy * n) === el.id) n++; return n; };
    return { id: el.id, looks: Math.min(width, height), takes: Math.min(across(1, 0) + across(-1, 0), across(0, 1) + across(0, -1)), middle: owner(cx, cy) };
  });
});

export const dailyOnMap: Behavior[] = [
  {
    name: 'a small button on the plan takes a finger beside it, and never what is nearer to another one or to a room’s name', scenario: 'townhouse',
    async check(page) {
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.waitForTimeout(200);
      const found = await reaches(page);
      assert.ok(found.length > 8);
      assert.ok(found.every(({ id, middle }) => middle === id), JSON.stringify(found));
      assert.ok(found.every(({ looks, takes }) => takes >= looks - 1));
      assert.ok(found.filter(({ takes }) => takes >= 42).length >= found.length - 3, `most of them take a whole finger: ${JSON.stringify(found)}`);
      const names = await page.evaluate(() => { const { root } = window.testCard(); return [...root.querySelectorAll<HTMLElement>('.rchip')].filter((el) => el.offsetWidth).every((el) => {
        const { x, y, width, height } = el.getBoundingClientRect(); return [0.1, 0.5, 0.9].every((part) => el.contains(root.elementFromPoint(x + width * part, y + height / 2))); }); });
      assert.ok(names, 'the names of the rooms keep all of their own place');
    },
  },
  {
    name: 'the first control of a picked room is whole on the smallest phone, in a crowded home too', scenario: 'crowded',
    async check(page) {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.waitForTimeout(200);
      const rooms = await page.locator('.rchip').evaluateAll((all) => all.filter((el) => (el as HTMLElement).offsetWidth).map(({ id }) => id));
      assert.ok(rooms.length > 10);
      let seen = 0;
      for (const id of rooms) {
        await page.evaluate((id) => window.testCard().root.getElementById(id)!.click(), id);
        await page.waitForFunction(() => window.testCard().root.getAnimations().every(({ effect }) => effect!.getComputedTiming().iterations !== 1)); // the sheet has come up
        const box = await page.evaluate(() => {
          const { root } = window.testCard(), sheet = root.querySelector('#sheet.open');
          const first = sheet && [...sheet.querySelectorAll<HTMLElement>('#sh-body :is(.lvb,.btn,select):not(.h)')].find((el) => el.offsetWidth);
          if (!first) return null;
          const { top, bottom } = first.getBoundingClientRect(), body = root.getElementById('sh-body')!.getBoundingClientRect();
          return { top, bottom, from: body.top, to: Math.min(body.bottom, root.querySelector('.low')!.getBoundingClientRect().top) };
        });
        if (box) {
          seen++;
          assert.ok(box.top >= box.from - 1 && box.bottom <= box.to + 1, `${id}: ${JSON.stringify(box)}`);
        }
        await page.evaluate(() => { const { root } = window.testCard(); root.querySelector<HTMLElement>('#sheet.open [data-act=close]')?.click(); });
      }
      assert.ok(seen > 5);
    },
  },
  {
    name: 'a room whose lights partly answer says so, and is neither simply off nor offline', scenario: 'lights',
    async check(page) {
      const head = page.locator('#lights-room .rt span'), all = await page.evaluate(() => {
        const { card } = window.testCard();
        return Object.keys(card.hass.states).filter((id) => id.startsWith('light.'));
      });
      await setStates(page, Object.fromEntries(all.map((id) => [id, { state: 'off' }])));
      assert.match(await head.innerText(), /^\d+ lights · off$/);
      await setStates(page, { 'light.demo_lava_lamp': { state: 'unavailable' } });
      assert.match(await head.innerText(), /^\d+ lights · off · 1 unavailable$/);
      await page.locator('[data-overlay=lights]').first().click();
      const bar = page.locator('.rooms .lvb').filter({ hasText: 'Living room' });
      assert.match(await bar.textContent() ?? '', /1 unavailable/);
      assert.match(await bar.textContent() ?? '', /Off/);
      await setStates(page, Object.fromEntries(all.map((id) => [id, { state: 'unavailable' }])));
      await bar.filter({ hasText: 'Offline' }).waitFor(); // the list may still be opening
      assert.doesNotMatch(await bar.textContent() ?? '', /unavailable/, 'said once');
    },
  },
  {
    name: 'Movie night says how bright each group is now, apart from the presets that are edited', scenario: 'movie-night',
    async check(page) {
      const menu = page.locator('#media-film');
      assert.match(await menu.locator('.bars small').innerText(), /The lights now/);
      const rows = await menu.locator('.bars span').allInnerTexts();
      assert.ok(rows.length > 2 && rows.every((text) => /(\d+%|Off|–)\s*$/.test(text)), rows.join(' | '));
      await menu.locator('[data-a=edit]').click();
      assert.match(await menu.locator('h2').innerText(), /Preset brightness/);
      assert.equal(await menu.locator('.bars').count(), 0);
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
];

export const dailyOnPanel: Behavior[] = [
  {
    name: 'on every size of wall panel the date is whole or not there, and nothing is below the edge of the screen', scenario: 'home-busy',
    async check(page) {
      for (const [width, height] of [[667, 375], [667, 319], [480, 272]] as const) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(150);
        const { date, low, notice } = await page.evaluate(() => {
          const { root } = window.testCard(), when = root.querySelector('.when')!.getBoundingClientRect(), dt = root.querySelector<HTMLElement>('.dt')!;
          const words = document.createRange();
          words.selectNodeContents(dt);
          const { left, right, top, bottom } = words.getBoundingClientRect();
          const isThere = top < when.bottom - 1, isWhole = left >= when.left - 1 && right <= when.right + 1 && bottom <= when.bottom + 1;
          const chip = [...root.querySelectorAll<HTMLElement>('.chips>*')].find((el) => /Smoke/.test(el.textContent ?? ''))!;
          return {
            date: !isThere || isWhole, low: [...root.querySelectorAll<HTMLElement>('button')].filter((el) => el.getBoundingClientRect().bottom > innerHeight + 1).length,
            notice: !!chip && chip.scrollHeight <= chip.clientHeight + 1 && chip.getBoundingClientRect().right <= innerWidth,
          };
        });
        assert.deepEqual({ date, low, notice }, { date: true, low: 0, notice: true }, `${width} × ${height}`);
      }
    },
  },
];

export const planByList: Behavior[] = [
  {
    name: 'a small piece beside another is picked from a list, stays picked while somebody looks closer or elsewhere, and is where it was put after a save', scenario: 'plan-furniture',
    async check(page) {
      await keepSaved(page);
      await page.setViewportSize({ width: 390, height: 844 });
      const list = page.locator('select[name=pick]'), options = await list.locator('option').evaluateAll((all) => all.map((el) => [(el as HTMLOptionElement).value, el.textContent!.trim()] as const));
      assert.equal(new Set(options.map(([, name]) => name)).size, options.length, 'no two are called the same');
      const [key, name] = options.find(([value]) => value === 'piece 3')!;
      await list.selectOption(key);
      const box = page.locator('.plan-box').first(), picked = () => page.locator('.piece.on').getAttribute('data-key');
      assert.equal(await picked(), key, name);
      assert.ok((await box.boundingBox())!.width > 300);
      await page.locator('[data-do=closer]').click();
      assert.equal(await picked(), key);
      for (const mode of ['walls', 'rooms', 'things', 'furniture']) await page.locator(`[data-do=mode][data-mode=${mode}]`).click();
      assert.equal(await picked(), key, 'also after a look at the walls and the rooms');
      const places = () => page.evaluate(() => {
        const { plan } = window.settings as { plan: { floors: { furniture: { at: number[] }[] }[] } };
        return plan.floors[0]!.furniture.map(({ at }) => at);
      });
      const before = await places();
      await page.locator('[data-do=nudge][data-way="1,0"]').click();
      await page.locator('[data-do=undo]').click();
      await page.locator('[data-do=redo]').click();
      await page.locator('.save [data-a=save]').click();
      await page.waitForFunction((was) => JSON.stringify((window.settings as { plan: { floors: { furniture: { at: number[] }[] }[] } }).plan.floors[0]!.furniture[3]!.at) !== was, JSON.stringify(before[3]));
      const after = await places();
      assert.deepEqual(after.filter((_, i) => i !== 3), before.filter((_, i) => i !== 3), 'no other piece has moved');
      assert.ok(after[3]![0]! > before[3]![0]! && after[3]![1] === before[3]![1]);
    },
  },
  {
    name: 'doors, windows and rooms can be picked from a list too, each with its room', scenario: 'plan-walls',
    async check(page) {
      const list = page.locator('select[name=pick]'), names = async () => (await list.locator('option').allTextContents()).slice(1);
      const openings = await names();
      assert.ok(openings.length > 5 && openings.includes('Window · Living room / Balcony'), openings.join(' | '));
      await list.selectOption({ index: 2 });
      assert.equal(await page.locator('path.opening.on').count(), 1);
      await page.locator('[data-do=mode][data-mode=rooms]').click();
      assert.ok((await names()).includes('Bathroom'));
      await list.selectOption({ label: 'Bathroom' });
      assert.equal(await page.locator('.floor.on').getAttribute('data-key'), 'bathroom');
    },
  },
];
