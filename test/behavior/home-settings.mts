import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { enterOnButton, inNoTime, offerNewerCards, overPhone } from './common.mts';
import type { Behavior } from './common.mts';

/** Home Assistant keeps what is saved. `calls` has every page that was. */
const keepSaved = (page: Page) => page.evaluate(() => {
  const { card } = window.testCard();
  const { callWS } = card.hass;
  window.calls = [];
  card.hass.callWS = (message) => {
    if (message.type === 'lovelace/config/save') {
      window.calls.push(JSON.stringify(message));
      window.settings = (message as unknown as { config: { home_cards: unknown } }).config.home_cards;
    }
    if (message.type === 'lovelace/config') return Promise.resolve({ home_cards: window.settings });
    return message.type === 'lovelace/dashboards/list' ? Promise.resolve([{ url_path: 'home-cards' }]) : callWS(message);
  };
});
const ownTexts = (page: Page) => page.evaluate(() => (window.settings as { texts?: Record<string, Record<string, unknown>> }).texts);

export const homeSettings: Behavior[] = [
  {
    name: 'a first room at 400% reflow has labelled controls, a review and a keyboard save', scenario: 'missing',
    async check(page) {
      await keepSaved(page);
      await page.setViewportSize({ width: 320, height: 640 });
      await enterOnButton(page.getByRole('button', { name: 'Start with one room' }));
      const name = page.getByRole('textbox', { name: 'Room name' });
      assert.ok(await name.evaluate((el) => el.matches(':focus')));
      const save = page.getByRole('button', { name: 'Save', exact: true });
      assert.ok(await save.isDisabled());
      await name.fill('Reading nook');
      await page.getByRole('combobox', { name: 'Light or switch' }).selectOption('light.demo_kitchen');
      assert.match(await page.locator('.room').ariaSnapshot(), /Changes to review[\s\S]*light\.demo_kitchen/);
      assert.ok(await page.locator('article').evaluate((el) => el.scrollWidth <= el.clientWidth));
      await enterOnButton(save);
      await page.locator('[data-a=rooms]').waitFor();
      assert.deepEqual(await page.evaluate(() => window.settings), {
        version: 2, rooms: { 'reading-nook': { name: 'Reading nook', light: 'light.demo_kitchen' } },
      });
    },
  },
  {
    name: 'guided changes leave other settings intact and Cancel discards them', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      const before = await page.evaluate(() => window.settings) as { rooms: { kitchen: { name: string } } };
      for (const action of ['cancel', 'save']) {
        await page.locator('[data-a=rooms]').click();
        await page.locator('[data-room=kitchen]').click();
        assert.ok(await page.locator('[data-a=save]').isDisabled());
        await page.locator('input[name=name]').fill('Galley');
        await page.locator(`[data-a=${action}]`).click();
        await page.locator('[data-a=rooms]').waitFor();
        if (action === 'save') before.rooms.kitchen.name = 'Galley';
        assert.deepEqual(await page.evaluate(() => window.settings), before);
      }
    },
  },
  {
    name: 'an unassigned light appears in the report while the card stays open', scenario: 'fine',
    async check(page) {
      const unassigned = page.locator('summary', { hasText: 'Lights and thermostats in no room' });
      const before = Number(await unassigned.locator('b').count() && await unassigned.locator('b').textContent());
      await page.evaluate(() => {
        const { card } = window.testCard(), h = card.hass;
        card.hass = { ...h, states: { ...h.states, 'light.extra': { state: 'on' } } };
      });
      await unassigned.locator('b', { hasText: String(before + 1) }).waitFor({ timeout: 3000 });
    },
  },
  {
    name: 'a pending save pauses edits and Cancel, a failed save gives the draft back', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await page.locator('[data-a=edit]').click();
      const editor = page.locator('textarea');
      const draft = (await editor.inputValue()).replace('"Kitchen"', '"Before"');
      await editor.fill(draft);
      await page.evaluate(() => {
        const { hass } = window.testCard().card;
        const ask = hass.callWS;
        hass.callWS = (m) => m.type === 'lovelace/config/save' ? new Promise((_, fail) => {
          window.addEventListener('refuse', () => fail(new Error('Refused')), { once: true });
        }) : ask(m);
      });
      await page.locator('[data-a=save]').click();
      await page.locator('article[inert]').waitFor();
      await page.keyboard.type('After');
      await page.locator('[data-a=cancel]').dispatchEvent('click');
      assert.equal(await editor.inputValue(), draft);
      await page.evaluate(() => window.dispatchEvent(new Event('refuse')));
      await page.locator('article:not([inert])').waitFor();
      assert.equal(await editor.inputValue(), draft);
    },
  },
  {
    name: 'a mistake is named while typing and can’t be saved, and what is saved keeps the rest of the page', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await page.locator('[data-a=edit]').click();
      const editor = page.locator('textarea');
      const text = await editor.inputValue();
      await editor.fill(text.replace('"Kitchen"', '5'));
      assert.match(await page.locator('.check').textContent() ?? '', /rooms\.kitchen\.name expected some text, got 5/);
      assert.ok(await page.locator('[data-a=save]').isDisabled());
      await editor.fill(text.replace('"Kitchen"', '"Galley"'));
      assert.equal(await page.locator('.check').textContent(), 'No mistakes');
      await page.locator('[data-a=save]').click();
      await page.locator('.toast.on').waitFor({ timeout: 2000 });
      const [saved, ...more] = await page.evaluate(() => window.calls.map((call) => JSON.parse(call)));
      assert.equal(more.length, 0);
      assert.equal(saved.url_path, 'home-cards');
      assert.equal(saved.config.home_cards.rooms.kitchen.name, 'Galley');
      assert.equal(saved.config.views.length, 1);
      assert.equal(await page.locator('textarea').count(), 0);
    },
  },
  {
    name: 'a device module is added in a box of its own, one that doesn’t run can’t be saved, and an empty box deletes it', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      const modules = () => page.evaluate(() => (window.settings as { modules?: Record<string, string> }).modules);
      const code = page.locator('textarea[data-module]');
      const toast = page.locator('.toast.on');
      const save = async (says: RegExp) => {
        await page.locator('[data-a=save]').click();
        await toast.filter({ hasText: says }).waitFor({ timeout: 2000 });
      };
      await page.locator('[data-a=edit]').click();
      await page.locator('.new input').fill('My robot');
      await page.locator('[data-a=module]').click();
      assert.match(await toast.textContent() ?? '', /small letters/);
      assert.equal(await code.count(), 0);
      await page.locator('.new input').fill('my-robot');
      await page.locator('[data-a=module]').click();
      await page.locator('summary', { hasText: 'my-robot' }).click();
      assert.equal(await page.locator('.check').textContent(), 'No mistakes', 'what a new one starts as');
      await code.fill('const a = 1;');
      assert.match(await page.locator('.check').textContent() ?? '', /modules\.my-robot expected the code of a device module/);
      await code.fill('export default () => ({');
      await save(/Not saved: the module my-robot doesn’t run/);
      assert.equal(await modules(), undefined);
      await code.fill('export default () => ({});');
      await save(/Saved/);
      assert.deepEqual(await modules(), { 'my-robot': 'export default () => ({});' });
      await page.locator('summary', { hasText: 'Private modules' }).click();
      assert.ok(await page.getByText('my-robot: no device asks for it').isVisible());
      await page.locator('[data-a=edit]').click();
      assert.doesNotMatch(await page.locator('textarea').first().inputValue(), /my-robot/);
      await page.locator('summary', { hasText: 'my-robot' }).click();
      await code.fill('');
      await save(/Saved/);
      assert.equal(await modules(), undefined);
    },
  },
  {
    name: 'a module whose box was emptied and that is added again starts anew, in its box too', scenario: 'fine',
    async check(page) {
      const code = page.locator('textarea[data-module="my-robot"]');
      const add = async () => {
        await page.locator('.new input').fill('my-robot');
        await page.locator('[data-a=module]').click();
      };
      await page.locator('[data-a=edit]').click();
      await add();
      const start = await code.inputValue();
      assert.match(start, /export default/);
      await code.evaluate((box: HTMLTextAreaElement) => { box.closest('details')!.open = true; });
      await code.fill('');
      await add();
      assert.equal(await code.inputValue(), start);
    },
  },
  {
    name: 'the settings are copied where the browser has no clipboard for pages, and a copy that fails is no success', scenario: 'fine',
    async check(page) {
      assert.equal(await page.evaluate(() => 'clipboard' in navigator), false, 'as over http');
      await page.evaluate(() => {
        window.calls = [];
        document.addEventListener('copy', () => window.calls.push((document.activeElement as HTMLTextAreaElement).value));
      });
      const copy = page.locator('[data-a=copy]'), toast = page.locator('.toast.on');
      await copy.click();
      await toast.filter({ hasText: 'Copied' }).waitFor({ timeout: 2000 });
      const [copied, settings] = await page.evaluate(() => [window.calls.map((text) => JSON.parse(text)), window.settings]);
      assert.deepEqual(copied, [settings]);
      // A mouse click need not focus a button. A keyboard user must keep focus, even after a failed copy.
      await page.evaluate(() => { document.execCommand = () => false; });
      await enterOnButton(copy);
      await toast.filter({ hasText: 'Could not copy' }).waitFor({ timeout: 2000 });
      assert.ok(await copy.evaluate((el) => window.testCard().root.activeElement === el));
    },
  },
  {
    name: 'a text is found by what the screen says, and its correction shows as soon as it is saved', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await page.locator('[data-a=texts]').click();
      const [search, save, first] = [page.locator('[type=search]'), page.locator('[data-a=save]'), page.locator('.text').first()];
      assert.ok(await save.isDisabled(), 'nothing is changed yet');
      await search.fill('set up');
      assert.equal(await first.locator('span').textContent(), 'Set up');
      await first.locator('textarea').fill('All {set}');
      assert.match(await page.locator('.check').textContent() ?? '', /Set up has \{set\}, which nothing fills in/);
      assert.ok(await save.isDisabled());
      await first.locator('textarea').fill('All <b>set</b> & "done"');
      assert.equal(await page.locator('.check').textContent(), '');
      await save.click();
      await page.locator('.toast.on').waitFor({ timeout: 2000 });
      assert.deepEqual(await ownTexts(page), { en: { 'Set up': 'All <b>set</b> & "done"' } });
      assert.equal(await page.locator('header span').textContent(), 'All <b>set</b> & "done"');
      // An empty box brings back what the cards say.
      await page.locator('[data-a=texts]').click();
      await page.locator('summary', { hasText: 'Your own words' }).click();
      await first.locator('textarea').fill('');
      await save.click();
      await page.locator('header span', { hasText: 'Set up' }).waitFor({ timeout: 2000 });
      assert.equal(await ownTexts(page), undefined);
    },
  },
  {
    name: 'somebody can type on in the middle of the settings, while the page says what is wrong with them', scenario: 'fine',
    async check(page) {
      await page.locator('[data-a=edit]').click();
      const editor = page.locator('textarea');
      const before = await editor.inputValue();
      await editor.evaluate((el: HTMLTextAreaElement) => {
        el.focus();
        el.setSelectionRange(20, 20);
      });
      await page.keyboard.type('abc');
      assert.equal(await editor.inputValue(), `${before.slice(0, 20)}abc${before.slice(20)}`);
      assert.match(await page.locator('.check').textContent() ?? '', /isn’t JSON/);
    },
  },
  {
    name: 'a text stays under the cursor while somebody corrects it, also when the search would now find it first', scenario: 'fine',
    async check(page) {
      await page.locator('[data-a=texts]').click();
      await page.locator('[type=search]').fill('light');
      const row = page.locator('.text').nth(5);
      const [box, name] = [row.locator('textarea').first(), await row.locator('span').textContent()];
      await box.fill('');
      await page.keyboard.type('Lampe'); // as long as what is searched for
      assert.deepEqual([await box.inputValue(), await row.locator('span').textContent()], ['Lampe', name]);
      assert.ok(await box.evaluate((el) => (el.getRootNode() as ShadowRoot).activeElement === el), 'it is still the one that somebody types in');
    },
  },
  {
    name: 'what is typed for a text stays while another is looked for, and a word that only a device says can be added', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await page.locator('[data-a=texts]').click();
      await page.locator('summary', { hasText: 'Lights' }).click();
      const dim = page.locator('.text', { has: page.getByText('Dim', { exact: true }) }).locator('textarea');
      await dim.fill('Dimmer');
      await page.locator('[type=search]').fill('Stationworking');
      await page.locator('[data-a=add]').click();
      await page.locator('.text textarea').fill('Emptying');
      await page.locator('[type=search]').fill('');
      await page.locator('summary', { hasText: 'Lights' }).click();
      assert.equal(await dim.inputValue(), 'Dimmer');
      await page.locator('[data-a=save]').click();
      await page.locator('.toast.on').waitFor({ timeout: 2000 });
      assert.deepEqual(await ownTexts(page), { en: { Dim: 'Dimmer', Stationworking: 'Emptying' } });
      // Another language has words of its own, and Cancel forgets what was typed.
      await page.locator('[data-a=texts]').click();
      await page.locator('.find select').selectOption('is');
      assert.equal(await page.locator('summary', { hasText: 'Your own words' }).count(), 0);
      await page.locator('[type=search]').fill('Dim');
      await page.locator('.text textarea').first().fill('Rökkur');
      await page.locator('[data-a=cancel]').click();
      await page.locator('[data-a=texts]').click();
      assert.equal(await page.locator('[data-a=save]').isDisabled(), true);
    },
  },
  {
    name: 'what the page says at the bottom of the screen can be read there, on a phone too', scenario: 'fine',
    async check(page) {
      await page.locator('[data-a=edit]').click();
      // Keep the short-lived message on screen while the browser changes the viewport and safe area.
      await inNoTime(page, async () => {
        await page.locator('[data-a=module]').click(); // without a name, which has a long answer
        await overPhone(page, '.toast.on');
      });
    },
  },
  {
    name: 'settings that somebody else changed meanwhile are not replaced, and the editor keeps what was typed', scenario: 'fine',
    async check(page) {
      await page.locator('[data-a=edit]').click();
      const editor = page.locator('textarea');
      const mine = (await editor.inputValue()).replace('"Kitchen"', '"Galley"');
      await editor.fill(mine);
      await page.evaluate(() => {
        const { card } = window.testCard();
        const theirs = { home_cards: { ...(window.settings as object), chart: [] } };
        card.hass.callWS = (message) => {
          if (message.type === 'lovelace/config/save') window.calls.push('saved');
          return Promise.resolve(message.type === 'lovelace/dashboards/list' ? [{ url_path: 'home-cards' }] : theirs);
        };
      });
      await page.locator('[data-a=save]').click();
      const toast = page.locator('.toast.on');
      await toast.waitFor({ timeout: 2000 });
      assert.equal(await toast.textContent(), 'Not saved: somebody changed the settings meanwhile');
      assert.deepEqual([await editor.inputValue(), await page.evaluate(() => window.calls)], [mine, []]);
    },
  },
  {
    name: 'what somebody types survives updates from Home Assistant', scenario: 'phone-draft',
    async check(page) {
      await page.locator('textarea').fill('{"version": 2');
      await page.evaluate(() => {
        const { card } = window.testCard();
        card.hass = { ...card.hass, states: {} };
      });
      assert.equal(await page.locator('textarea').inputValue(), '{"version": 2');
      assert.match(await page.locator('.check').textContent() ?? '', /isn’t JSON/);
      await page.locator('[data-a=cancel]').click();
      assert.ok(await page.locator('[data-a=draft]').isVisible());
    },
  },
  {
    name: 'an open page loads newer cards by itself, but not while the settings are in the editor', scenario: 'fine',
    async check(page) {
      let loaded = 0;
      page.on('load', () => { loaded++; });
      await page.locator('[data-a=texts]').click(); // the page is in use, too
      assert.ok(await page.evaluate(() => (window.testCard().card as unknown as { unsaved: boolean }).unsaved), 'nor while its texts are corrected');
      await page.locator('[data-a=cancel]').click();
      await page.locator('[data-a=edit]').click();
      await offerNewerCards(page);
      await page.waitForTimeout(300);
      assert.equal(loaded, 0);
      const again = page.waitForEvent('load');
      await page.locator('[data-a=cancel]').click();
      await again;
      assert.equal(await page.evaluate(() => sessionStorage.getItem('home-cards-loaded-for')), 'http://cards.test/card.js?v=newer');
      await page.evaluate(() => sessionStorage.clear());
    },
  },
];
