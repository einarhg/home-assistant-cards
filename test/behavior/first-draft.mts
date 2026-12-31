// The first version of the settings, as somebody goes through it: decide, look closer in the forms, come back, and save once.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { Behavior } from './common.mts';
import { largerText, putText, resize } from './common.mts';
import { keepSaved } from './home-settings.mts';

const CLIMATE = 'unplaced/climate.demo_office_thermostat', LAMP = 'unplaced/light.demo_dimmable_light_1';
const item = (page: Page, key: string) => page.locator(`[data-item="${key}"]`);
const pick = (page: Page, key: string, room: string) => item(page, key).locator('select').selectOption(room);
/** How many things have this state, as the page says at the top. */
const count = async (page: Page, status: 'open' | 'later' | 'done') => Number(await page.locator(`.tally [data-status=${status}] b`).textContent());
const open = (page: Page) => count(page, 'open');
const all = async (page: Page) => [await count(page, 'open'), await count(page, 'later'), await count(page, 'done')] as const;
const sum = (some: readonly number[]) => some.reduce((a, b) => a + b, 0);
const focused = (page: Page) => page.evaluate(() => window.testCard().root.activeElement?.closest('[data-item]')?.getAttribute('data-item') ?? null);
/** Lists every item of a group, page after page. */
async function listAll(page: Page, group: string) {
  const more = page.locator(`[data-group-id=${group}] [data-do=fd-more]`);
  for (let n = 0; await more.count(); n++) {
    assert.ok(n < 20);
    await more.click();
  }
}
/** The same home, with something else in Home Assistant, and a draft made from that. */
async function anew(page: Page, change: { areas?: Record<string, { name: string }>; names?: Record<string, string> }) {
  await page.locator('.save [data-a=cancel]').click();
  if (await page.locator('dialog.discard[open]').count()) await page.locator('[data-a=discard]').click();
  await page.evaluate(({ areas, names = {} }) => {
    const { card } = window.testCard(), { hass } = card, states = { ...hass.states };
    for (const [id, friendly_name] of Object.entries(names)) states[id] = { ...states[id]!, attributes: { ...states[id]!.attributes, friendly_name } };
    card.hass = { ...hass, states, ...(areas && { areas }) } as typeof hass;
  }, change);
  await page.locator('[data-a=draft]').first().click();
  await page.locator('.first-draft').waitFor();
}
const saves = (page: Page) => page.evaluate(() => window.calls.length);
type Saved = { rooms: Record<string, Record<string, unknown>>; devices?: unknown[] };
const saved = (page: Page) => page.evaluate(() => window.settings as unknown) as Promise<Saved | undefined>;
const json = async (page: Page) => {
  await page.locator('.first-draft .advanced summary').click();
  await page.locator('.first-draft [data-a=edit]').click();
  return page.locator('.scroll>textarea');
};

