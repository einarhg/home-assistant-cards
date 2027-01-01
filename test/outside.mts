// Nonsense from outside: states, attributes and answers of Home Assistant that no integration should give, and some do. A card may show less
// then, but it draws. The nonsense goes by a seed, so a failure comes again:
//
//   node test/outside.mts          (run npm run build first)
//   SEED=7 node test/outside.mts   the same with other nonsense

import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { everyScenario } from './every-scenario.mts';
import type { Extra, States } from './harness.ts';
import { prepare } from './page.mts';

const SEED = Number(process.env.SEED ?? 1);
/** Numbers from 0 to 1 that are the same every time (mulberry32). */
function randomFrom(seed: number) {
  let at = seed;
  return () => {
    at = (at + 0x6d2b79f5) | 0;
    let mixed = Math.imul(at ^ (at >>> 15), 1 | at);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}
const NONSENSE: readonly unknown[] = [null, '', 'nonsense', -1, 0, 1e9, 0.5, true, false, [], {}, [null], [{}], ['nonsense', 3], { nonsense: null }, 'unknown', '2026-13-45T99:99:99', '<b>x</b>', 'javascript:x', '//other.test/x'];
type Random = () => number;
const pick = (random: Random) => structuredClone(NONSENSE[Math.floor(random() * NONSENSE.length)]);

/** Every state stays one: Home Assistant gives each a text and attributes. What is in them is anybody's guess. */
const oddStates = (states: States, random: Random) => Object.fromEntries(Object.entries(states).map(([id, state]) => {
  if (!state || random() < 0.3) return [id, state];
  const attributes = Object.fromEntries(Object.entries(state.attributes ?? {}).map(([name, value]) => [name, random() < 0.4 ? pick(random) : value]));
  return [id, { ...state, state: random() < 0.25 ? String(pick(random)) : state.state, attributes }];
}));
/** An answer with some of it gone wrong, at any depth. */
function odd(value: unknown, random: Random, depth = 0): unknown {
  if (random() < (depth ? 0.12 : 0.25)) return pick(random);
  if (Array.isArray(value)) return value.map((one) => odd(one, random, depth + 1));
  if (typeof value === 'object' && value) return Object.fromEntries(Object.entries(value).map(([name, one]) => [name, odd(one, random, depth + 1)]));
  return value;
}
const seedOf = (text: string) => [...text].reduce((sum, letter) => Math.imul(sum, 31) + letter.charCodeAt(0), SEED);

const { scenarios, problems: found } = await everyScenario(process.argv.slice(2), Math.max(2, Math.min(8, Math.floor(availableParallelism() / 4))), async (page, { card, fixture, sc }, problem) => {
  const [tag, config, states, extra = {}, prep = []] = await prepare(page, fixture, sc);
  /** What the card says by itself when it can't be drawn: one scenario is about that. */
  const before = await page.evaluate(async (args) => {
    await window.mount(...args);
    return window.testCard().root.querySelector('.trouble')?.textContent;
  }, [tag, config, states, extra, []] as Parameters<Window['mount']>);
  for (const round of ['states', 'answers', 'both']) {
    const random = randomFrom(seedOf(`${card} ${sc.name} ${round}`));
    const { ws, subscribe, ...rest } = extra, more: Extra = { ...rest, ...(ws && { ws }), ...(subscribe && { subscribe }) };
    if (round !== 'states') Object.assign(more, { ...(ws && { ws: odd(ws, random, 1) }), ...(subscribe && { subscribe: odd(subscribe, random, 1) }) });
    const shown = await page.evaluate(async ([tag, config, states, extra, prep]) => {
      // What a scenario presses first may not be there now.
      await window.mount(tag, config, states, extra, prep).catch((error: unknown) => { if (!/^Error: prep:/.test(String(error))) throw error; });
      await new Promise((done) => { setTimeout(done, 60); });
      const { root } = window.testCard();
      return { empty: !root.querySelector(':not(style)'), failed: root.querySelector('.trouble')?.textContent };
    }, [tag, config, round === 'answers' ? states : oddStates(states, random), more, prep] as const);
    if (shown.empty) problem(`${round}: nothing is drawn`);
    if (shown.failed && shown.failed !== before) problem(`${round}: ${shown.failed.trim().slice(0, 120)}`);
  }
});
/** Pictures at addresses that are nonsense aren't there. */
const problems = found.filter((one) => !one.includes('Failed to load resource'));
problems.forEach((one) => console.log(one.slice(0, 400)));
assert.equal(problems.length, 0, `${problems.length} problems with the seed ${SEED}`);
console.log(`Passed: ${scenarios} scenarios draw with nonsense from outside, seed ${SEED}`);
