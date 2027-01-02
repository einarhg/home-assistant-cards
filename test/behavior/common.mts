// Shared by the checks of what happens when a card is used. No HA credentials or live services.
import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright';

export interface Behavior {
  scenario: string;
  name: string;
  /** It drags with a finger (swipe). Only in Chromium a test can. */
  finger?: true;
  /** It asks for less movement. In Firefox a test can't. */
  still?: true;
  /**
   * It looks at how the weather behind the plan moves. For all others that is painted and stays hidden: without a graphics card, a browser needs
   * most of a small computer to show it.
   */
  moves?: true;
  check(page: Page): Promise<void>;
}

/** Another size of the window. The browser takes it in a moment later, on a busy computer much later, and the card once it has heard of it. */
export async function resize(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.waitForFunction(([width, height]) => innerWidth === width && innerHeight === height, [width, height]);
  await page.evaluate(() => new Promise<void>((done) => {
    const heard = new ResizeObserver(() => { heard.disconnect(); requestAnimationFrame(() => requestAnimationFrame(() => done())); });
    heard.observe(window.testCard().card);
  }));
}

/** Measure CSS pixels directly. Subtracting two rounded screen coordinates in Firefox can turn 44 into 43.999999. */
export function layoutBox(control: Locator) {
  return control.evaluate((el) => {
    const { x, y, width, height, right } = el.getBoundingClientRect();
    return { x, y, width, height, right };
  });
}

/** Firefox can deliver keydown in a background tab without activating the focused native button. */
export async function enterOnButton(button: Locator) {
  await button.page().bringToFront();
  await button.focus();
  await button.press('Enter');
}

/** On a screen of 1280 × 1024 pixels at 400%, none of these words is cut off. */
export const wholeAt400 = (scenario: string, words: string): Behavior => ({
  name: `at 400% zoom every one of ${words} in ${scenario} is whole`, scenario,
  async check(page) {
    await page.setViewportSize({ width: 320, height: 256 });
    await page.waitForFunction((words) => {
      const all = [...window.testCard().root.querySelectorAll<HTMLElement>(words)].filter((el) => el.offsetWidth);
      return all.length && all.every((el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 2);
    }, words);
  },
});

/** Takes the card off the page while the mouse holds `selector`, and puts it back. The mouse is let go `where` it is then. */
export async function leaveHolding(page: Page, selector: string, where: 'there' | 'away') {
  const [from, to] = await page.locator(selector).first().evaluate((el) => [0.5, 0.6].map((part) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    if (!(el instanceof SVGGeometryElement)) return [x + width * part, y + height / 2] as const;
    const { x: left, y: top } = el.getPointAtLength(el.getTotalLength() * part).matrixTransform(el.getScreenCTM()!); // a dial's ring
    return [left, top] as const;
  }));
  await page.mouse.move(...from!);
  await page.mouse.down();
  await page.mouse.move(...to!);
  const held = await page.evaluateHandle((selector) => {
    const { card, root } = window.testCard();
    if (selector === '.hit' && !root.querySelector('.mk[r="10"]')) throw new Error('the dial isn’t held');
    card.remove();
    return card;
  }, selector);
  if (where === 'away') await page.mouse.move(1, 1);
  await held.evaluate((card) => { document.body.append(card); });
  await page.waitForFunction((selector) => window.testCard().root.querySelector(selector), selector);
  await page.mouse.up();
}

export function singleTap(selector: string, label: string, expected: string, scenario: string): Behavior {
  return {
    name: `one tap on ${label} sends exactly one command`,
    scenario,
    async check(page) {
      const button = page.locator(selector);
      assert.equal(await button.count(), 1);
      assert.ok((await button.textContent())?.includes(label));
      await button.click();
      assert.deepEqual(await page.evaluate(() => window.calls), [expected]);
    },
  };
}

/** The wall panel's rule: at its size nothing scrolls or leaves the screen, and all you tap is big enough for a finger. */
export function fitsPanel(scenario: string): Behavior {
  return {
    name: `${scenario} fits the wall panel, with buttons big enough to tap`, scenario,
    async check(page) {
      const problems = await page.evaluate(() => {
        const found: string[] = [];
        const look = (root: ParentNode) => root.querySelectorAll('*').forEach((el) => {
          if (el.shadowRoot && el.localName !== 'ha-icon') look(el.shadowRoot);
          const box = el.getBoundingClientRect();
          const name = `${el.localName}.${el.getAttribute('class')} ${el.textContent?.trim().slice(0, 20)}`;
          if (['auto', 'scroll'].includes(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1) found.push('scrolls: ' + name);
          if (!box.width || !el.matches('button,[data-act],[data-lamp],#lsl,#warm')) return;
          if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) found.push('off screen: ' + name);
          if (el.scrollHeight > el.clientHeight + 1) found.push(`spills over its edge: ${name}`);
          if (Math.min(box.width, box.height) < 43.9) found.push(`small (${Math.round(box.width)} × ${Math.round(box.height)}): ${name}`);
        });
        look(window.testCard().root);
        const words = document.createRange();
        const clock = window.testCard().root.querySelector('.clk');
        if (clock) words.selectNodeContents(clock);
        const chips = Array.from(window.testCard().root.querySelectorAll('.chips > *'), (chip) => chip.getBoundingClientRect().left);
        if (clock && words.getBoundingClientRect().right > Math.min(...chips)) found.push(`the clock runs into the chips: ${clock.textContent}`);
        return found;
      });
      assert.deepEqual(problems, []);
    },
  };
}

