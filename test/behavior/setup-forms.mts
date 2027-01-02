// The page of the settings: the forms for small changes, the plan to look at, and a dashboard that is ready.
import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright';
import { enterOnButton, swipe } from './common.mts';
import type { Behavior } from './common.mts';
import { keepSaved, seeCopies } from './home-settings.mts';

type Saved = { rooms: Record<string, Record<string, unknown>>; devices: Record<string, unknown>[]; actions?: { name: string }[]; plan: { floors: { rooms: Record<string, { lamps: { name: string; lights: string[]; at: number[] }[] }>;
  furniture?: { size?: [number, number]; turn?: number }[] }[] } };
const saved = (page: Page) => page.evaluate(() => window.settings as never) as Promise<Saved>;
const save = async (page: Page) => {
  await page.locator('[data-a=save]').click();
  await page.locator('.saved').waitFor();
};

/** The middle of something on the screen. */
async function middleOf(one: Locator) {
  await one.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await one.boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
}

export const setupForms: Behavior[] = [
  {
    name: 'the plan scale shows its default without changing the draft, including after clearing a custom scale', scenario: 'plan-floors',
    async check(page) {
      const scale = page.locator('[name="plan/units_per_metre"]');
      await scale.locator('xpath=ancestor::details[1]').locator('summary').first().click();
      const saveButton = page.locator('.save [data-a=save]');
      assert.equal(await scale.getAttribute('placeholder'), '85');
      assert.equal(await scale.inputValue(), '');
      assert.ok(await saveButton.isDisabled());
      await scale.fill('100');
      assert.ok(await saveButton.isEnabled());
      await scale.fill('');
      assert.equal(await scale.inputValue(), '');
      assert.ok(await saveButton.isDisabled());
    },
  },
  {
    name: 'where a light strip takes a tap on the Home Map, the plan of the settings shows nothing', scenario: 'fine',
    async check(page) {
      const tap = page.locator('home-plan-preview .strip-tap').first();
      await tap.waitFor({ state: 'attached' });
      assert.equal(await tap.evaluate((el) => getComputedStyle(el).display), 'none');
    },
  },
  {
    name: 'the light on the plan stays while a lamp is dragged, and follows when it is let go', scenario: 'fine',
    async check(page) {
      await page.setViewportSize({ width: 1200, height: 900 });
      await page.locator('.tasks [data-a=plan]').click();
      const light = () => page.evaluate(() => {
        const preview = window.testCard().root.querySelector('home-plan-preview')?.shadowRoot;
        return preview?.querySelector('.lm[opacity="1"]')?.getAttribute('href') ?? '';
      });
      const until = async (done: (now: string) => boolean) => {
        for (let i = 0; i < 100 && !done(await light()); i++) await page.waitForTimeout(50);
        assert.ok(done(await light()));
      };
      await until((now) => !!now);
      const before = await light(), lamp = await middleOf(page.locator('.mark[aria-label^="Ceiling"][aria-label*="Kitchen"]').first());
      await page.mouse.move(lamp.x, lamp.y);
      await page.mouse.down();
      for (const by of [20, 45, 70]) {
        await page.mouse.move(lamp.x + by, lamp.y + by);
        assert.equal(await light(), before);
      }
      await page.mouse.up();
      await until((now) => !!now && now !== before);
    },
  },
  ...[['furniture', '.piece'], ['walls', '.grip']].map(([mode, handle]): Behavior => ({
    name: `the light on the plan never goes out while something in ${mode} is dragged, nor when it is let go`, scenario: 'fine',
    async check(page) {
      await page.setViewportSize({ width: 1200, height: 900 });
      await page.locator('.tasks [data-a=plan]').click();
      await page.locator(`[data-do=mode][data-mode=${mode}]`).click();
      // The first light fades in.
      await page.waitForFunction(() => {
        const light = window.testCard().root.querySelector('home-plan-preview')?.shadowRoot?.querySelector('.lm[opacity="1"]');
        return light && getComputedStyle(light).opacity === '1';
      });
      const watched = await page.evaluateHandle(() => {
        const root = window.testCard().root.querySelector('home-plan-preview')!.shadowRoot!;
        const pictures = [...root.querySelectorAll<SVGImageElement>('.lm')], found = { wrong: [] as string[], drawn: 0, done: false };
        // A picture shows nothing from when it is given another one until that has loaded.
        const loaded = new Set(pictures.filter((picture) => picture.getAttribute('opacity') === '1'));
        const seen = new MutationObserver((changes) => changes.forEach(({ target }) => loaded.delete(target as SVGImageElement)));
        for (const picture of pictures) {
          picture.addEventListener('load', () => { loaded.add(picture); found.drawn++; }, { capture: true });
          seen.observe(picture, { attributes: true, attributeFilter: ['href'] });
        }
        const look = () => {
          const lit = pictures.some((picture) => picture.isConnected && loaded.has(picture) && getComputedStyle(picture).opacity === '1');
          if (!lit) found.wrong.push('dark');
          if (!found.done) requestAnimationFrame(look);
        };
        look();
        return found;
      });
      const at = await middleOf(page.locator(handle!).first());
      await page.mouse.move(at.x, at.y);
      await page.mouse.down();
      for (const by of [10, 20, 30, 40]) {
        await page.mouse.move(at.x + by, at.y + by);
        await page.waitForTimeout(35);
      }
      assert.equal(await watched.evaluate(({ drawn }) => drawn), 0, 'it waits until the drag ends');
      await page.mouse.up();
      for (let i = 0; i < 100 && !await watched.evaluate(({ drawn }) => drawn); i++) await page.waitForTimeout(50);
      await page.waitForTimeout(100);
      const { wrong, drawn } = await watched.evaluate((found) => { found.done = true; return found; });
      assert.deepEqual(wrong, []);
      assert.ok(drawn, 'it follows');
    },
  })),
  {
    name: 'a room on the Home Map previews lights locally and carries its change to review with another section', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await page.locator('.atlas .rchip').filter({ hasText: 'Living room' }).click();
      await page.locator('[data-do=simulate]').click();
      await page.locator('.simulation [data-lamp="light.demo_lava_lamp"]').click();
      assert.match(await page.locator('.effect').innerText(), /Lava lamp stays on/);
      await page.locator('.task-list [data-task=background]').click();
      await page.locator('[value=abstract]').check();
      await page.locator('[data-a=review]').click();
      const dialog = page.locator('dialog.compare[open]');
      assert.equal(await dialog.locator('.difference').count(), 2);
      await dialog.locator('select').selectOption({ index: 1 });
      if (!await dialog.locator('.effect').count()) await dialog.locator('select').selectOption({ index: 0 });
      assert.equal(await dialog.locator('.effect').count(), 2);
      assert.deepEqual(await page.evaluate(() => window.calls), []);
      await dialog.locator('.difference').filter({ hasText: /abstract/i }).locator('[data-a=revert]').click();
      assert.equal(await dialog.locator('.difference').count(), 1);
      await dialog.locator('[data-a=apply]').click();
      await page.locator('.saved').waitFor();
      assert.deepEqual((await saved(page)).rooms.living!.lights_apart, ['light.demo_lava_lamp']);
      assert.equal(await page.evaluate(() => (window.settings as { home: { background_style?: string } }).home.background_style), undefined);
    },
  },
  {
    name: 'find a lamp and change its room switch on a phone without opening an editor', scenario: 'fine',
    async check(page) {
      await page.setViewportSize({ width: 390, height: 844 });
      await keepSaved(page);
      await page.locator('.lookup input').fill('lava lamp');
      const link = page.locator('.hit [data-a=link]');
      assert.equal(await link.getAttribute('aria-pressed'), 'true');
      await link.click();
      assert.equal(await link.getAttribute('aria-pressed'), 'false');
      await save(page);
      assert.deepEqual((await saved(page)).rooms.living!.lights_apart, ['light.demo_lava_lamp']);
    },
  },
  {
    name: 'a quick clock edit survives switching sections and Escape dismisses review first', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await page.keyboard.press('/');
      await page.locator('.lookup input').fill('clock');
      await page.locator('.instant select[name="home/clock"]').selectOption('12');
      await page.locator('.lookup input').press('Escape');
      await page.locator('.tasks [data-a=rooms]').click();
      await page.locator('[data-a=review]').click();
      await page.keyboard.press('Escape');
      await page.locator('dialog.compare').waitFor({ state: 'hidden' });
      assert.equal(await page.locator('dialog[open]').count(), 0);
      await save(page);
      assert.equal(String(await page.evaluate(() => (window.settings as { home: { clock: number } }).home.clock)), '12');
    },
  },
  {
    name: 'movie lighting previews adjust the chosen phase only and send no commands', scenario: 'form-films',
    async check(page) {
      await keepSaved(page);
      const first = page.locator('.levels input').first(), film = await first.inputValue();
      await page.locator('[data-phase=intermission]').click();
      await first.fill('47');
      await page.locator('[data-phase=film]').click();
      assert.equal(await first.inputValue(), film);
      assert.deepEqual(await page.evaluate(() => window.calls), []);
      await save(page);
      assert.equal(await page.evaluate(() => (window.settings as { films: { lamps: { intermission: number }[] } }).films.lamps[0]!.intermission), 47);
    },
  },
  ...[390, 1200].map((width): Behavior => ({
    name: `the fitted plan pans and zooms with the underlying drawing at ${width} pixels`, scenario: 'fine',
    async check(page) {
      await page.setViewportSize({ width, height: 900 });
      await page.locator('[data-a=draw]').click();
      const svg = page.locator('.plan-box > svg'), drawing = page.locator('.underlay .viewport');
      const view = () => svg.getAttribute('viewBox'), start = await view();
      const size = async (el: Locator) => (await el.boundingBox())!.width;
      const box = (await svg.boundingBox())!, bar = (await page.locator('.save').boundingBox())!;
      assert.ok(box.y + box.height <= bar.y + 1 && box.y >= 0, 'the entire map is visible above Save');
      assert.ok(box.width > width * .86 || bar.y - box.y - box.height < 24, 'fills the available width or height');
      for (let i = 0; i < 3; i++) await page.locator('[data-do=closer]').click();
      assert.ok(Math.abs(await size(drawing) / await size(svg) - 3.2) < .01);
      const close = await view();
      assert.notEqual(close, start);
      await svg.scrollIntoViewIfNeeded();
      const point = await svg.evaluate(el => {
        const box = el.getBoundingClientRect();
        const root = el.getRootNode() as ShadowRoot;
        for (let x = box.left + 55; x < box.right; x += 15) {
          const y = box.top + box.height / 2;
          const at = root.elementFromPoint(x, y);
          if (at && el.contains(at) && !at.closest('[data-handle]')) return { x, y };
        }
        throw Error('no free floor');
      });
      const left = (await drawing.boundingBox())!.x;
      await page.mouse.move(point.x, point.y);
      await page.mouse.down();
      await page.mouse.move(point.x - 40, point.y, { steps: 8 });
      await page.mouse.up();
      assert.notEqual(await view(), close);
      assert.ok(Math.abs((await drawing.boundingBox())!.x - left + 40) < 2);
      await page.mouse.wheel(24, 36);
      await page.waitForFunction(x => Math.abs(window.testCard().card.shadowRoot!.querySelector('.underlay')!.getBoundingClientRect().x - x) < 2,
        left - 64);
      assert.ok(Math.abs((await drawing.boundingBox())!.x - left + 64) < 2);
      await page.locator('[data-do=pan]').click();
      const middle = await middleOf(svg);
      await page.mouse.move(middle.x, middle.y);
      await page.mouse.down();
      await page.mouse.move(middle.x + 45, middle.y + 24, { steps: 6 });
      await page.mouse.up();
      assert.ok(Math.abs((await drawing.boundingBox())!.x - left + 19) < 2);
      await page.locator('[data-do=fit]').click();
      assert.equal(await view(), start);
      assert.ok(await page.locator('[data-a=save]').isDisabled());
    },
  })),
  {
    name: 'the directory filters translated hints and restores the launching row and Advanced', scenario: 'directory',
    async check(page) {
      const input = page.locator('.lookup input');
      await input.fill('clóck weather');
      assert.deepEqual(await page.locator('.tasks button').evaluateAll(rows => rows.map(row => row.getAttribute('data-a'))), ['home']);
      await page.locator('.tasks [data-a=home]').click();
      await page.locator('[data-a=back]').click();
      assert.equal(await input.inputValue(), 'clóck weather');
      assert.ok(await page.locator('.tasks [data-a=home]').evaluate(el => el.matches(':focus')));
      await input.fill('power button');
      await page.locator('[data-a=rooms][data-topic=lights]').click();
      await page.locator('[data-room=living]').click();
      assert.ok(await page.locator('.goes').isVisible());
      await page.locator('[data-a=cancel]').click();
      assert.equal(await input.inputValue(), 'power button');
      await input.fill('zzzz');
      assert.equal(await page.locator('.task-list [role=status]').textContent(), 'Nothing found');
      await page.locator('[data-a=clear-query]').click();
      assert.ok(await page.locator('.repair').isVisible());
      assert.ok(await input.evaluate(el => el.matches(':focus')));
      assert.ok(await page.locator('.advanced[open]').isVisible());
      await page.locator('.advanced summary').click();
      await input.fill('JSON');
      await input.press('Enter');
      await page.locator('.tasks [data-a=edit]').click();
      assert.equal(await page.locator('.new input').inputValue(), '');
      await page.locator('[data-a=back]').click();
      await input.fill('');
      assert.equal(await page.locator('.advanced[open]').count(), 0);
    },
  },
  {
    name: 'Back goes one page back, asks before it drops a change, and leaves only from the first page', scenario: 'fine',
    async check(page) {
      const title = () => page.locator('header h2').textContent();
      const [button, rooms, tasks] = [page.locator('[data-a=back]'), page.locator('[data-room=living]'), page.locator('.tasks').first()];
      const back = () => page.evaluate(() => history.back());
      const step = (hash: string) => page.waitForFunction((hash) => location.hash === hash, hash);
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
      await rooms.waitFor();
      await back();
      await tasks.waitFor();
      await step('');
      // The arrow does the same.
      await page.locator('[data-a=rooms]').click();
      await rooms.click();
      await button.click();
      await rooms.click();
      await button.click();
      await button.click();
      await tasks.waitFor();
      // What was changed isn't lost by one Back.
      await page.locator('[data-a=rooms]').click();
      await rooms.click();
      const open = await title();
      await page.locator('[data-topic=lights]').click();
      await page.locator('.goes label', { hasText: 'Lava lamp' }).click();
      await back();
      await page.locator('.discard[open]').waitFor();
      await step('#step-2');
      assert.equal(await title(), open);
      await page.locator('[data-a=discard]').click();
      await rooms.waitFor();
      // Each of the others is one step from the page.
      await button.click();
      for (const task of ['devices', 'buttons', 'collections', 'plan', 'home', 'films', 'replace', 'dashboard', 'texts', 'edit']) {
        if (task === 'edit') await page.locator('.advanced summary').click();
        await page.locator(`.tasks [data-a=${task}]`).click();
        await back();
        await tasks.waitFor();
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
      await page.locator('details.repair > summary').click();
      const row = page.locator('.places li', { hasText: 'Balcony' }).locator('div', { hasText: 'light.demo_christmas_light' });
      if (!await row.isVisible()) await page.locator('.repair details', { has: row }).locator('summary').click();
      await row.locator('button').click();
      assert.equal(await page.locator('header h2').textContent(), 'Replace an entity');
      assert.equal(await page.locator('[name=entity]').inputValue(), 'light.demo_christmas_light');
      assert.ok(await page.locator('[data-a=save]').isDisabled());
      await page.locator('[name=query]').fill('lava');
      assert.deepEqual((await page.locator('[name=by] option').allTextContents()).slice(2).map((text) => text.split(' · ')[0]), ['light.demo_lava_lamp']);
      await page.locator('[name=by]').selectOption('light.demo_lava_lamp');
      assert.match(await page.locator('.changes').textContent() ?? '', /light\.demo_christmas_light/);
      await save(page);
      assert.ok(!JSON.stringify(await saved(page)).includes('light.demo_christmas_light'));
      await page.locator('[data-a=undo]').click();
      await page.locator('.saved').waitFor({ state: 'detached' });
      assert.deepEqual(await saved(page), before);
    },
  },
  {
    name: 'a new washer takes the place of the old one with a few taps, the automations to change are links, and Undo brings the old one back',
    scenario: 'form-device-swap',
    async check(page) {
      await keepSaved(page);
      const before = await saved(page), old = before.devices.find(({ id }) => id === 'washer')!;
      const form = page.locator('.picker-list .part'), text = async () => (await form.textContent() ?? '').replace(/\s+/g, ' ');
      await page.locator('[data-do=unswap]').click();
      assert.ok(await page.locator('[data-a=save]').isDisabled(), 'the old one is kept, so there is nothing to save');
      const start = page.locator('[data-do=swap]');
      assert.ok(await start.evaluate((el) => el.matches(':focus')), 'the keyboard is back where it began');
      await start.click();
      const list = page.locator('[name=swap]');
      assert.ok(await list.evaluate((el) => el.matches(':focus')));
      assert.ok(await page.locator('[data-a=save]').isDisabled());
      await list.selectOption('sensor.demo_new_washer_machine_state');
      const link = form.locator('a', { hasText: 'Laundry waiting' });
      await link.waitFor();
      assert.deepEqual([await link.getAttribute('href'), await link.getAttribute('target')], ['/config/automation/edit/1700000000001', '_blank']);
      assert.match(await text(), /Starts it\s*button\.demo_washing_machine_start.*New washer Start/);
      assert.match(await text(), /nothing like these, so they go:.*Pauses it button\.demo_washing_machine_pause/);
      assert.match(await text(), /none is taken: New washer Quick pause/);
      assert.deepEqual(await page.evaluate(() => window.calls.filter((call) => !/search\/related/.test(call))), [], 'neither machine is told anything');
      assert.equal(await page.evaluate(() => { const { root } = window.testCard(); return root.querySelector('.scroll')!.scrollWidth - root.querySelector('.scroll')!.clientWidth; }), 0);
      await save(page);
      const now = (await saved(page)).devices.find(({ id }) => id === 'washer')!;
      assert.deepEqual([now.name, now.room, now.at, now.waiting], [old.name, old.room, old.at, old.waiting]);
      assert.equal(now.entity, 'sensor.demo_new_washer_machine_state');
      assert.doesNotMatch(JSON.stringify(now), /demo_washing_machine/);
      await page.locator('[data-a=undo]').click();
      await page.locator('.saved').waitFor({ state: 'detached' });
      assert.deepEqual(await saved(page), before);
    },
  },
  {
    name: 'a part of another machine is warned of, and leads to the whole device, from the form for one entity and from the report', scenario: 'form-device-swap',
    async check(page) {
      await page.locator('[data-a=cancel]').click();
      await page.locator('[data-a=discard]').click();
      await page.locator('.tasks [data-a=replace]').click();
      await page.locator('[name=entity]').selectOption('button.demo_washing_machine_start');
      const whole = page.locator('[data-a=devices][data-swap]');
      assert.match(await page.locator('.content').textContent() ?? '', /one part of Washer/);
      await whole.click();
      const title = page.locator('.picker-list .part h3', { hasText: 'Another one in the place of Washer' });
      await title.waitFor();
      await page.locator('[data-a=cancel]').click();
      await page.locator('.tasks [data-a=replace]').click();
      await page.locator('[name=entity]').selectOption('button.demo_washing_machine_start');
      await page.locator('[name=by]').selectOption('button.demo_new_washer_start');
      assert.match(await page.locator('.gone').textContent() ?? '', /parts of two machines/);
      await keepSaved(page);
      await save(page);
      await page.locator('[data-a=done]').click();
      await page.locator('details.repair > summary').click();
      const choose = page.locator('.repair button', { hasText: 'Choose the right machine for Washer' });
      if (!await choose.isVisible()) await page.locator('.repair details', { hasText: 'Two machines in one device' }).locator('summary').click();
      await choose.click();
      await title.waitFor();
      const choices = (await page.locator('[name=swap] option').allTextContents()).slice(1).map((name) => name.split(' · ')[0]);
      assert.deepEqual([...choices].sort(), ['Demo new washer', 'Demo washing machine'], 'either may be the right one');
      await page.locator('[name=swap]').selectOption('sensor.demo_new_washer_machine_state');
      await save(page);
      assert.doesNotMatch(JSON.stringify((await saved(page)).devices.find(({ id }) => id === 'washer')), /demo_washing_machine/);
    },
  },
  {
    name: 'a solar array is found by its integration, added with what it says and its tab, and the page says where it shows', scenario: 'form-devices-find',
    async check(page) {
      await keepSaved(page);
      const find = page.locator('[name=wanted]');
      assert.equal(await page.locator('[type=search]').count(), 1, 'one search at a time');
      await find.fill('example odd kwh');
      const row = page.locator('.adding .listed > *');
      assert.deepEqual(await row.locator('span').first().innerText().then((text) => text.split('\n')), ['Solar array', 'Only has readings · 4.2 kW']);
      assert.equal(await row.count(), 1);
      await find.fill('router');
      assert.match(await row.innerText(), /Has nothing that a card could show/);
      assert.equal(await page.locator('.adding [data-do=found]').count(), 0);
      await find.fill('solar');
      await page.locator('[data-do=found]').click();
      assert.match(await page.locator('.part .note').first().innerText(), /Not on the map yet/);
      await save(page);
      const added = (await saved(page)).devices.at(-1)!;
      assert.deepEqual(added, { id: 'solar-array', name: 'Solar array', kind: 'other', tab: 'energy', entity: 'sensor.demo_solar_power', entities: { today: 'sensor.demo_solar_today' } });
      await page.locator('[data-a=done]').click();
      await page.locator('details.more > summary').click();
      assert.match(await page.locator('details.more').innerText(), /Only in the list of all devices/);
      assert.doesNotMatch(await page.locator('details.more').innerText(), /Solar array[^\n]*Power, Today/, 'it is no longer among what is on no screen');
    },
  },
  {
    name: 'the request about a device is read before it is copied, and nothing is asked or sent for it', scenario: 'form-device-ask',
    async check(page) {
      await seeCopies(page);
      const shown = await page.locator('pre.ask').innerText();
      assert.match(shown, /It is about this device:\n- Washer/);
      assert.match(shown, /What it has in Home Assistant, and says now:\n- sensor\./);
      assert.doesNotMatch(shown, /What the cards lack for it:/, 'this one has an entity for everything');
      await page.locator('[data-a=ask]').click();
      const toast = page.locator('.toast.on');
      await toast.waitFor();
      const calls = await page.evaluate(() => window.calls);
      assert.deepEqual([await toast.innerText(), calls.length], ['Copied. Give it to an LLM that can reach your Home Assistant', 1]);
      assert.equal(calls[0]!.replace(/\s+/g, ' ').trim(), shown.replace(/\s+/g, ' ').trim(), 'what was shown is what is copied');
      await page.locator('[data-do=asked]').click();
      assert.ok(await page.locator('[data-do=ask]').first().evaluate((el) => el.matches(':focus')), 'back where it began');
      assert.ok(await page.locator('[data-a=save]').isDisabled());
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
      const name = page.locator('[name="actions/1/name"]');
      await name.fill('');
      assert.match(await page.locator('.check').textContent() ?? '', /needs a name/);
      await page.locator('[data-do=open]').first().click();
      await page.locator('.check [data-do=jump]').click();
      assert.ok(await name.evaluate(el => el.matches(':focus')));
      await name.pressSequentially('Lights out');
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
      await page.locator('.tasks [data-a=plan]').click();
      const lamp = page.locator('.mark[data-room=living][data-lamp="0"]');
      await lamp.focus();
      await page.keyboard.press('Enter');
      assert.equal(await lamp.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('.plan .floor.on').count(), 1, 'its room');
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
      await page.locator('.tasks [data-a=plan]').click();
      const drawing = page.locator('.plan-box');
      assert.ok(await drawing.evaluate(el => el.clientWidth >= el.parentElement!.clientWidth - 2 ||
        el.clientHeight >= el.parentElement!.clientHeight - 2), 'the plan uses all available space');
      const marks = page.locator('.mark'), about = page.locator('section[aria-live]');
      const count = await marks.count();
      assert.ok(count > 20);
      let shared = 0;
      for (let n = 0; n < count; n++) {
        const mark = marks.nth(n), name = await mark.getAttribute('aria-label') ?? '';
        const picked = () => mark.getAttribute('aria-pressed');
        await mark.evaluate((el) => {
          const scroll = el.closest('.scroll')!, at = el.getBoundingClientRect(), view = scroll.getBoundingClientRect();
          if (at.top < view.top || at.bottom > view.bottom) scroll.scrollTop += at.top - view.top - view.height / 2; // Firefox scrolls to no part of a drawing
        });
        const box = (await mark.boundingBox())!;
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        if (await picked() !== 'true') {
          shared++;
          await about.locator('.close-by').getByRole('button', { name, exact: true }).first().click();
        }
        assert.equal(await picked(), 'true', name);
        assert.ok((await about.locator('p').first().textContent() ?? '').startsWith(name), 'what is picked is named before anything can be changed');
        await mark.focus();
        await page.keyboard.press('Enter');
        assert.equal(await picked(), 'false', `${name} by key`);
      }
      assert.ok(shared <= 2, `${shared} are below others`);
      // Tab first: after a click Firefox doesn't take a focus for one by the keyboard.
      const seen = (el: SVGElement | HTMLElement) => {
        const at = el.getBoundingClientRect(), view = el.closest('.scroll')!.getBoundingClientRect();
        return at.top >= view.top - 1 && at.bottom <= view.bottom + 1;
      };
      await marks.first().evaluate((el) => { el.closest('.scroll')!.scrollTop = 0; });
      const [first, last] = await marks.evaluateAll((all) => {
        const tops = all.map((el) => el.getBoundingClientRect().top);
        return [tops.indexOf(Math.min(...tops)), tops.indexOf(Math.max(...tops))];
      });
      await page.keyboard.press('Tab');
      for (const n of [first!, last!, first!]) {
        await marks.nth(n).focus();
        assert.ok(await marks.nth(n).evaluate(seen), 'what the keyboard goes to is in sight');
      }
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
      await page.locator('[data-topic=lights]').click();
      const lava = page.locator('.goes label', { hasText: 'Lava lamp' });
      assert.ok(await lava.locator('input').isChecked());
      await lava.click();
      await page.locator('.changes summary').click();
      await page.locator('.changes [data-lamp]').click();
      assert.ok(await lava.locator('input').evaluate(el => el.matches(':focus')));
      assert.match(await page.locator('.changes [role=status]').textContent() ?? '', /Lava lamp: on its own/);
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
      await open.waitFor();
      assert.equal(await open.getAttribute('href'), '/home-map-2/home', 'the address home-map is taken');
      assert.deepEqual(await page.evaluate(() => window.calls.splice(0)), ['lovelace/dashboards/create home-map-2', 'lovelace/config/save home-map-2']);
      const rename = (title: string) => page.evaluate((title) => (window as unknown as { rename(title: string): void }).rename(title), title);
      const [take, yes, no] = ['unmake', 'unmake-yes', 'unmake-no'].map((what) => page.locator(`[data-a=${what}]`));
      await take!.click();
      await yes!.waitFor();
      assert.match(await page.locator('.saved').textContent() ?? '', /Delete the dashboard “Home” at \/home-map-2\?/);
      await no!.click();
      await take!.click();
      await yes!.waitFor();
      // Somebody changes it while the question is there.
      await rename('Ours');
      await yes!.click();
      await page.locator('.saved a', { hasText: 'All dashboards' }).waitFor();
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
  {
    name: 'a lamp is dragged to another place with the mouse, the click after that picks nothing else, and only its place is saved', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      const before = await saved(page);
      await page.locator('.tasks [data-a=plan]').click();
      const lamp = page.locator('.mark[data-room=living][data-lamp="0"]'), from = await middleOf(lamp);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x + 30, from.y + 10, { steps: 4 });
      await page.mouse.move(from.x + 60, from.y + 24, { steps: 4 });
      await page.mouse.up();
      // Measure before any scrolling. Firefox can re-centre a visible SVG mark when asked to scroll it into view.
      const box = (await lamp.boundingBox())!;
      const to = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      assert.ok(Math.abs(to.x - from.x - 60) < 2 && Math.abs(to.y - from.y - 24) < 2, `it is under the mouse: ${to.x - from.x}, ${to.y - from.y}`);
      assert.equal(await lamp.getAttribute('aria-pressed'), 'true', 'and picked');
      await page.locator('.changes summary').click();
      assert.match(await page.locator('.changes').textContent() ?? '', /Living room.*moved/s);
      await save(page);
      const after = await saved(page), lamps = after.plan.floors[0]!.rooms.living!.lamps, old = before.plan.floors[0]!.rooms.living!.lamps;
      assert.notDeepEqual(lamps[0]!.at, old[0]!.at);
      lamps[0]!.at = old[0]!.at;
      assert.deepEqual(after, before);
    },
  },
  {
    name: 'on the plan the arrow keys move what has the keyboard, and Undo takes each step back', scenario: 'fine',
    async check(page) {
      await page.locator('.tasks [data-a=plan]').click();
      const lamp = page.locator('.mark[data-room=living][data-lamp="0"] circle');
      const at = async () => Number(await lamp.getAttribute('cx'));
      const start = await at();
      await page.locator('.mark[data-room=living][data-lamp="0"]').focus();
      for (const key of ['ArrowRight', 'ArrowRight', 'Shift+ArrowLeft']) await page.keyboard.press(key);
      assert.equal(await at(), start + 10 - 25);
      await page.locator('[data-do=undo]').click();
      assert.equal(await at(), start + 10);
      await page.locator('[data-do=redo]').click();
      assert.equal(await at(), start + 10 - 25);
      await page.locator('[data-do=undo]').click();
      await page.locator('[data-do=undo]').click();
      await page.locator('[data-do=undo]').click();
      assert.equal(await at(), start);
      assert.ok(await page.locator('[data-do=undo]').isDisabled() && await page.locator('[data-a=save]').isDisabled());
    },
  },
  {
    name: 'a finger drags a device on a phone without scrolling the page, also when somebody looks closer, and scrolls beside it', scenario: 'fine', finger: true,
    async check(page) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('.tasks [data-a=plan]').click();
      const washer = '.mark[data-device=washer]';
      const move = async (dx: number, dy: number) => {
        const from = await middleOf(page.locator(washer)), top = await page.evaluate(() => scrollY);
        const { width, height } = (await page.locator(washer).boundingBox())!;
        await swipe(page, washer, [0.5, 0.5], [0.5 + dx / width, 0.5 + dy / height]);
        const to = await middleOf(page.locator(washer));
        return { x: to.x - from.x, y: to.y - from.y, scrolled: await page.evaluate(() => scrollY) - top };
      };
      const first = await move(20, 40);
      assert.ok(Math.abs(first.x - 20) < 3 && Math.abs(first.y - 40) < 3 && first.scrolled === 0, JSON.stringify(first));
      await page.locator('[data-do=closer]').click();
      const closer = await move(-15, -30);
      assert.ok(Math.abs(closer.x + 15) < 3 && Math.abs(closer.y + 30) < 3 && closer.scrolled === 0, JSON.stringify(closer));
    },
  },
  {
    name: 'a piece of furniture is turned and resized by its handles, which say how far, and only that is saved', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      const before = await saved(page);
      await page.locator('.tasks [data-a=plan]').click();
      await page.locator('[data-mode=furniture]').click();
      const names = await page.locator('.piece').evaluateAll((all) => all.map((el) => el.getAttribute('aria-label'))), n = names.indexOf('Double bed');
      assert.equal(await page.locator('.grip').count(), 0, 'nothing is picked yet');
      await page.locator(`[data-handle="piece ${n}"]`).click();
      assert.equal(await page.locator('.grip').count(), 5);
      const pull = async (handle: string, dx: number, dy: number) => {
        const at = await middleOf(page.locator(`[data-handle="${handle}"]`));
        await page.mouse.move(at.x, at.y);
        await page.mouse.down();
        await page.mouse.move(at.x + dx, at.y + dy, { steps: 6 });
        const says = await page.locator('.says').textContent();
        await page.mouse.up();
        assert.equal(await page.locator('.says').count(), 0, 'it is gone with the finger');
        return says;
      };
      const was = before.plan.floors[0]!.furniture![n]!;
      assert.match(await pull(`size ${n} 1 1`, 40, 0) ?? '', /^[\d.]+ × [\d.]+ m$/);
      const wide = await page.locator('[name=wide]').inputValue();
      assert.ok(Number(wide) > 1.7, `the field below follows: ${wide}`);
      const bed = (await page.locator(`[data-handle="piece ${n}"]`).boundingBox())!, front = await middleOf(page.locator(`[data-handle="turn ${n}"]`));
      const middle = { x: bed.x + bed.width / 2, y: bed.y + bed.height / 2 };
      // To its left, which is a quarter clockwise from the front, where it comes to rest
      assert.equal(await pull(`turn ${n}`, middle.x - 90 - front.x, middle.y + 3 - front.y), '90°');
      await save(page);
      const after = await saved(page), is = after.plan.floors[0]!.furniture![n]!;
      assert.equal(is.turn, 90);
      assert.ok(is.size![0] > 1.7 * 85 && Math.abs(is.size![1] - 170) < 1, `only wider: ${is.size!.join(' by ')}`);
      after.plan.floors[0]!.furniture![n] = was;
      assert.deepEqual(after, before);
    },
  },
  {
    name: 'the handles of a piece work with the arrow keys and a tap, and Undo takes each back', scenario: 'fine',
    async check(page) {
      await page.locator('.tasks [data-a=plan]').click();
      await page.locator('[data-mode=furniture]').click();
      const piece = page.locator('.piece').first(), look = async () => [await piece.getAttribute('width'), await piece.getAttribute('transform')].join();
      await piece.click();
      const seen = [await look()];
      await page.locator('.grip.turn').focus();
      await page.keyboard.press('ArrowRight');
      seen.push(await look());
      await page.locator('.grip.size').first().focus();
      await page.keyboard.press('ArrowLeft');
      seen.push(await look());
      await page.locator('.grip.turn').click();
      seen.push(await look());
      assert.equal(new Set(seen).size, 4, seen.join(' | '));
      for (const one of seen.slice(0, -1).reverse()) {
        await page.locator('[data-do=undo]').click();
        assert.equal(await look(), one);
      }
    },
  },
  {
    name: 'a finger on a phone turns and resizes a piece as small as a chair, without scrolling the page', scenario: 'fine', finger: true,
    async check(page) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('.tasks [data-a=plan]').click();
      await page.locator('[data-mode=furniture]').click();
      const chair = page.locator('.piece[aria-label="Chair"]'), top = await page.evaluate(() => scrollY);
      await chair.click();
      const look = async () => [await chair.getAttribute('width'), await chair.getAttribute('transform')].join();
      let last = await look();
      for (const sel of ['.grip.size >> nth=2', '.grip.turn', '.piece[aria-label="Chair"]']) {
        const { width, height } = (await page.locator(sel).first().boundingBox())!;
        await swipe(page, sel, [0.5, 0.5], [0.5 - 24 / width, 0.5 + 20 / height]);
        assert.notEqual(await look(), last, sel);
        last = await look();
      }
      assert.equal(await page.evaluate(() => scrollY), top);
    },
  },
  {
    name: 'a wall is dragged with the rooms on both sides, a room can’t be saved half-typed, and each part of the plan has its own things to drag', scenario: 'fine',
    async check(page) {
      await page.locator('.tasks [data-a=plan]').click();
      for (const [mode, sel] of [['furniture', '.piece'], ['walls', '.grip.opening'], ['rooms', '.grip.label']] as const) {
        await page.locator(`[data-mode=${mode}]`).click();
        assert.ok(await page.locator(sel).count() > 3, mode);
      }
      await page.locator('.floor[data-key=living]').click({ position: { x: 20, y: 20 } });
      const outline = (room: string) => page.locator(`.floor[data-key=${room}]`).getAttribute('d');
      const before = [await outline('living'), await outline('office'), await outline('kitchen')];
      const grip = await middleOf(page.locator('[data-handle="side 1"]'));
      await page.mouse.move(grip.x, grip.y);
      await page.mouse.down();
      await page.mouse.move(grip.x + 40, grip.y + 30, { steps: 5 });
      await page.mouse.up();
      assert.notEqual(await outline('living'), before[0]);
      assert.notEqual(await outline('office'), before[1]);
      assert.equal(await outline('kitchen'), before[2]);
    },
  },
  {
    name: 'a device that Home Assistant has is added from the list of what could be, and shows its fields at once', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await page.locator('details.more > summary').click();
      const collapsed = page.locator('.more details:not([open]) summary', { hasText: 'Could be added' });
      if (await collapsed.count()) await collapsed.click();
      await page.locator('[data-a=devices][data-entity="lock.demo_back"]').click();
      assert.equal(await page.locator('header h2').textContent(), 'Devices');
      await page.locator('[name$="/name"]').fill('Back door');
      await save(page);
      const { devices } = await saved(page) as unknown as { devices: Record<string, string>[] };
      assert.deepEqual(devices[devices.length - 1], { id: 'back-door-lock', name: 'Back door', kind: 'lock', entity: 'lock.demo_back' });
    },
  },
  ...['devices', 'home', 'films', 'plan', 'room'].map((task): Behavior => ({
    name: `the form for ${task} fits a narrow phone, with nothing too small for a finger`, scenario: 'fine',
    async check(page) {
      await page.setViewportSize({ width: 320, height: 640 });
      if (task === 'room') await page.locator('.tasks [data-a=rooms]').click();
      await page.locator(task === 'room' ? '[data-room=bedroom]' : `.tasks [data-a=${task}]`).click();
      if (task === 'devices') await page.locator('[data-do=open]').nth(1).click();
      if (task === 'films') await page.locator('[data-do=start]').click();
      const wrong = await page.evaluate(() => {
        const { root } = window.testCard(), found: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth) found.push(`the page is ${document.documentElement.scrollWidth} wide`);
        for (const el of root.querySelectorAll<HTMLElement>('article button,article input:not([type=checkbox],[type=color]),article select')) {
          const { width, height, right } = el.getBoundingClientRect(), name = `${el.localName} ${el.getAttribute('name') ?? el.textContent?.trim().slice(0, 30)}`;
          if (width && (height < 43.9 || width < 43.9)) found.push(`${Math.round(width)} × ${Math.round(height)}: ${name}`);
          if (right > innerWidth) found.push(`off the screen: ${name}`);
        }
        return found;
      });
      assert.deepEqual(wrong, []);
    },
  })),
];
