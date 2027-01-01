// What a control is called aloud has the words in it that stand on it, in every scenario but the room panel's: whoever controls a page by voice
// says what they see. And every field has a name, and no button is inside another.
//
//   node test/spoken.mts      (run npm run build first)

import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { everyScenario } from './every-scenario.mts';
import { prepare } from './page.mts';

const CARDS = ['fancy-cards', 'floorplan-panel', 'home-health', 'home-settings', 'laundry-panel', 'lights-panel', 'robot-panel'];
const pages = Math.max(2, Math.min(8, Math.floor(availableParallelism() / 4)));

const { scenarios, problems } = await everyScenario(CARDS, pages, async (page, { fixture, sc }, problem) => {
  const args = await prepare(page, fixture, sc);
  const found = await page.evaluate(async (args) => {
    await window.mount(...args);
    const found: string[] = [], plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim();
    const shown = (el: Element | null) => !!el?.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const look = (root: Document | ShadowRoot) => {
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot && el.localName !== 'ha-icon') look(el.shadowRoot);
        if (!shown(el)) continue;
        const label = el.getAttribute('aria-label'), name = `${el.localName}.${el.getAttribute('class') ?? ''} "${label ?? ''}"`;
        if (el.matches('button button,a button,[role=button] button,button a,[role=button] [role=button]')) found.push(`${name} is in another button`);
        if (el.matches('input,select,textarea') && !label && !el.getAttribute('title') && !(el as HTMLInputElement).labels?.length) found.push(`${name} has no name`);
        // A chart has its values on it, and a photo the time. Neither is what it is called.
        if (!label || !el.matches('button,a,[role=button],[role=slider],[role=switch]') || el.matches('.cr-day,.photos')) continue;
        // The name itself, without the small words below it
        const words = [el, ...el.querySelectorAll(':not(small,small *,style,[aria-hidden=true],[aria-hidden=true] *)')].filter(shown)
          .flatMap((one) => [...one.childNodes]).map((node) => (node instanceof Text ? plain(node.data) : '')).filter((text) => /\p{L}{2}/u.test(text));
        if (words[0] && !plain(label).includes(words[0])) found.push(`${name} shows "${words[0]}"`);
      }
    };
    look(document);
    return found;
  }, args);
  found.forEach(problem);
});
problems.forEach((one) => console.log(one));
assert.deepEqual(problems, []);
console.log(`Passed: in ${scenarios} scenarios every control is called what stands on it`);