/** A phone with a camera in its screen, held upright, and the edges that Home Assistant's app says it has. */
const PHONE = { width: 393, height: 852, top: 59, bottom: 34 };

/**
 * Runs `check` on that phone, with the page as Home Assistant lays it out (hui-root.ts of its frontend): below `bar` pixels of
 * its top bar, 0 in kiosk mode, and with both edges free.
 */
async function onPhone(page: Page, bar: number, check: () => Promise<void>) {
  const { top, bottom, ...size } = PHONE;
  const lay = (root: string, body: string) => page.evaluate(([root, body]) => {
    document.documentElement.style.cssText = root!;
    document.body.style.cssText = body!;
  }, [root, body]);
  const before = page.viewportSize()!;
  await page.setViewportSize(size);
  await lay(`--header-height:56px;--safe-area-inset-top:${top}px;--safe-area-inset-bottom:${bottom}px${bar ? '' : ';--kiosk-header-height:0px'}`,
    `display:flow-root;box-sizing:border-box;min-height:100vh;padding:${bar + top}px 0 ${bottom}px`);
  try {
    await check();
  } finally {
    await lay('', '');
    await page.setViewportSize(before);
  }
}

/** A card that fills the screen ends where the edge begins. Longer, and what is at its bottom can't be seen. */
export function fitsPhone(scenario: string, lowest?: string): Behavior {
  return {
    name: `${scenario} fits a phone with a camera in its screen, below Home Assistant’s top bar and in kiosk mode`, scenario,
    async check(page) {
      for (const bar of [56, 0]) await onPhone(page, bar, async () => {
        const box = await page.evaluate(() => {
          const { top, bottom } = window.testCard().card.getBoundingClientRect();
          return { top, bottom, scrolls: document.documentElement.scrollHeight - innerHeight };
        });
        assert.deepEqual(box, { top: bar + PHONE.top, bottom: PHONE.height - PHONE.bottom, scrolls: 0 });
        if (lowest) await clearOfEdges(page, lowest);
      });
    },
  };
}

/** What lies over the screen leaves a phone's edges free. */
export const overPhone = (page: Page, selector: string) => onPhone(page, 56, () => clearOfEdges(page, selector));

async function clearOfEdges(page: Page, selector: string) {
  const parts = page.locator(selector);
  await parts.first().waitFor();
  for (const part of await parts.all()) {
    const { x, y, width, height } = (await part.boundingBox())!;
    assert.ok(height > 0 && y >= PHONE.top && y + height <= PHONE.height - PHONE.bottom, `${selector} is from ${y} to ${y + height}`);
    assert.ok(x >= 0 && x + width <= PHONE.width, `${selector} is from ${x} to ${x + width} across`);
  }
}

/**
 * Does something while the page's clock stands still. The page may take in a movement long after the press it belongs to, on a busy
 * computer longer than a hold takes, and then a drag would be a hold.
 */
export async function inNoTime(page: Page, act: () => Promise<unknown>) {
  await page.clock.pauseAt(await page.evaluate(() => Date.now()));
  try {
    await act();
  } finally {
    await page.clock.resume();
  }
}

/** A finger goes down on it, rolls so many pixels to the side, and comes up: a tap to whoever does it, and scrolling to a browser. */
export async function rollingTap(page: Page, selector: string, pixels: number) {
  const box = (await page.locator(selector).first().boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height / 2;
  const client = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', by?: number) => client.send('Input.dispatchTouchEvent', {
    type, touchPoints: by === undefined ? [] : [{ x: x + by, y }],
  });
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await touch('touchStart', 0);
  for (const part of [0.25, 0.5, 0.75, 1]) await touch('touchMove', pixels * part);
  await touch('touchEnd');
  await page.waitForTimeout(100); // the browser's own click, if there is one
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await client.detach();
}

