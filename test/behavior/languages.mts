// The settings editor lets someone correct a translation in another language without switching the page.
import assert from 'node:assert/strict';
import type { Behavior } from './common.mts';

export const languageForms: Behavior = {
  name: 'each box for a French or German count shows numbers that use that form',
  scenario: 'texts',
  async check(page) {
    const language = page.locator('.find select');
    const boxes = page.locator('textarea[data-text="{n} light on|{n} lights on"]');
    await page.locator('.find input').fill('light on');
    for (const id of ['fr', 'de']) {
      await language.selectOption(id);
      const rules = new Intl.PluralRules(id);
      const forms = rules.resolvedOptions().pluralCategories;
      assert.equal(await boxes.count(), forms.length);
      for (const form of forms) {
        const box = boxes.and(page.locator(`[data-form="${form}"]`));
        assert.equal(await box.getAttribute('lang'), id);
        const example = (await box.getAttribute('aria-label'))?.match(/\((\d+)/)?.[1];
        assert.ok(example, `${id} needs an example for ${form}`);
        assert.equal(rules.select(Number(example)), form);
      }
    }
  },
};
