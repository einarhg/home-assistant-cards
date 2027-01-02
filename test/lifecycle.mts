// What a card leaves behind. Each of these screens gets forty other accounts and connections, and leaves the page now and then. It then has as many
// subscriptions, listeners and timers as in the beginning, and once it is gone only what belongs to the whole page is left.
//
//   node test/lifecycle.mts      (run npm run build first)

import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import type { Page } from 'playwright';
import type { Fixture } from './fixture-types.mts';
import { openPage, prepare, readCards } from './page.mts';

const SCREENS: Record<string, readonly string[]> = {
  'floorplan-panel': ['day-busy', 'film', 'library', 'climate-week', 'phone-settings', 'photos', 'movie-night', 'townhouse-security'],
  'room-panel': ['home-busy', 'music-playing', 'movie-shelf', 'photos'],
  'fancy-cards': ['films-shelf', 'music-playing', 'heating', 'hero-day-rain', 'devices-townhouse'],
  'home-health': ['health'], 'lights-panel': ['now'], 'laundry-panel': ['running'], 'robot-panel': ['settings'], 'home-settings': ['fine', 'form-plan'],
};
/** The settings and the newest cards are for all cards of a page together, also while there is none for a moment. */
const PAGE = { subscriptions: { 'lovelace/resources/subscribe': 1, lovelace_updated: 1 }, ready: 1 };

interface Counts { subscriptions: Record<string, number>; ready: number; listeners: Record<string, number>; intervals: number }
declare global { interface Window { counts(): Counts; connectAs(n: number): void } }

/** Counts from now on what is added to the page and not taken away again. */
const watch = (page: Page) => page.evaluate(() => {
  const listeners = new Map<string, string>(), intervals = new Set<unknown>(), open = new Map<number, string>(), ready = new Set<string>();
  const ids = new WeakMap<object, number>();
  let last = 0;
  const idOf = (one: object) => { if (!ids.has(one)) ids.set(one, ++last); return ids.get(one)!; };
  for (const [where, target] of [['window', window], ['document', document]] as const) {
    const add = target.addEventListener.bind(target) as EventTarget['addEventListener'], drop = target.removeEventListener.bind(target) as EventTarget['removeEventListener'];
    const key = (type: string, listener: object, options: unknown) => {
      const capture = typeof options === 'object' && options ? Reflect.get(options, 'capture') as unknown : options;
      return [where, type, idOf(listener), !!capture].join();
    };
    target.addEventListener = (type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) => {
      if (listener && !(typeof options === 'object' && options.once)) listeners.set(key(type, listener, options), `${where} ${type}`);
      add(type, listener, options);
    };
    target.removeEventListener = (type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions) => {
      if (listener) listeners.delete(key(type, listener, options));
      drop(type, listener, options);
    };
  }
  const { setInterval: begin, clearInterval: end } = window;
  window.setInterval = ((...args: Parameters<typeof begin>) => {
    const id = begin.apply(window, args);
    intervals.add(id);
    return id;
  }) as typeof begin;
  window.clearInterval = (id) => { intervals.delete(id); end.call(window, id); };
  const tally = (all: Iterable<string>) => {
    const by: Record<string, number> = {};
    for (const one of [...all].sort()) by[one] = (by[one] ?? 0) + 1;
    return by;
  };
  window.counts = () => ({ subscriptions: tally(open.values()), ready: ready.size, listeners: tally(listeners.values()), intervals: intervals.size });
  let base: ReturnType<Window['makeHass']> | undefined;
  window.connectAs = (n) => {
    const { card } = window.testCard(), { connection } = base ??= card.hass;
    const opened = (type: string, end: () => void) => {
      const id = ++last;
      open.set(id, type);
      return () => { open.delete(id); end(); };
    };
    const mine = {
      subscribeMessage: async (...args: Parameters<typeof connection.subscribeMessage>) => opened(args[1].type, await connection.subscribeMessage(...args)),
      subscribeEvents: async (_: unknown, type: string) => opened(type, () => {}),
      addEventListener: (_: string, listener: object) => { ready.add(`${n} ${idOf(listener)}`); },
      removeEventListener: (_: string, listener: object) => { ready.delete(`${n} ${idOf(listener)}`); },
    };
    card.hass = { ...base, connection: mine as unknown as typeof connection, user: { id: `viewer ${n % 3}`, is_admin: n % 2 === 0 } };
  };
});

const browser = await chromium.launch(), cards = readCards(), wrong: string[] = [];
const jobs = Object.entries(SCREENS).flatMap(([card, names]) => names.map((name) => ({ card, name })));
const { length } = jobs;
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const { card, name } = job, { default: fixture } = await import(`./fixtures/${card}.mts`) as { default: Fixture };
    const page = await openPage(browser, cards, fixture, (text) => wrong.push(`${card} / ${name}: ${text}`));
    const scenario = fixture.scenarios.find((one) => one.name === name);
    assert.ok(scenario, `${card} has no scenario ${name}`);
    const args = await prepare(page, fixture, scenario);
    await watch(page);
    await page.evaluate((args) => window.mount(...args), args);
    const [first, last, gone] = await page.evaluate(async () => {
      const { card } = window.testCard(), wait = (ms: number) => new Promise((done) => { setTimeout(done, ms); });
      window.connectAs(0);
      await wait(400);
      const first = window.counts();
      for (let n = 1; n <= 40; n++) {
        if (n % 4 === 0) {
          card.remove();
          document.body.append(card);
        }
        window.connectAs(n === 40 ? 0 : n);
        await wait(n % 5 ? 5 : 40);
      }
      await wait(500);
      const last = window.counts();
      card.remove();
      await wait(300);
      return [first, last, window.counts()] as const;
    });
    const compare = (when: string, is: unknown, should: unknown) => {
      try { assert.deepEqual(is, should); } catch { wrong.push(`${card} / ${name}, ${when}: ${JSON.stringify(is)} instead of ${JSON.stringify(should)}`); }
    };
    compare('after forty changes', last, first);
    compare('off the page', { subscriptions: gone.subscriptions, ready: gone.ready, intervals: gone.intervals }, { ...PAGE, intervals: 0 });
    compare('listeners off the page', Object.keys(gone.listeners).filter((one) => !/^(window (pointerdown|pointermove|keydown|wheel)|document visibilitychange)$/.test(one)), []);
    console.log(`${card} / ${name}: ${JSON.stringify(first)}`);
    await page.close();
  }
}));
await browser.close();
assert.deepEqual(wrong, []);
console.log(`Passed: ${length} screens leave nothing behind after forty other accounts and connections`);