type Place = readonly [x: number, y: number];
/**
 * Drags a finger over an element, from one place in it to another (parts of its size). These are the touches of a phone: a mouse,
 * or an event made in the page, doesn't show that a finger belongs to what it touched first. `held` runs before it lets go.
 */
export async function swipe(page: Page, selector: string, from: Place, to: Place, held?: () => Promise<unknown>) {
  const box = (await page.locator(selector).first().boundingBox())!;
  const at = ([x, y]: Place) => ({ x: box.x + box.width * x, y: box.y + box.height * y });
  const [start, end] = [at(from), at(to)];
  const client = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', part?: number) => client.send('Input.dispatchTouchEvent', {
    type, touchPoints: part == null ? [] : [{ x: start.x + (end.x - start.x) * part, y: start.y + (end.y - start.y) * part }],
  });
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  // The page takes the movement in later than it is sent, on a busy computer much later. Or it scrolls, and gets no more of it.
  const arrived = page.evaluate(({ x, y }) => new Promise<void>((done) => {
    const stop = new AbortController();
    const see = (e: PointerEvent) => {
      if (e.type === 'pointermove' && Math.hypot(e.clientX - x, e.clientY - y) > 2) return;
      stop.abort();
      requestAnimationFrame(() => done());
    };
    for (const type of ['pointermove', 'pointercancel'] as const) window.addEventListener(type, see, { capture: true, signal: stop.signal });
  }), end);
  await page.evaluate(() => undefined); // now it listens
  // Sent together: on a busy computer a pause between them would be a hold.
  await Promise.all([touch('touchStart', 0), ...Array.from({ length: 10 }, (_, i) => touch('touchMove', (i + 1) / 10))]);
  await arrived;
  await held?.();
  await page.waitForTimeout(120); // a finger that stops first starts no scrolling on its own
  await touch('touchEnd');
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await client.detach();
}

/**
 * Draws all text of the mounted card larger, as Android does for who asks for larger text: every letter, and no box or icon. A browser
 * on a computer can't do that by itself.
 */
export const largerText = (page: Page, scale: number) => page.evaluate((scale) => {
  const { root } = window.testCard();
  const grow = (rules: CSSRuleList) => {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule) {
        const size = rule.style.fontSize;
        if (size && !/^[\d.]*em$|^[\d.]+%$|inherit/.test(size)) rule.style.setProperty('font-size', `calc((${size})*${scale})`, rule.style.getPropertyPriority('font-size'));
      }
      if ('cssRules' in rule) grow(rule.cssRules as CSSRuleList);
    }
  };
  const sheet = root.querySelector('style')!.sheet!;
  grow(sheet.cssRules);
  sheet.insertRule(`.ruler{font-size:${100 * scale}px!important}`); // what the cards measure it with
  window.testCard().card.style.fontSize = `${16 * scale}px`;
  window.dispatchEvent(new Event('resize'));
}, scale);

export const SMOKE = 'binary_sensor.demo_smoke_detector_smoke';

/** Changes one entity's state. */
/** Home Assistant has newer cards, and settings that only those understand: an open page loads them at once, unless something is unsaved. */
export const offerNewerCards = (page: Page) => page.evaluate(() => {
  sessionStorage.clear();
  const { card } = window.testCard();
  const theirs = { home_cards: { ...(window.settings as object), made_later: true } }; // these cards don't know it
  const file = { change_type: 'updated', item: { url: '/card.js?v=newer', type: 'module' } };
  card.hass = {
    ...card.hass,
    callWS: () => Promise.resolve(theirs),
    connection: { ...card.hass.connection, subscribeMessage: (tell) => { setTimeout(() => tell([file]), 0); return Promise.resolve(() => {}); } },
  };
});

/** Changes some entities at once, for the cards and for who hears of them without one. */
export const setStates = (page: Page, changes: Record<string, { state?: string; attributes?: Record<string, unknown> }>) => page.evaluate((changes) => {
  const { card } = window.testCard(), h = card.hass, states = { ...h.states };
  for (const [id, change] of Object.entries(changes)) states[id] = { state: 'unknown', attributes: {}, ...states[id], ...change };
  card.hass = { ...h, states };
  for (const feed of [...window.feeds]) feed(states as never);
}, changes);
export const setState = (page: Page, id: string, state: string) => setStates(page, { [id]: { state } });

/** Puts a long text in a box at once. `fill` types it, and a browser needs seconds for all the settings of a home. */
export async function putText(box: Locator, text: string) {
  assert.ok(await box.isEditable(), 'nobody could type here');
  await box.focus();
  await box.evaluate((el, text) => {
    (el as HTMLTextAreaElement).value = text;
    el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  }, text);
}