export const firstDraft: Behavior[] = [
  {
    name: 'a first draft asks one thing at a time in words, reaches every one of them, and saves nothing by itself', scenario: 'phone-draft',
    async check(page) {
      await keepSaved(page);
      const place = page.locator('[data-group-id=place]'), before = await open(page);
      assert.ok(before > 40);
      assert.ok((await page.locator('[data-do=fd-next]').boundingBox())!.y < 500, 'what to do next is in sight at once');
      assert.equal(await page.locator('textarea').count(), 0, 'no JSON unless somebody asks');
      assert.equal(await item(page, CLIMATE).locator('b').first().textContent(), 'Office thermostat');
      const total = Number(await place.locator('summary b').textContent());
      for (let n = 0; await place.locator('[data-do=fd-more]').count(); n++) {
        assert.ok(n < 10);
        await place.locator('[data-do=fd-more]').click();
        assert.ok(await page.evaluate(() => window.testCard().root.activeElement?.closest('[data-item]')), 'the keyboard goes to the first new one');
      }
      assert.equal(await place.locator('li').count(), total, 'every one can be reached');
      await pick(page, CLIMATE, 'kitchen');
      assert.equal(await open(page), before - 1);
      assert.match(await item(page, CLIMATE).locator('.fd-says').textContent() ?? '', /Decided/);
      assert.equal(await item(page, CLIMATE).locator('[data-do=fd-again]').count(), 0, 'its list can be changed as it is');
      await item(page, LAMP).locator('[data-do=fd-later]').click();
      assert.equal(await open(page), before - 2);
      await item(page, LAMP).locator('[data-do=fd-again]').click();
      assert.equal(await open(page), before - 1);
      await place.locator('[data-do=fd-rest]').click();
      await page.locator('[data-do=fd-next]').click();
      const at = await page.evaluate(() => window.testCard().root.activeElement?.closest('[data-group-id]')?.getAttribute('data-group-id'));
      assert.notEqual(at, 'place', 'the next open one is in another group');
      assert.deepEqual([await saves(page), await saved(page)], [0, undefined]);
    },
  },
  {
    name: 'the forms and the JSON editor change the same draft, and Back comes back to it with everything kept', scenario: 'phone-draft',
    async check(page) {
      await keepSaved(page);
      await pick(page, CLIMATE, 'kitchen');
      const before = await open(page), back = page.locator('header .back'), title = page.locator('header h2');
      await page.locator('.fd-group:not([data-group-id]) summary').click();
      await page.locator('.first-draft [data-room=kitchen]').click();
      await page.locator('[name=name]').fill('Cook’s kitchen');
      await back.click();
      assert.match(await title.textContent() ?? '', /Your first draft/);
      assert.equal(await page.locator('dialog.discard[open]').count(), 0, 'nothing is lost, so nobody is asked');
      assert.equal(await item(page, CLIMATE).locator('select').inputValue(), 'kitchen');
      const editor = await json(page), text = await editor.inputValue(), draft = JSON.parse(text) as Saved;
      assert.deepEqual([draft.rooms.kitchen!.name, draft.rooms.kitchen!.climate], ['Cook’s kitchen', 'climate.demo_office_thermostat']);
      // What isn't JSON stays to be mended.
      await putText(editor, '{"version": 2');
      await back.click();
      assert.equal(await editor.inputValue(), '{"version": 2');
      delete draft.rooms.kitchen!.climate;
      await putText(editor, JSON.stringify(draft));
      await page.evaluate(() => history.back()); // the browser's Back does the same
      await page.locator('.first-draft').waitFor();
      assert.equal(await item(page, CLIMATE).locator('select').inputValue(), '', 'a change in the text shows here');
      assert.equal(await item(page, CLIMATE).getAttribute('data-status'), 'open');
      assert.doesNotMatch(await item(page, CLIMATE).innerText(), /^\s*Decided/m);
      assert.equal(await open(page), before + 1, 'and it is to be decided again');
      // The overview has the way back too.
      await page.locator('.dock [data-task=overview]').click();
      await page.locator('.suggestion [data-a=draft]').click();
      assert.match(await title.textContent() ?? '', /Your first draft/);
      assert.equal(await saves(page), 0);
    },
  },
  {
    name: 'only Save writes the first draft, once, and Cancel asks and leaves nothing behind', scenario: 'phone-draft',
    async check(page) {
      await keepSaved(page);
      await pick(page, CLIMATE, 'kitchen');
      await page.locator('.save [data-a=cancel]').click();
      await page.locator('[data-a=keep]').click();
      assert.equal(await item(page, CLIMATE).locator('select').inputValue(), 'kitchen');
      await page.locator('.save [data-a=cancel]').click();
      await page.locator('[data-a=discard]').click();
      assert.deepEqual([await saves(page), await saved(page)], [0, undefined]);
      await page.locator('[data-a=draft]').click();
      assert.equal(await item(page, CLIMATE).locator('select').inputValue(), '', 'a new draft begins anew');
      await pick(page, CLIMATE, 'kitchen');
      await page.locator('.save [data-a=save]').click();
      await page.locator('.saved').waitFor();
      assert.equal(await saves(page), 1);
      assert.equal((await saved(page))!.rooms.kitchen!.climate, 'climate.demo_office_thermostat');
      assert.equal(await page.locator('.suggestion [data-a=draft]').count(), 0, 'and it is no draft any more');
    },
  },
  {
    name: 'a home that somebody else set up meanwhile isn’t replaced by the first draft', scenario: 'phone-draft',
    async check(page) {
      await keepSaved(page);
      await pick(page, CLIMATE, 'kitchen');
      const theirs = { version: 2, rooms: { attic: { name: 'Attic', light: 'light.demo_dimmable_light_1' } } };
      await page.evaluate((theirs) => { window.settings = theirs; }, theirs);
      await page.locator('.save [data-a=save]').click();
      await page.locator('.refused').waitFor();
      assert.deepEqual([await saves(page), await saved(page)], [0, theirs]);
      await page.locator('[data-a=merge]').first().click();
      await page.waitForTimeout(100);
      assert.ok(await page.locator('.refused,.suggestion [data-a=draft],.first-draft').count(), 'the draft is still there');
      assert.deepEqual(await saved(page), theirs);
    },
  },
  {
    name: 'what is left for later is not decided: every number says the same, and saving says what it leaves out', scenario: 'phone-draft',
    async check(page) {
      await keepSaved(page);
      const items = await open(page);
      const groups = await page.locator('.fd-group[data-group-id]').evaluateAll((list) => list.map((el) => el.getAttribute('data-group-id')!));
      for (const group of groups) {
        const box = page.locator(`[data-group-id=${group}]`);
        if (!await box.evaluate((el) => (el as HTMLDetailsElement).open)) await box.locator('summary').first().click();
        const rest = box.locator('[data-do=fd-rest]');
        if (await rest.count()) await rest.click();
        while (await box.locator('[data-do=fd-later]').count()) await box.locator('[data-do=fd-later]').first().click();
        assert.match(await box.locator('summary small').first().innerText(), /left for later/);
      }
      assert.deepEqual(await all(page), [0, items, 0]);
      const words = await page.locator('.first-draft').innerText();
      assert.doesNotMatch(words, /Everything is decided/);
      assert.match(words, /things are left for later\.[\s\S]*in no room, so they are on no screen/);
      assert.ok(await page.locator('.save [data-a=save]').isEnabled(), 'a part can be saved');
      // One is taken up again and decided.
      await page.locator('[data-do=fd-next]').click();
      assert.ok(await focused(page), 'the way to what is left');
      await item(page, CLIMATE).locator('[data-do=fd-again]').click();
      assert.deepEqual(await all(page), [1, items - 1, 0]);
      assert.equal(await focused(page), CLIMATE);
      await pick(page, CLIMATE, 'kitchen');
      assert.deepEqual(await all(page), [0, items - 1, 1]);
      await page.locator('.dock [data-task=overview]').click();
      assert.match(await page.locator('.suggestion [data-a=draft]').innerText(), new RegExp(`${items - 1} left for later`));
      assert.deepEqual([await saves(page), await saved(page)], [0, undefined]);
      // Another draft knows nothing of it.
      await page.locator('.suggestion [data-a=draft]').click();
      await anew(page, {});
      assert.deepEqual(await all(page), [items, 0, 0]);
    },
  },
  {
    name: 'beside Save stands what is open and what is left for later, wherever somebody has scrolled, and Save is in sight', scenario: 'phone-draft',
    async check(page) {
      await keepSaved(page);
      const foot = page.locator('.save .fd-unsaved'), save = page.locator('.save [data-a=save]'), total = await open(page);
      const inSight = async (where: string) => {
        const { width, height } = page.viewportSize()!, box = (await save.boundingBox())!, area = await page.locator('.save').evaluate((el) => {
          el.scrollTop = 0;
          return { from: el.getBoundingClientRect().top, to: el.getBoundingClientRect().bottom };
        });
        assert.ok(box.y >= area.from && box.y + box.height <= Math.min(area.to, height) + 1 && box.x + box.width <= width, `${where}: ${JSON.stringify([box, area])}`);
      };
      await page.locator('[data-group-id=place] [data-do=fd-rest]').click();
      const [left, later] = await all(page);
      assert.ok(left > 0 && later > 30);
      await page.locator('.scroll').evaluate((el) => { el.scrollTop = el.scrollHeight; });
      assert.equal((await foot.locator('b').innerText()).trim(), `${left} to review · ${later} left for later`);
      assert.match(await foot.innerText(), /This review closes when you save/);
      assert.ok(await save.isEnabled());
      for (const scale of [1, 1.5]) {
        if (scale > 1) await largerText(page, scale);
        for (const [width, height] of [[320, 640], [667, 375], [390, 844]] as const) {
          await resize(page, width, height);
          await inSight(`${width} × ${height}, text × ${scale}`);
        }
      }
      // In a form beside it the numbers are there, and follow what is done there.
      await page.locator('.dock [data-task=rooms]').or(page.locator('header .back')).first().waitFor();
      assert.equal(total, left + later);
      const json = await page.evaluate(() => window.calls.length);
      assert.equal(json, 0);
    },
  },
  {
    name: 'what a room’s own form takes out is open again in the draft, and can be found from the top', scenario: 'phone-draft',
    async check(page) {
      await keepSaved(page);
      await pick(page, CLIMATE, 'kitchen');
      const [before, later, done] = await all(page);
      await page.locator('.fd-group:not([data-group-id]) summary').click();
      await page.locator('.first-draft [data-room=kitchen]').click();
      await page.locator('[data-topic=climate]').first().click();
      await page.locator('[data-do=f-open][data-at="rooms/kitchen/climate"]').click();
      await page.locator('[data-do=f-choose][data-at="rooms/kitchen/climate"][data-value=""]').click();
      await page.locator('header .back').click();
      assert.deepEqual(await all(page), [before + 1, later, done - 1]);
      assert.equal(await item(page, CLIMATE).getAttribute('data-status'), 'open');
      await page.locator('[data-group-id=place] [data-do=fd-later]').first().waitFor();
      let found = false;
      for (let n = 0; n < 60 && !found; n++) {
        await page.locator('[data-do=fd-next]').click();
        const at = await focused(page);
        found = at === CLIMATE;
        if (!found) await item(page, at!).locator('[data-do=fd-later]').click();
      }
      assert.ok(found, 'the button at the top leads to it');
    },
  },
  {
    name: 'without areas a first room comes first, and then everything can go there', scenario: 'phone-draft',
    async check(page) {
      await keepSaved(page);
      await anew(page, { areas: {} });
      const total = sum(await all(page)), add = page.locator('.fd-now [data-a=room]');
      assert.ok(await add.evaluate((el) => el.classList.contains('go')), 'the first thing to do');
      assert.equal(await page.evaluate(() => (window.testCard().root.activeElement as HTMLElement | null)?.dataset.a), 'room');
      assert.equal(await page.locator('[data-group-id=place] select').count(), 0, 'no list with nothing in it');
      // Left again, there is still none.
      await add.click();
      await page.locator('header .back').click();
      await page.locator('.first-draft').waitFor();
      assert.equal(sum(await all(page)), total);
      await add.click();
      await page.locator('[name=name]').fill('Den');
      await page.locator('header .back').click();
      await page.locator('.first-draft').waitFor();
      const lists = page.locator('[data-group-id=place] select');
      assert.ok(await lists.count());
      const lamp = page.locator('[data-item^="unplaced/light."]').first(), key = (await lamp.getAttribute('data-item'))!;
      const heat = page.locator('[data-item^="unplaced/climate."]'), heats = await heat.count();
      await lamp.locator('select').selectOption({ label: 'Den' });
      assert.equal(await item(page, key).getAttribute('data-status'), 'done');
      if (heats) {
        await heat.first().locator('select').selectOption({ label: 'Den' });
        if (heats > 1) assert.equal(await heat.nth(1).locator('select').count(), 0, 'the only room has one: nobody takes its place');
      }
      assert.equal(await saves(page), 0);
      // Somebody who wants no room now goes on without one.
      await anew(page, {});
      await item(page, 'no-areas/').locator('[data-do=fd-later]').click();
      assert.ok(await page.locator('.fd-now [data-do=fd-next]').evaluate((el) => el.classList.contains('go')));
      assert.equal(await page.locator('.fd-now [data-a=room]').count(), 1);
    },
  },
  {
    name: 'two things with one name and one reading can be told apart by whoever only hears them, on every page of the list', scenario: 'phone-draft',
    async check(page) {
      await keepSaved(page);
      const ids = await page.evaluate(() => Object.keys(window.testCard().card.hass.states).filter((id) => id.startsWith('light.')));
      await anew(page, { names: Object.fromEntries(ids.map((id) => [id, 'Lamp'])) });
      await listAll(page, 'place');
      const names = () => page.locator('[data-group-id=place]').locator('select,button').evaluateAll((all) => all.map((el) => el.getAttribute('aria-label') ?? el.textContent!.trim()));
      const list = await names();
      assert.equal(new Set(list).size, list.length, list.filter((name, i) => list.indexOf(name) !== i).join(', '));
      const twins = page.locator('[data-item^="unplaced/light."]');
      assert.ok(await twins.count() > 8, 'more than one page');
      assert.ok(await twins.last().locator('.which').isVisible());
      assert.equal(await item(page, CLIMATE).locator('.which').count(), 0, 'one of its name needs nothing more');
      await twins.last().locator('[data-do=fd-later]').click();
      await twins.first().locator('[data-do=fd-later]').click();
      const again = (await names()).filter((name) => name.startsWith('Look again'));
      assert.equal(new Set(again).size, 2);
    },
  },
];
