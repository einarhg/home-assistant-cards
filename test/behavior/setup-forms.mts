// The page of the settings: the forms for small changes, the plan to look at, and a dashboard that is ready.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { enterOnButton } from './common.mts';
import type { Behavior } from './common.mts';
import { keepSaved } from './home-settings.mts';

type Saved = { rooms: Record<string, Record<string, unknown>>; actions?: { name: string }[]; plan: { floors: { rooms: Record<string, { lamps: { name: string; lights: string[]; at: number[] }[] }> }[] } };
const saved = (page: Page) => page.evaluate(() => window.settings as never) as Promise<Saved>;
const save = async (page: Page) => {
  await page.locator('[data-a=save]').click({ timeout: 3000 });
  await page.locator('.saved').waitFor({ timeout: 3000 });
};

export const setupForms: Behavior[] = [
  {
    name: 'Back goes one page back, asks before it drops a change, and leaves only from the first page', scenario: 'fine',
    async check(page) {
      const title = () => page.locator('header span').textContent();
      const [button, rooms, tasks] = [page.locator('[data-a=back]'), page.locator('[data-room=living]'), page.locator('.tasks')];
      const back = () => page.evaluate(() => history.back());
      const step = (hash: string) => page.waitForFunction((hash) => location.hash === hash, hash, { timeout: 3000 });
      await page.evaluate(() => {
        history.replaceState(null, '', '#before');
        history.pushState(null, '', location.pathname + location.search);
        window.dispatchEvent(new Event('location-changed'));
      });
      assert.equal(await button.count(), 0, 'nothing to go back to');
      await page.locator('[data-a=rooms]').click();
      await rooms.click();
      await step('#step-2');
      await back();
      await rooms.waitFor({ timeout: 3000 });
      await back();
      await tasks.waitFor({ timeout: 3000 });
      await step('');
      // The arrow does the same.
      await page.locator('[data-a=rooms]').click();
      await rooms.click();
      await button.click();
      await rooms.click();
      await button.click();
      await button.click();
      await tasks.waitFor({ timeout: 3000 });
      // What was changed isn't lost by one Back.
      await page.locator('[data-a=rooms]').click();
      await rooms.click();
      const open = await title();
      await page.locator('.goes label', { hasText: 'Lava lamp' }).click();
      await back();
      await page.locator('.toast.on', { hasText: 'Not saved yet' }).waitFor({ timeout: 3000 });
      await step('#step-2');
      assert.equal(await title(), open);
      await back();
      await rooms.waitFor({ timeout: 3000 });
      // Each of the others is one step from the page.
      await button.click();
      for (const task of ['buttons', 'plan', 'replace', 'dashboard', 'texts', 'edit']) {
        await page.locator(`.tasks [data-a=${task}]`).click();
        await back();
        await tasks.waitFor({ timeout: 3000 });
      }
      // Cancelled, it leaves entries that Back passes over.
      await page.locator('[data-a=rooms]').click();
      await rooms.click();
      await page.locator('[data-a=cancel]').click();
      await back();
      await step('#before');
    },
  },
  {
    name: 'what is gone is under its room, and a tap there puts another one in its place, everywhere, with a way back', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      const before = await saved(page);
      await page.locator('h3.repair + details summary').click();
      const row = page.locator('.places li', { hasText: 'Balcony' }).locator('div', { hasText: 'light.demo_christmas_light' });
      await row.locator('button').click();
      assert.equal(await page.locator('header span').textContent(), 'Replace an entity');
      assert.equal(await page.locator('[name=entity]').inputValue(), 'light.demo_christmas_light');
      assert.ok(await page.locator('[data-a=save]').isDisabled());
      await page.locator('[name=query]').fill('lava');
      assert.deepEqual((await page.locator('[name=by] option').allTextContents()).slice(2).map((text) => text.split(' · ')[0]), ['light.demo_lava_lamp']);
      await page.locator('[name=by]').selectOption('light.demo_lava_lamp');
      assert.match(await page.locator('.changes').textContent() ?? '', /light\.demo_christmas_light/);
      await save(page);
      assert.ok(!JSON.stringify(await saved(page)).includes('light.demo_christmas_light'));
      await page.locator('[data-a=undo]').click();
      await page.locator('.saved').waitFor({ state: 'detached', timeout: 3000 });
      assert.deepEqual(await saved(page), before);
    },
  },
  {
    name: 'one button gets another name on a phone, and nothing else changes', scenario: 'fine',
    async check(page) {
      await page.setViewportSize({ width: 375, height: 812 });
      await keepSaved(page);
      const before = await saved(page);
      await page.locator('[data-a=buttons]').click();
      await page.locator('[data-do=open]').nth(1).click();
      await page.locator('[name=name]').fill('');
      assert.match(await page.locator('.check').textContent() ?? '', /needs a name/);
      await page.locator('[name=name]').fill('Lights out');
      const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(wide, false);
      await save(page);
      const after = await saved(page);
      assert.equal(after.actions![1]!.name, 'Lights out');
      after.actions![1]!.name = before.actions![1]!.name;
      assert.deepEqual(after, before);
    },
  },
  {
    name: 'the plan shows what stands for a lamp, with keys too, and another light for it moves nothing', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await page.locator('[data-a=plan]').click();
      const lamp = page.locator('.mark[data-room=living][data-lamp="0"]');
      await lamp.focus();
      await page.keyboard.press('Enter');
      assert.equal(await lamp.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('.plan path.on').count(), 1, 'its room');
      assert.match(await page.locator('section[aria-live]').textContent() ?? '', /Living room.*power button/s);
      await page.locator('[data-do=change]').first().click();
      await page.locator('[name=by]').selectOption('light.demo_lava_lamp');
      const before = (await saved(page)).plan.floors[0]!.rooms.living!.lamps;
      await save(page);
      const { plan } = await saved(page);
      const { lamps } = plan.floors[0]!.rooms.living!;
      assert.equal(lamps[0]!.lights[0], 'light.demo_lava_lamp');
      assert.deepEqual(lamps.map(({ at, name }) => [at, name]), before.map(({ at, name }) => [at, name]));
    },
  },
  ...[375, 1200].map((width): Behavior => ({
    name: `every lamp and device on the plan can be picked by a tap on its middle, or right beside that, at ${width} pixels`, scenario: 'fine',
    async check(page) {
      await page.setViewportSize({ width, height: 900 });
      await page.locator('[data-a=plan]').click();
      const marks = page.locator('.mark'), about = page.locator('section[aria-live]');
      const count = await marks.count();
      assert.ok(count > 20);
      let shared = 0;
      for (let n = 0; n < count; n++) {
        const mark = marks.nth(n), name = await mark.getAttribute('aria-label') ?? '';
        const picked = () => mark.getAttribute('aria-pressed');
        await mark.scrollIntoViewIfNeeded();
        const box = (await mark.boundingBox())!;
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        if (await picked() !== 'true') {
          shared++;
          await about.locator('.close-by button', { hasText: name }).first().click({ timeout: 2000 });
        }
        assert.equal(await picked(), 'true', name);
        assert.ok((await about.locator('p').first().textContent() ?? '').startsWith(name), 'what is picked is named before anything can be changed');
        await mark.focus();
        await page.keyboard.press('Enter');
        assert.equal(await picked(), 'false', `${name} by key`);
      }
      assert.ok(shared <= 2, `${shared} are below others`);
      await page.locator('[name=find]').fill('backlight');
      const [, option] = await page.locator('[name=pick] option').evaluateAll((all) => all.map((one) => (one as HTMLOptionElement).value));
      await page.locator('[name=pick]').selectOption(option!);
      assert.match(await about.textContent() ?? '', /backlight.*Lamp/is);
    },
  })),
  {
    name: 'a light is taken out of its room’s power button with one tick', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await page.locator('[data-a=rooms]').click();
      await page.locator('[data-room=living]').click();
      const lava = page.locator('.goes label', { hasText: 'Lava lamp' });
      assert.ok(await lava.locator('input').isChecked());
      await lava.click();
      assert.match(await page.locator('.room [role=status]').textContent() ?? '', /Lava lamp: on its own/);
      await save(page);
      assert.deepEqual((await saved(page)).rooms.living!.lights_apart, ['light.demo_lava_lamp']);
    },
  },
  {
    name: 'a home without a dashboard gets one after it has seen what will be on it, and can take it away again as long as it is untouched', scenario: 'beside',
    async check(page) {
      await page.evaluate(() => {
        const { hass } = window.testCard().card, ask = hass.callWS;
        window.calls = [];
        let page: Record<string, unknown> | undefined, config: unknown;
        hass.callWS = async (message) => {
          const { type, url_path: path } = message as { type: string; url_path?: string };
          if (/create|save|delete/.test(type)) window.calls.push(`${type} ${String(path ?? '')}`);
          if (type === 'lovelace/dashboards/create') return page = { ...message, id: 'made' };
          if (type === 'lovelace/config/save') config = (message as unknown as { config: unknown }).config;
          if (type === 'lovelace/config' && path === page?.url_path) return config;
          const answer = await ask(message);
          return type === 'lovelace/dashboards/list' && page ? [...answer as unknown[], page] : answer;
        };
        (window as unknown as { rename(title: string): void }).rename = (title) => { page!.title = title; };
      });
      await enterOnButton(page.locator('.nowhere [data-a=dashboard]'));
      assert.match(await page.locator('article').textContent() ?? '', /No dashboard that you have is changed.*Home Map/s);
      assert.deepEqual(await page.evaluate(() => window.calls), []);
      await page.locator('[data-a=make]').click();
      const open = page.locator('.saved a');
      await open.waitFor({ timeout: 3000 });
      assert.equal(await open.getAttribute('href'), '/home-map-2/home', 'the address home-map is taken');
      assert.deepEqual(await page.evaluate(() => window.calls.splice(0)), ['lovelace/dashboards/create home-map-2', 'lovelace/config/save home-map-2']);
      const rename = (title: string) => page.evaluate((title) => (window as unknown as { rename(title: string): void }).rename(title), title);
      const [take, yes, no] = ['unmake', 'unmake-yes', 'unmake-no'].map((what) => page.locator(`[data-a=${what}]`));
      await take!.click();
      await yes!.waitFor({ timeout: 3000 });
      assert.match(await page.locator('.saved').textContent() ?? '', /Delete the dashboard “Home” at \/home-map-2\?/);
      await no!.click();
      await take!.click();
      await yes!.waitFor({ timeout: 3000 });
      // Somebody changes it while the question is there.
      await rename('Ours');
      await yes!.click();
      await page.locator('.saved a', { hasText: 'All dashboards' }).waitFor({ timeout: 3000 });
      assert.deepEqual(await page.evaluate(() => window.calls), [], 'nothing was deleted');
    },
  },
  {
    name: 'somebody who can’t change the settings sees no way to, and which version it is', scenario: 'resident',
    async check(page) {
      assert.equal(await page.locator('article button').count(), 0);
      assert.match(await page.locator('.version').textContent() ?? '', /^Version \S+ of the cards/);
    },
  },
];
