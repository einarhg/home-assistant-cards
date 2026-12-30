// A collection by hand, from an empty form to what is saved.
import assert from 'node:assert/strict';
import type { Behavior } from './common.mts';
import { keepSaved } from './home-settings.mts';

interface Saved {
  home: { collections?: unknown }; actions: { id?: string; name: string }[];
}

export const collectionForms: Behavior[] = [
  {
    name: 'a collection is made, filled and saved, its order is changed with the keyboard, and the search finds it', scenario: 'fine',
    async check(page) {
      await keepSaved(page);
      const saved = () => page.evaluate(() => window.settings as never) as Promise<Saved>;
      const field = (name: string) => page.locator(`[name="home/collections/0/${name}"]`), section = 'sections/0';
      await page.locator('.tasks [data-a=collections]').click();
      await page.locator('[data-do=add]').click();
      assert.ok(await page.locator('[data-a=save]').isDisabled(), 'it needs a name first');
      await field('name').fill('Evening');
      await field(`${section}/name`).fill('Before bed');
      for (const device of ['washer', 'front-lock']) {
        await field(`${section}/devices`).selectOption(device);
        assert.equal(await field(`${section}/devices`).inputValue(), '', 'the choice is there for the next one');
      }
      await field(`${section}/actions`).selectOption({ label: 'Goodnight' });
      await page.getByRole('button', { name: /^Front door.*: earlier$/ }).focus();
      await page.keyboard.press('Enter');
      // A link that goes leaves the section open.
      await page.locator(`[data-do=f-add][data-at="home/collections/0/${section}/links"]`).click();
      await page.locator(`[data-do=f-drop][data-at="home/collections/0/${section}/links/0"]`).click();
      assert.ok(await field(`${section}/name`).isVisible());
      await page.locator('[data-a=save]').click();
      await page.locator('.saved').waitFor();
      const { home, actions } = await saved();
      assert.deepEqual(home.collections, [
        { map: true, sections: [{ name: 'Before bed', devices: ['front-lock', 'washer'], actions: ['goodnight'] }], name: 'Evening', id: 'evening' },
      ]);
      assert.equal(actions[0]!.id, 'goodnight');
      await page.locator('[name=task-search]').fill('before bed');
      await page.locator('.matches [data-a=collections]').click();
      assert.equal(await field('name').inputValue(), 'Evening');
    },
  },
];
