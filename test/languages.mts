// Draws every scenario in other languages than the English of the snapshots. It looks at how the texts show, not at what they say,
// so a better translation breaks no test:
//   - every text goes through `say`: in a made-up language no English is left on the screen, apart from names of the home and what
//     Home Assistant says,
//   - every text fits: what is whole in English is whole in each language of the cards.
//
//   node test/languages.mts                    every card (run npm run build first)
//   node test/languages.mts floorplan-panel    only this one

import { availableParallelism } from 'node:os';
import { FILES, LANGUAGES } from '../src/core/languages.ts';
import { cap } from '../src/core/text.ts';
import { isRecord } from '../src/home/rules.ts';
import { settings as rules } from '../src/home/settings.ts';
import type { Settings } from '../src/home/settings.ts';
import { everyScenario } from './every-scenario.mts';
import { everyText, TEXTS } from './every-text.mts';
import type { Extra } from './harness.ts';
import { prepare } from './page.mts';

/** Pages at the same time. It runs beside the tests that press and hold, so few. */
const PAGES = Math.max(2, Math.min(8, Math.floor(availableParallelism() / 4)));

/** The made-up language: the English texts in the wide letters of Japanese type, which nothing else on the screen has. */
const wide = (text: string) => text.replace(/\{[^}]*\}|[A-Za-z]/g, (part) => (part.length > 1 ? part : String.fromCharCode(part.charCodeAt(0) + 0xfee0)));
const madeUp = everyText(wide);
const [id] = FILES.keys() as Iterable<string>;

const wordsIn = (text: string) => text.toLowerCase().match(/[a-z]{2,}/g) ?? [];
/** Every text in there that isn't the ID of an entity. */
const textsIn = (value: unknown): string[] => (value && typeof value === 'object' ? Object.values(value).flatMap(textsIn)
  : typeof value === 'string' && !/^\w+\.\w+$/.test(value) ? [value] : []);
/** What a device says that the cards have a word for. */
const isTranslated = (value: string) => TEXTS.includes(cap(value.replace(/_/g, ' ')));
const settingsIn = (schema: unknown): string[] => (!schema || typeof schema !== 'object' ? []
  : [...(isRecord(schema) && isRecord(schema.properties) ? Object.keys(schema.properties) : []), ...Object.values(schema).flatMap(settingsIn)]);
/** The page of the settings, also over the map, names those, what an entity's ID can start with, and the option of a card that shows a collection. */
const SETTINGS = [...settingsIn(rules.schema), 'switch', 'collection'];
/** The name of the project, each language as its speakers call it, the halves of a 12-hour clock, kilowatts, millimetres, and a fact that the townhouse's own
 *  module names after its entity. */
const ENGLISH = ['home', 'cards', ...LANGUAGES.flatMap(({ name }) => wordsIn(name)), 'am', 'pm', 'kw', 'mm', 'last', 'meal'];
/** These make room for something else when there is little, in every language: the date of the room panel, the times below a day's chart. */
const GIVES_WAY = /\b(dt|day-t)\b/;

interface Shown { text: string; place: string; cut: boolean }
/** Every text of the mounted card, also those that are read aloud. */
const shown = () => {
  const found: Shown[] = [];
  const look = (root: ShadowRoot) => {
    // What slides in is where it ends up.
    for (const animation of root.getAnimations()) try { animation.finish(); } catch { /* it goes on for ever */ }
    // The name of a room that can go on in a second line is still one word.
    for (const split of root.querySelectorAll('.split')) {
      const name = split.parentElement!;
      split.remove();
      name.replaceChildren(name.textContent!);
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const { parentElement: parent } = node, text = node.nodeValue!.replace(/\s+/g, ' ').trim();
      // What is filled in for a blueprint is for Home Assistant, which takes it in one form only.
      if (!text || !parent || parent.matches('style,textarea,.fill')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const { left, right, width } = range.getBoundingClientRect();
      const beyond = (el: Element) => { const box = el.getBoundingClientRect(); return right > box.right + 1.5 || left < box.left - 1.5; };
      let cut = false;
      // What scrolls sideways is all there. Text that leaves its button runs into what is beside it.
      for (let el: Element | null = parent; width && el && !cut; el = el.parentElement ?? (el.getRootNode() as ShadowRoot).host ?? null) {
        const { overflowX } = getComputedStyle(el);
        if (['auto', 'scroll'].includes(overflowX)) break;
        cut = (overflowX !== 'visible' || el.matches('button,.chip')) && beyond(el);
      }
      found.push({ text, place: `${parent.localName}.${parent.getAttribute('class') ?? ''}`, cut });
    }
    for (const el of root.querySelectorAll('*')) {
      for (const name of ['aria-label', 'title', 'placeholder', 'aria-valuetext', 'alt']) {
        const text = el.getAttribute(name);
        if (text) found.push({ text, place: `${name} of ${el.localName}`, cut: false });
      }
      if (el.shadowRoot && el.localName !== 'ha-icon') look(el.shadowRoot);
    }
  };
  look(window.testCard().root);
  return found;
};

const { scenarios, problems } = await everyScenario(process.argv.slice(2), PAGES, async (page, { card, fixture, sc }, problem) => {
  const [tag, config, states, extra = {}, prep] = await prepare(page, fixture, sc);
  const { settings, ...around } = extra as Extra & { settings?: Settings };
  const draw = async (language: string, texts = settings?.texts) => {
    // A home may have chosen its language. Without settings it is the profile's.
    const home = settings && { ...settings, home: { ...settings.home, language }, ...(texts && { texts }) };
    const hass = { ...around, locale: { ...around.locale, language }, settings: home };
    await page.evaluate((args) => window.mount(...args), [tag, config, states, hass, prep] as Parameters<Window['mount']>);
    return page.evaluate(shown);
  };
  // Without settings there is nowhere to put the words of a made-up language.
  if (settings) {
    const names = [...textsIn([settings, config]), ...textsIn([around, states]).filter((text) => !isTranslated(text))].flatMap(wordsIn);
    const known = new Set([...names, ...ENGLISH, ...(card === 'home-settings' || prep?.some(({ click }) => click === '.to-settings') ? SETTINGS : [])]);
    for (const { text, place } of await draw(id!, { [id!]: madeUp })) {
      // A request for an LLM never has the words of the home, which the made-up ones are. test/unit/plain-path.test.mts looks at those.
      if (/^(pre|p)\.ask/.test(place)) continue;
      // An ID or a place in the settings, such as rooms.kitchen.light, says what it is.
      const words = wordsIn(text.replace(/\S*[._[]\w\S*/g, ' ')).filter((word) => !known.has(word));
      if (words.length) problem(`“${text.slice(0, 120)}” (${place}) doesn't go through say(): ${words.join(' ')}`);
    }
  }
  const english = await draw('en');
  for (const language of FILES.keys()) {
    const other = await draw(language);
    const same = other.length === english.length;
    other.forEach(({ text, place, cut }, i) => {
      const whole = same ? !english[i]!.cut : !english.some((one) => one.place === place && one.cut);
      if (cut && whole && !GIVES_WAY.test(place)) problem(`“${text}” (${place}) doesn't fit in ${language}. In English “${english[i]?.text}” does`);
    });
  }
});
for (const problem of problems) console.log(`  FAIL ${problem}`);
console.log(`${scenarios} scenarios in ${['a made-up language', ...FILES.keys()].join(' and ')}: ${problems.length ? `${problems.length} problem(s)` : 'every text is translated and fits'}`);
process.exit(problems.length ? 1 : 0);
