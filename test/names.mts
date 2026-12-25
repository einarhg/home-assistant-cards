// Draws every scenario with names and texts that would break the page if they got into its HTML as they are. A name comes from the home's
// settings, from Home Assistant or from a music library, and anybody may call a room Kid's "den" & <attic>. A home's own words for the
// cards' texts come from its settings too. They have to show like that:
//   - it becomes no HTML, and ends no attribute,
//   - it isn't made safe twice, which would show as Kid&#39;s.
//
//   node test/names.mts                    every card (run npm run build first)
//   node test/names.mts floorplan-panel    only this one

import { availableParallelism } from 'node:os';
import { everyScenario } from './every-scenario.mts';
import { everyText } from './every-text.mts';
import type { Extra } from './harness.ts';
import { prepare } from './page.mts';

/** Pages at the same time. It runs beside the tests that press and hold, so few. */
const PAGES = Math.max(2, Math.min(8, Math.floor(availableParallelism() / 4)));

/** The end of every name and text. Its tag is one that no card has. */
const AWKWARD = ` <x-name a="b">&'`;
/** Where names are, in settings, states, the registries and a music library. */
const NAMES = new Set(['name', 'short', 'friendly_name', 'name_by_user', 'title', 'media_title', 'media_artist', 'media_series_title']);
const awkward = <T,>(value: T) =>
  JSON.parse(JSON.stringify(value), (key, inside: unknown) => (NAMES.has(key) && typeof inside === 'string' ? inside + AWKWARD : inside)) as T;

const texts = { en: everyText((words) => words + AWKWARD) };

/** What is wrong with the mounted card, and how often a name or a text shows as it is. */
const look = (name: string) => {
  const found: string[] = [];
  let whole = 0;
  const check = (text: string, place: string) => {
    if (text.includes(name)) whole++;
    if (/&(?:lt|gt|amp|quot|#39);/.test(text)) found.push(`a name is made safe twice in ${place}: ${text.replace(/\s+/g, ' ').trim().slice(0, 90)}`);
  };
  const walk = (root: ShadowRoot) => {
    for (const el of root.querySelectorAll('*')) {
      const place = `${el.localName}.${el.getAttribute('class') ?? ''}`;
      if (el.localName === 'x-name') found.push(`a name became HTML in ${el.parentElement?.localName}.${el.parentElement?.getAttribute('class') ?? ''}`);
      for (const attribute of el.attributes) {
        if (/["'<>&]/.test(attribute.name)) found.push(`a name ended an attribute of ${place}`);
        check(attribute.value, `${attribute.name} of ${place}`);
      }
      if (el.localName !== 'style') for (const node of el.childNodes) if (node instanceof Text) check(node.data, place);
      if (el.shadowRoot && el.localName !== 'ha-icon') walk(el.shadowRoot);
    }
  };
  walk(window.testCard().root);
  return { found, whole };
};

let whole = 0;
const { scenarios, problems } = await everyScenario(process.argv.slice(2), PAGES, async (page, { fixture, sc }, problem) => {
  const [tag, config, states, extra, prep] = await prepare(page, fixture, sc);
  const { settings, ...around } = awkward(extra ?? {}) as Extra & { settings?: object };
  const hass = { ...around, ...(settings && { settings: { ...settings, texts } }) };
  await page.evaluate((args) => window.mount(...args), [tag, config, awkward(states), hass, prep] as Parameters<Window['mount']>);
  const drawn = await page.evaluate(look, AWKWARD);
  drawn.found.forEach(problem);
  whole += drawn.whole;
});
if (!whole) problems.push('no name or text showed anywhere');
for (const problem of problems) console.log(`  FAIL ${problem}`);
console.log(`${scenarios} scenarios with awkward names and texts: ${problems.length ? `${problems.length} problem(s)` : `each of ${whole} shows as it is`}`);
process.exit(problems.length ? 1 : 0);
