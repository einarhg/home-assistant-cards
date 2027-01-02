import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { enterOnButton, inNoTime, offerNewerCards, overPhone, putText } from './common.mts';
import type { Behavior } from './common.mts';

/** Home Assistant keeps what is saved. `calls` has every page that was. */
export const keepSaved = (page: Page) => page.evaluate(() => {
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
/** Picks an entity in the field at the end of this path, such as "light" or "actions/0/run". */
export async function pickEntity(page: Page, field: string, id: string) {
  await page.locator(`[data-do=f-open][data-at$="/${field}"]`).click();
  await page.locator('.choices input[type=search]').fill(id);
  await page.locator(`[data-do=f-choose][data-value="${id}"]`).click();
}
const ownTexts = (page: Page) => page.evaluate(() => (window.settings as { texts?: Record<string, Record<string, unknown>> }).texts);

/** Somebody else saves from now on: `change` gets the settings there are. */
const theySave = (page: Page, change: string) => page.evaluate((change) => {
  const settings = structuredClone(window.settings);
  (new Function('settings', change) as (settings: unknown) => void)(settings);
  window.settings = settings;
}, change);
/** From now on `calls` has what is copied. One listener for the page, which several checks use. */
export const seeCopies = (page: Page) => page.evaluate(() => {
  window.calls = [];
  document.oncopy = () => { window.calls.push((document.activeElement as HTMLTextAreaElement).value); };
});
async function advanced(page: Page) {
  const closed = page.locator('.advanced:not([open]) > summary');
  if (await closed.count()) await closed.click();
}

type Rooms = { rooms: Record<string, Record<string, unknown>> };

export const homeSettings: Behavior[] = [
  {
    name: 'the styles of the background keep their names whole on a phone, and Cancel stands beside Save on every screen', scenario: 'form-background',
    async check(page) {
      for (const width of [340, 390, 400, 430, 700, 1150]) {
        await page.setViewportSize({ width, height: 844 });
        const [broken, rows] = await page.evaluate(() => {
          const { root } = window.testCard();
          const lines = (node: Text, from: number, to: number) => {
            const range = document.createRange();
            range.setStart(node, from);
            range.setEnd(node, to);
            return new Set(Array.from(range.getClientRects(), ({ top }) => Math.round(top))).size;
          };
          const names = Array.from(root.querySelectorAll('.skies .tick'), (el) => {
            const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), split: string[] = [];
            while (walk.nextNode()) {
              const node = walk.currentNode as Text;
              for (const { 0: word, index } of node.data.matchAll(/\S+/g)) if (lines(node, index, index + word.length) > 1) split.push(word);
            }
            return split;
          });
          return [names.flat(), new Set(Array.from(root.querySelectorAll('.save>.btns>.btn'), (el) => Math.round(el.getBoundingClientRect().top))).size] as const;
        });
        assert.deepEqual([broken, rows], [[], 1], `${width} wide`);
      }
    },
  },
  {
    name: 'a home without a floor plan draws its first one from the overview', scenario: 'fine',
    async check(page) {
      await page.evaluate(() => {
        const { devices } = window.settings as { devices: object[] };
        const doors = devices.flatMap((device, n) => ('opening' in device ? [[`devices.${n}.opening`, null]] : []));
        return window.changeHome({ plan: null, ...Object.fromEntries(doors) });
      });
      await page.locator('.map-tools [data-a=draw]').click();
      await page.locator('article.canvas').waitFor();
    },
  },
  {
    name: 'a home without settings is sent to an LLM first, with the sentence for it', scenario: 'missing',
    async check(page) {
      await seeCopies(page);
      const [first, ...others] = await page.locator('article button').allInnerTexts();
      assert.equal(first, 'Copy this for an LLM');
      assert.deepEqual(others, ['Start with one room', 'Draft from all areas']);
      assert.equal(await page.locator('.btn.go').count(), 1);
      await page.locator('[data-a=ask]').click();
      await page.locator('.toast.on', { hasText: 'Give it to an LLM' }).waitFor();
      assert.deepEqual(await page.evaluate(() => window.calls), [await page.locator('.ask').innerText()]);
      await page.evaluate(() => { const { card } = window.testCard(); card.hass = { ...card.hass, user: { is_admin: false } } as typeof card.hass; });
      assert.equal(await page.locator('article button').count(), 0, 'somebody who can’t change them is told no more than that');
    },
  },
  {
    name: 'an LLM gets what the page found that has to be repaired, and the way to the guide', scenario: 'fine',
    async check(page) {
      await seeCopies(page);
      await page.locator('.request summary').click();
      await page.locator('[data-a=ask]').click();
      await page.locator('.toast.on').waitFor();
      const [text = ''] = await page.evaluate(() => window.calls);
      assert.match(text, /docs\/setup\.md#changing-it-later/);
      assert.match(text, /Not in Home Assistant\n- /);
      assert.doesNotMatch(text, /Could be added/);
    },
  },
  {
    name: 'what has to be repaired, what is offline and what could be added are apart, and the first comes first', scenario: 'fine',
    async check(page) {
      const show = (states: string) => page.evaluate((states) => {
        const { card } = window.testCard(), all = { ...card.hass.states };
        if (states === 'gone') delete all['light.demo_kitchen'];
        else all['light.demo_kitchen'] = { state: states, attributes: {} };
        card.hass = { ...card.hass, states: all };
      }, states);
      const under = async (group: string) => (await page.locator('details.' + group).allTextContents()).join();
      await show('gone');
      await page.waitForFunction(() => /Kitchen\s*Light or switch light\.demo_kitchen\s*Replace/.test(window.testCard().root.querySelector('details.repair')?.textContent ?? ''));
      assert.match(await page.locator('.content .scroll > details > summary').first().textContent() ?? '', /Needs repair/);
      await show('unavailable');
      await page.waitForFunction(() => /Kitchen\s*Light or switch light\.demo_kitchen\s*Replace/.test(window.testCard().root.querySelector('details.away')?.textContent ?? ''));
      assert.doesNotMatch(await under('repair'), /light\.demo_kitchen\b(?!_)/);
      assert.match(await under('more'), /Mower/);
    },
  },
  {
    name: 'a refused save stays on the page with its reason, and can be tried again', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await advanced(page);
      await page.locator('[data-a=edit]').click();
      const editor = page.locator('textarea');
      await putText(editor, (await editor.inputValue()).replace('"Kitchen"', '"Galley"'));
      assert.match(await page.locator('.changes').textContent() ?? '', /Changes to review 1.*rooms\.kitchen\.name Kitchen → Galley/s);
      await page.evaluate(() => {
        const { hass } = window.testCard().card, ask = hass.callWS;
        let refuse = true;
        hass.callWS = (m) => (m.type === 'lovelace/config/save' && refuse ? (refuse = false, Promise.reject(new Error('Refused'))) : ask(m));
      });
      await page.locator('[data-a=save]').click();
      const refused = page.locator('.refused');
      await refused.waitFor();
      await page.locator('.toast.on').waitFor({ state: 'detached' });
      assert.match(await refused.textContent() ?? '', /Not saved: Refused.*still here/s);
      assert.equal(await page.locator('[data-a=save]').isDisabled(), false);
      await page.locator('[data-a=save]').click();
      await page.locator('.saved').waitFor();
      assert.equal(await page.evaluate(() => (window.settings as Rooms).rooms.kitchen!.name), 'Galley');
    },
  },
  ...([['mine', 'Galley'], ['theirs', 'Scullery']] as const).map(([keep, name]): Behavior => ({
    name: `of two editors, the second takes in what the first saved, and decides only where both changed the same: ${keep}`, scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await advanced(page);
      await page.locator('[data-a=edit]').click();
      const editor = page.locator('textarea');
      await putText(editor, (await editor.inputValue()).replace('"Kitchen"', '"Galley"').replace('"Office"', '"Study"'));
      await theySave(page, 'settings.rooms.kitchen.name = "Scullery"; settings.rooms.bedroom.name = "Nursery";');
      const save = page.locator('[data-a=save]');
      await save.click();
      await page.locator('.refused', { hasText: 'Somebody else changed' }).waitFor();
      assert.ok(await save.isDisabled(), 'trying again can’t work');
      await page.locator('[data-a=merge]').click();
      assert.match(await page.locator('.refused').textContent() ?? '', /rooms\.kitchen\.name\s+Yours: Galley\s*Theirs: Scullery/);
      await page.locator(`[data-keep=${keep}]`).click();
      assert.equal(await page.locator('.refused').count(), 0);
      await save.click();
      await page.locator('.saved').waitFor();
      const { rooms } = await page.evaluate(() => window.settings as Rooms);
      assert.deepEqual([rooms.kitchen!.name, rooms.office!.name, rooms.bedroom!.name], [name, 'Study', 'Nursery']);
    },
  })),
  {
    name: 'in the form of a room, too, what was picked goes on top of what somebody else saved', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await page.locator('[data-a=rooms]').click();
      await page.locator('[data-room=kitchen]').click();
      await page.locator('input[name=name]').fill('Galley');
      await theySave(page, 'settings.rooms.kitchen.name = "Scullery"; settings.rooms.office.name = "Study";');
      await page.locator('[data-a=save]').click();
      await page.locator('[data-a=merge]').click();
      assert.match(await page.locator('.refused').textContent() ?? '', /rooms\.kitchen\.name\s+Yours: Galley\s*Theirs: Scullery/);
      assert.ok(await page.locator('[data-a=save]').isDisabled(), 'first somebody decides');
      await page.locator('[data-keep=mine]').click();
      assert.match(await page.locator('.changes [role=status]').textContent() ?? '', /Scullery → Galley/);
      await page.locator('[data-a=save]').click();
      await page.locator('.saved').waitFor();
      const { rooms } = await page.evaluate(() => window.settings as Rooms);
      assert.deepEqual([rooms.kitchen!.name, rooms.office!.name], ['Galley', 'Study']);
    },
  },
  {
    name: 'a button gets another name while somebody else gives another one a second tap, and both stay', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      type Buttons = { actions: { name: string; confirm?: boolean }[] };
      const buttons = async () => (await page.evaluate(() => window.settings as Buttons)).actions.map(({ name, confirm }) => [name, !!confirm]);
      await page.locator('[data-a=buttons]').click();
      const rename = async (name: string) => {
        await page.locator('[data-do=open]').first().click();
        await page.locator('[name$="/name"]').fill(name);
      };
      const before = await buttons();
      await rename('Wind down');
      await theySave(page, 'settings.actions[1].confirm = true; settings.rooms.office.name = "Study";');
      await page.locator('[data-a=save]').click();
      await page.locator('[data-a=merge]').click();
      assert.equal(await page.locator('[data-keep]').count(), 0, 'nothing has to be decided');
      await page.locator('[data-a=save]').click();
      await page.locator('.saved').waitFor();
      assert.deepEqual(await buttons(), [['Wind down', before[0]![1]], [before[1]![0], true], ...before.slice(2)]);
      // Now both change the same one, and somebody saves once more before it is decided.
      await page.locator('[data-a=buttons]').click();
      await rename('Sleep');
      await theySave(page, 'settings.actions[0].name = "Dark";');
      await page.locator('[data-a=save]').click();
      await page.locator('[data-a=merge]').click();
      assert.match(await page.locator('.refused').textContent() ?? '', /actions\.\S+\.name\s+Yours: Sleep\s*Theirs: Dark/);
      await page.locator('[data-keep=theirs]').click();
      assert.equal(await page.locator('.refused').count(), 0);
      assert.match(await page.locator('.listed').textContent() ?? '', /Dark/);
    },
  },
  {
    name: 'what goes is open in the review at once, and a long value opens to all of it', scenario: 'fine',
    async check(page) {
      await advanced(page);
      await page.locator('[data-a=edit]').click();
      const editor = page.locator('textarea');
      const settings = JSON.parse(await editor.inputValue()) as Rooms & { films?: unknown };
      const name = 'A name that is much longer than any that a review has room for on its one line';
      settings.rooms.kitchen!.name = name;
      await putText(editor, JSON.stringify(settings));
      assert.equal(await page.locator('.changes').getAttribute('open'), null);
      delete settings.rooms.office;
      await putText(editor, JSON.stringify(settings));
      assert.notEqual(await page.locator('.changes').getAttribute('open'), null);
      assert.match(await page.locator('.changes li').first().textContent() ?? '', /rooms\.office/);
      await page.locator('.changes .value summary', { hasText: 'A name that' }).click();
      assert.ok(await page.locator('.changes pre', { hasText: name }).isVisible());
    },
  },
  {
    name: 'a save can be undone, but not over what somebody else saved since', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      const name = () => page.evaluate(() => (window.settings as Rooms).rooms.kitchen!.name);
      const rename = async () => {
        await page.locator('[data-a=rooms]').click();
        await page.locator('[data-room=kitchen]').click();
        await page.locator('input[name=name]').fill('Galley');
        await page.locator('[data-a=save]').click();
        await page.locator('.saved').waitFor();
      };
      await rename();
      await page.locator('[data-a=undo]').click();
      await page.locator('.saved').waitFor({ state: 'detached' });
      assert.equal(await name(), 'Kitchen');
      await rename();
      await theySave(page, 'settings.rooms.office.name = "Study";');
      await page.locator('[data-a=undo]').click();
      await page.locator('.toast.on', { hasText: 'Not saved: somebody changed' }).waitFor();
      assert.equal(await name(), 'Galley');
      assert.equal(await page.locator('[data-a=undo]').count(), 0);
    },
  },
  ...([
    ['a light', { light: 'light.demo_kitchen' }, 'fancy-rooms-card', /Nook/],
    ['only a thermostat', { climate: 'climate.demo' }, 'fancy-climate-card', /Nook/],
    ['nothing a small card shows', {}, '', /No small card shows Nook/],
  ] as const).map(([what, picks, tag, says]): Behavior => ({
    name: `after a first room with ${what} the page says what to do next, and shows it`, scenario: 'one-room',
    async check(page) {
      await keepSaved(page);
      await page.locator('input[name=name]').fill('Nook');
      for (const [field, id] of Object.entries(picks)) {
        await page.locator(field === 'light' ? '[data-topic=lights]' : '[data-topic=climate]').click();
        await pickEntity(page, field, id);
      }
      await page.locator('[data-a=save]').click();
      const saved = page.locator('.saved');
      await saved.waitFor();
      assert.match(await saved.textContent() ?? '', says);
      assert.equal(await saved.locator('.preview').count(), tag ? 1 : 0);
      assert.equal(await saved.locator('[data-a=undo]').count(), 0, 'there was nothing before');
      assert.match(await saved.textContent() ?? '', /your first settings/);
      if (!tag) return;
      assert.equal(await saved.locator('code').textContent(), `type: custom:${tag}`);
      const preview = page.locator(`.preview ${tag}`);
      assert.match(await preview.evaluate((el) => el.shadowRoot!.textContent) ?? '', /Nook/);
      assert.equal(await page.locator('.preview').evaluate((el: HTMLElement) => el.inert), true, 'nothing is switched by looking at it');
    },
  })),
  {
    name: 'a room that isn’t on the map is told apart from one that is', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await page.locator('[data-a=rooms]').click();
      await page.locator('[data-a=room]:not([data-room])').click();
      await page.locator('input[name=name]').fill('Nook');
      await page.locator('[data-a=save]').click();
      await page.locator('.saved', { hasText: 'not on the map yet' }).waitFor();
    },
  },
  {
    name: 'a first room at 400% reflow has labelled controls, a review and a keyboard save', scenario: 'missing',
    async check(page) {
      await keepSaved(page);
      await page.setViewportSize({ width: 320, height: 640 });
      await enterOnButton(page.getByRole('button', { name: 'Start with one room' }));
      const name = page.getByRole('textbox', { name: 'Room name' });
      assert.ok(await page.getByRole('combobox', { name: 'Area in Home Assistant' }).evaluate((el) => el.matches(':focus')));
      const save = page.getByRole('button', { name: 'Save', exact: true });
      assert.ok(await save.isDisabled());
      await name.fill('Reading nook');
      await enterOnButton(page.locator('[data-topic=lights]'));
      await enterOnButton(page.getByRole('button', { name: 'Light or switch: None' }));
      const search = page.getByRole('searchbox', { name: 'Search' });
      assert.ok(await search.evaluate((el) => el.matches(':focus')), 'the search has the keyboard');
      await search.fill('demo_kitchen');
      await enterOnButton(page.locator('[data-do=f-choose][data-value="light.demo_kitchen"]'));
      assert.ok(await page.getByRole('button', { name: /^Light or switch: (?!None)/ }).evaluate((el) => el.matches(':focus')), 'and then its field again');
      await enterOnButton(page.locator('.changes summary'));
      assert.match(await page.locator('.changes').ariaSnapshot(), /Changes to review[\s\S]*light\.demo_kitchen/);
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
        if (action === 'cancel') {
          await page.locator('[data-a=cancel]').click();
          assert.equal(await page.locator('input[name=name]').inputValue(), 'Galley');
          await page.locator('[data-a=keep]').click();
        }
        await page.locator(`[data-a=${action}]`).click();
        if (action === 'cancel') await page.locator('[data-a=discard]').click();
        await page.locator('[data-a=rooms]').waitFor();
        if (action === 'save') before.rooms.kitchen.name = 'Galley';
        assert.deepEqual(await page.evaluate(() => window.settings), before);
      }
    },
  },
  {
    name: 'an unassigned light appears in the report while the card stays open', scenario: 'fine',
    async check(page) {
      await page.locator('.more > summary').click();
      const unassigned = page.locator('summary', { hasText: 'Lights and thermostats in no room' });
      const before = Number(await unassigned.locator('b').count() && await unassigned.locator('b').textContent());
      await page.evaluate(() => {
        const { card } = window.testCard(), h = card.hass;
        card.hass = { ...h, states: { ...h.states, 'light.extra': { state: 'on' } } };
      });
      await unassigned.locator('b', { hasText: String(before + 1) }).waitFor();
    },
  },
  {
    name: 'a pending save pauses edits and Cancel, a failed save gives the draft back', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await advanced(page);
      await page.locator('[data-a=edit]').click();
      const editor = page.locator('textarea');
      const draft = (await editor.inputValue()).replace('"Kitchen"', '"Before"');
      await putText(editor, draft);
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
      await advanced(page);
      await page.locator('[data-a=edit]').click();
      const editor = page.locator('textarea');
      const text = await editor.inputValue();
      await putText(editor, text.replace('"Kitchen"', '5'));
      assert.match(await page.locator('.check').textContent() ?? '', /rooms\.kitchen\.name expected some text, got 5/);
      assert.ok(await page.locator('[data-a=save]').isDisabled());
      await putText(editor, text.replace('"Kitchen"', '"Galley"'));
      assert.equal(await page.locator('.check').textContent(), 'The format has no mistakes');
      await page.locator('[data-a=save]').click();
      await page.locator('.toast.on').waitFor();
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
        await toast.filter({ hasText: says }).waitFor();
      };
      await advanced(page);
      await page.locator('[data-a=edit]').click();
      await page.locator('.new input').fill('My robot');
      await page.locator('[data-a=module]').click();
      assert.match(await toast.textContent() ?? '', /small letters/);
      assert.equal(await code.count(), 0);
      await page.locator('.new input').fill('my-robot');
      await page.locator('[data-a=module]').click();
      await page.locator('summary', { hasText: 'Module my-robot' }).click();
      assert.equal(await page.locator('.check').textContent(), 'The format has no mistakes', 'what a new one starts as');
      await code.fill('const a = 1;');
      assert.match(await page.locator('.check').textContent() ?? '', /modules\.my-robot expected the code of a device module/);
      await code.fill('export default () => ({');
      await save(/Not saved: the module my-robot doesn’t run/);
      assert.equal(await modules(), undefined);
      await code.fill('export default () => ({});');
      await save(/Saved/);
      assert.deepEqual(await modules(), { 'my-robot': 'export default () => ({});' });
      await page.locator('.more > summary').click();
      await page.locator('summary', { hasText: 'Private modules' }).click();
      assert.ok(await page.getByText('my-robot: no device asks for it').isVisible());
      await advanced(page);
      await page.locator('[data-a=edit]').click();
      assert.doesNotMatch(await page.locator('textarea').first().inputValue(), /my-robot/);
      await page.locator('summary', { hasText: 'Module my-robot' }).click();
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
      await advanced(page);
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
      await seeCopies(page);
      await advanced(page);
      const copy = page.locator('[data-a=copy]'), toast = page.locator('.toast.on');
      await copy.click();
      await toast.filter({ hasText: 'Copied' }).waitFor();
      const [copied, settings] = await page.evaluate(() => [window.calls.map((text) => JSON.parse(text)), window.settings]);
      assert.deepEqual(copied, [settings]);
      // A mouse click need not focus a button. A keyboard user must keep focus, even after a failed copy.
      await page.evaluate(() => { document.execCommand = () => false; });
      await enterOnButton(copy);
      await toast.filter({ hasText: 'Could not copy' }).waitFor();
      // The next check on this page has the browser's own again.
      await page.evaluate(() => { delete (document as Partial<Document>).execCommand; });
      assert.ok(await copy.evaluate((el) => window.testCard().root.activeElement === el));
    },
  },
  ...([{ id: 'one', is_admin: false }, { id: 'two', is_admin: true }, { id: 'two', is_admin: false }].map((user): Behavior => ({
    name: 'mounted editor discards private state for ' + JSON.stringify(user), scenario: 'fine',
    async check(page) {
      await page.evaluate(() => {
        const { card } = window.testCard();
        card.hass = window.makeHass(card.hass.states, { user: { id: 'one', is_admin: true } });
      });
      await advanced(page);
      await page.locator('[data-a=edit]').click();
      await putText(page.locator('textarea'), '{"draft":"Private draft"}');
      await page.evaluate((user) => {
        const { card } = window.testCard();
        card.hass = window.makeHass(card.hass.states, { user });
      }, user);
      await page.locator('[data-a=save]').waitFor({ state: 'detached' });
      assert.equal(await page.locator('textarea').count(), 0);
      assert.equal(await page.evaluate(() => (window.testCard().card as unknown as { unsaved: boolean }).unsaved), false);
    },
  }))),
  ...(['mine', 'theirs'] as const).map((keep): Behavior => ({
    name: 'concurrent text changes preserve other labels and resolve shared keys ' + keep, scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await page.locator('[data-a=texts]').click();
      await page.locator('[type=search]').fill('configured');
      await page.locator('.text textarea').first().fill('Mine');
      await page.locator('[type=search]').fill('Bedroom');
      await page.evaluate(() => window.changeHome({ texts: { en: { Configured: 'Theirs', Lights: 'Lamps' } } }));
      assert.ok(await page.locator('[data-a=save]').isDisabled());
      await page.locator('[data-a=merge]').click();
      await page.locator('[data-keep=' + keep + ']').click();
      if (keep === 'mine') {
        await keepSaved(page);
        await page.locator('[data-a=save]').click();
        await page.locator('.saved').waitFor();
      }
      assert.deepEqual(await ownTexts(page), { en: { Configured: keep === 'mine' ? 'Mine' : 'Theirs', Lights: 'Lamps' } });
    },
  })),
  {
    name: 'a text is found by what the screen says, and its correction shows as soon as it is saved', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      await page.locator('[data-a=texts]').click();
      const [search, save, first] = [page.locator('[type=search]'), page.locator('[data-a=save]'), page.locator('.text').first()];
      assert.ok(await save.isDisabled(), 'nothing is changed yet');
      await search.fill('configured');
      assert.equal(await first.locator('span').textContent(), 'Configured');
      await first.locator('textarea').fill('All {set}');
      assert.match(await page.locator('.check').textContent() ?? '', /Configured has \{set\}, which nothing fills in/);
      assert.ok(await save.isDisabled());
      await first.locator('textarea').fill('All <b>set</b> & "done"');
      assert.equal(await page.locator('.check').textContent(), '');
      await save.click();
      await page.locator('.toast.on').waitFor();
      assert.deepEqual(await ownTexts(page), { en: { 'Configured': 'All <b>set</b> & "done"' } });
      assert.equal(await page.locator('header span').textContent(), 'All <b>set</b> & "done"');
      // An empty box brings back what the cards say.
      await page.locator('[data-a=texts]').click();
      await page.locator('summary', { hasText: 'Your own words' }).click();
      await first.locator('textarea').fill('');
      await save.click();
      await page.locator('header span', { hasText: 'Configured' }).waitFor();
      assert.equal(await ownTexts(page), undefined);
    },
  },
  {
    name: 'somebody can type on in the middle of the settings, while the page says what is wrong with them', scenario: 'fine',
    async check(page) {
      await advanced(page);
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
      await page.locator('.toast.on').waitFor();
      assert.deepEqual(await ownTexts(page), { en: { Dim: 'Dimmer', Stationworking: 'Emptying' } });
      // Another language has words of its own, and Cancel forgets what was typed.
      await page.locator('[data-a=texts]').click();
      await page.locator('.find select').selectOption('is');
      assert.equal(await page.locator('summary', { hasText: 'Your own words' }).count(), 0);
      await page.locator('[type=search]').fill('Dim');
      await page.locator('.text textarea').first().fill('Rökkur');
      await page.locator('[data-a=cancel]').click();
      await page.locator('[data-a=discard]').click();
      await page.locator('[data-a=texts]').click();
      assert.equal(await page.locator('[data-a=save]').isDisabled(), true);
    },
  },
  {
    name: 'what the page says at the bottom of the screen can be read there, on a phone too', scenario: 'fine',
    async check(page) {
      await advanced(page);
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
      await advanced(page);
      await page.locator('[data-a=edit]').click();
      const editor = page.locator('textarea');
      const mine = (await editor.inputValue()).replace('"Kitchen"', '"Galley"');
      await putText(editor, mine);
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
      await toast.waitFor();
      assert.equal(await toast.textContent(), 'Not saved: somebody changed the settings meanwhile');
      assert.deepEqual([await editor.inputValue(), await page.evaluate(() => window.calls)], [mine, []]);
      assert.match(await page.locator('.refused').textContent() ?? '', /Somebody else changed the settings meanwhile/);
    },
  },
  {
    name: 'what somebody types survives updates from Home Assistant', scenario: 'phone-draft',
    async check(page) {
      await page.locator('.first-draft .advanced summary').click();
      await page.locator('.first-draft [data-a=edit]').click();
      await page.locator('textarea').fill('{"version": 2');
      await page.evaluate(() => {
        const { card } = window.testCard();
        card.hass = { ...card.hass, states: {} };
      });
      assert.equal(await page.locator('textarea').inputValue(), '{"version": 2');
      assert.match(await page.locator('.check').textContent() ?? '', /isn’t JSON/);
      await page.locator('[data-a=cancel]').click();
      await page.locator('[data-a=discard]').click();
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
      await advanced(page);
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
