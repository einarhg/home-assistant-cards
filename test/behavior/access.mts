// What can be seen can be used with a keyboard and a screen reader, and what can't be seen can't.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { enterOnButton, largerText, wholeAt400 } from './common.mts';
import type { Behavior } from './common.mts';

/** Goes through everything that Tab reaches from what has the focus now, one way and then the other. The outermost element in the card's page for each. */
async function tabStops(page: Page, key: 'Tab' | 'Shift+Tab') {
  const stops: { name: string; onPlan: boolean; seen: boolean }[] = [];
  for (let n = 0; n < 90; n++) {
    await page.keyboard.press(key);
    const stop = await page.evaluate(() => {
      const el = window.testCard().root.activeElement as HTMLElement | null;
      if (!el) return null;
      const { width, height } = el.getBoundingClientRect();
      const see = (one: Element | null): boolean => !one || (Number(getComputedStyle(one).opacity) > 0 && getComputedStyle(one).visibility === 'visible' && see(one.parentElement));
      return { name: `${el.localName}#${el.id}.${el.className} ${el.textContent?.trim().slice(0, 20)}`, onPlan: !!el.closest('#plan'), seen: !!width && !!height && see(el) };
    });
    if (!stop) break;
    stops.push(stop);
  }
  return stops;
}

const focused = (page: Page) => page.evaluate(() => {
  const el = window.testCard().root.activeElement;
  return el && (el.id || el.getAttribute('data-overlay') || el.className);
});
const calls = (page: Page) => page.evaluate(() => window.calls.splice(0));

export const accessOnMap: Behavior[] = [
  {
    name: 'a button that asks for a second press waits longer for a key than for a finger', scenario: 'townhouse-energy',
    async check(page) {
      const charger = page.getByRole('switch', { name: /Charging/ }), armed = page.locator('[data-armed]');
      await charger.click();
      await armed.waitFor();
      await armed.waitFor({ state: 'detached', timeout: 5000 });
      await charger.focus();
      await page.keyboard.press('Enter');
      await armed.waitFor();
      await page.waitForTimeout(4000);
      assert.equal(await armed.count(), 1);
      assert.deepEqual(await calls(page), []);
      await page.keyboard.press('Enter');
      assert.equal((await calls(page)).length, 1);
    },
  },
  {
    name: 'a symbol that is dimmed for a film can’t be reached with a key either, and can again after it', scenario: 'movie-night',
    async check(page) {
      const reach = () => page.locator('.over > :is(.bd,.spk)').evaluateAll((all) => all.map((el) => !(el as HTMLElement).inert));
      assert.ok((await reach()).length && !(await reach()).includes(true));
      await page.locator('[data-media=close]').click();
      await page.waitForFunction(() => !window.testCard().root.querySelector('.over > :is(.bd,.spk)[inert]'));
    },
  },
  {
    name: 'the switch for less motion stops what moves by itself on this screen, for everybody, and leaves a room panel alone', scenario: 'phone-heart',
    async check(page) {
      const toggle = page.locator('[data-status=motion]'), kept = () => page.evaluate(() => localStorage.getItem('home-cards-less-motion'));
      await page.evaluate(() => {
        const { card } = window.testCard();
        card.hass = { ...card.hass, user: { id: 'resident', is_admin: false } };
      });
      await page.locator('#alc').click(); // for somebody else it starts over
      assert.ok((await endless(page)).length);
      assert.deepEqual([await toggle.getAttribute('aria-checked'), await kept()], ['false', null]);
      await toggle.click();
      try {
        assert.deepEqual([await toggle.getAttribute('aria-checked'), await kept(), await endless(page)], ['true', 'on', []]);
        await page.locator('[data-status=close]').click();
        await page.locator('.head [data-tab=lights],.low [data-tab=lights]').locator('visible=true').click();
        await page.locator('[data-overlay=lights]').click();
        await page.locator('#overlay.open:not(.moving)').waitFor();
        assert.deepEqual(await endless(page), []);
        const follows = await page.evaluate(() => {
          const { card } = window.testCard();
          return ['room-panel-card', 'fancy-hero-card'].map((tag) => {
            const other = document.createElement(tag) as typeof card;
            other.setConfig({ room: 'living' });
            document.body.append(other);
            other.hass = card.hass;
            const film = other.shadowRoot!.appendChild(document.createElement('movie-night-card')) as typeof card;
            film.setConfig({});
            film.hass = card.hass;
            const follows = [other, film].map((one) => one.hasAttribute('still'));
            other.remove();
            return follows;
          });
        });
        assert.deepEqual(follows, [[false, false], [true, true]]);
      } finally {
        if (await kept()) {
          if (!await toggle.isVisible()) await page.evaluate(() => { window.testCard().root.getElementById('alc')!.click(); });
          await toggle.click();
        }
      }
      assert.equal(await kept(), null);
      assert.ok((await endless(page)).length, 'it moves again');
    },
  },
  {
    name: 'on a device that asks for less motion the switch is on, and says why', scenario: 'phone-heart', still: true,
    async check(page) {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.evaluate(() => { const { card } = window.testCard() as { card: { redraw?(): void } }; card.redraw?.(); });
      const toggle = page.locator('[data-status=motion]');
      assert.deepEqual([await toggle.getAttribute('aria-checked'), await toggle.isDisabled()], ['true', true]);
      assert.equal(await toggle.locator('small').textContent(), 'This device asks for it already');
    },
  },
  {
    name: 'the map says which language it is in', scenario: 'now',
    async check(page) {
      assert.equal(await page.evaluate(() => window.testCard().card.lang), 'en');
      await page.evaluate(() => window.changeHome({ 'home.language': 'is' }));
      await page.waitForFunction(() => window.testCard().card.lang === 'is');
    },
  },
  wholeAt400('lights-rooms', '.tiles .lvb-n'), wholeAt400('climate-rooms', '.tiles .rd-n'), wholeAt400('room-living-cleaning', '#sum1'),
  ...([['lights', '[data-overlay=lights]'], ['climate', '[data-overlay=climate]'], ['home', '#rc-mu [data-pl=lib]']] as const).map(([tab, opener]): Behavior => ({
    name: `no key reaches the plan while something lies over it, and closing goes back to what opened it: ${tab}`, scenario: 'now',
    async check(page) {
      if (tab !== 'home') await page.locator(`.head [data-tab=${tab}]`).click();
      const button = page.locator(opener).first();
      const before = await button.evaluate((el) => el.id || el.getAttribute('data-overlay') || el.className);
      await button.focus();
      await page.keyboard.press('Enter');
      await page.locator('#overlay.open:not(.moving)').waitFor();
      assert.equal(await focused(page), 'overlay');
      assert.ok(await page.locator('#overlay').getAttribute('aria-label'));
      // What comes in beside it is there
      await page.evaluate(() => Promise.all(window.testCard().root.getAnimations()
        .filter((one) => one.effect?.getComputedTiming().iterations !== Infinity).map((one) => one.finished.catch(() => {}))));
      for (const key of ['Tab', 'Shift+Tab'] as const) {
        const stops = await tabStops(page, key);
        assert.ok(stops.length > (key === 'Tab' ? 3 : 0), 'the keyboard got nowhere');
        assert.deepEqual(stops.filter(({ onPlan, seen }) => onPlan || !seen), [], key);
      }
      assert.deepEqual(await calls(page), []);
      await page.locator('#overlay').focus();
      await page.keyboard.press('Escape');
      await page.locator('#overlay.open').waitFor({ state: 'detached' });
      assert.equal(await focused(page), before);
      assert.equal(await page.evaluate(() => window.testCard().root.getElementById('plan')!.inert), false);
    },
  })),
  {
    name: 'closed with a key, a room’s sheet gives the focus back to the room', scenario: 'now',
    async check(page) {
      const room = page.locator('.rchip', { hasText: 'Kitchen' });
      await room.focus();
      await page.keyboard.press('Enter');
      await page.locator('#sheet.open [data-act=close]').focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('#sheet.open').count(), 0);
      assert.equal(await focused(page), await room.getAttribute('id'));
    },
  },
  {
    name: 'behind a popup the page can’t be used', scenario: 'now',
    async check(page) {
      await page.locator('.head [data-tab=chores]').click();
      await enterOnButton(page.locator('[data-cl=settings]')); // a click gives no button the focus in Safari
      assert.equal(await page.evaluate(() => window.testCard().root.getElementById('root')!.inert), true);
      await page.keyboard.press('Escape');
      assert.equal(await page.evaluate(() => window.testCard().root.getElementById('root')!.inert), false);
      assert.equal(await page.evaluate(() => window.testCard().root.activeElement?.getAttribute('data-cl')), 'settings');
    },
  },
  {
    name: 'in the music library, playing something and looking into it are two buttons', scenario: 'library',
    async check(page) {
      const library = page.locator('home-music-library');
      assert.equal(await library.locator('button button, [role=button] button, [role=button] [role=button]').count(), 0);
      const tile = library.locator('.tile', { has: page.locator('.cover') }).first();
      const title = (await tile.locator('.tname').textContent())!.trim();
      assert.match((await tile.locator('.cover').getAttribute('aria-label'))!, /^Play /);
      assert.ok(await tile.locator('.cover .go').isVisible());
      await tile.locator('.tt').focus();
      await page.keyboard.press('Enter');
      assert.equal((await library.locator('.bar .ttl').textContent())!.trim(), title);
      assert.deepEqual(await calls(page), [], 'looking into it plays nothing');
    },
  },
  {
    name: 'the speaker, the robot and the weather say what they are', scenario: 'townhouse-chores',
    async check(page) {
      assert.deepEqual(await page.locator('[data-cl=robot]').evaluateAll((all) => all.map((el) => el.getAttribute('aria-pressed'))), ['true', 'false']);
      await page.locator('.head [data-tab=home]').click();
      await page.locator('.wx-now').focus();
      await page.keyboard.press('Enter');
      assert.match((await page.evaluate(() => window.events)).join(), /more-info weather\./);
    },
  },
  {
    name: 'a warning in the headline has as many lines as it needs, and a tap on it opens all of them', scenario: 'weather-warnings',
    async check(page) {
      const size = page.viewportSize()!;
      await page.setViewportSize({ width: 375, height: 812 });
      const headline = page.locator('#sum1');
      assert.equal(await headline.evaluate((el) => el.localName), 'button');
      await headline.locator('.short').waitFor();
      const { lines, isCut } = await headline.locator('.short').evaluate((el) =>
        ({ lines: Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight)), isCut: el.scrollHeight > el.clientHeight + 1 }));
      assert.ok(lines >= 2 && lines <= 3 && !isCut, `${lines} lines, cut: ${isCut}`);
      assert.equal(await page.locator('#sum2:visible').count(), 0, 'the facts leave it the room');
      await headline.click();
      assert.match(await page.locator('dialog[open]').getAttribute('aria-label') ?? '', /^Warnings · \d+$/);
      await page.keyboard.press('Escape');
      await page.setViewportSize(size);
    },
  },
  {
    name: 'on Home, Back and Escape close what is open, the last first, and the next Back leaves the map', scenario: 'now',
    async check(page) {
      // The page before the map, as another dashboard would be. It is the same document, so its address is another dashboard's.
      const hash = () => page.evaluate(() => location.hash);
      const back = () => page.evaluate(() => history.back());
      const [sheet, over] = [page.locator('#sheet.open'), page.locator('#overlay.open')];
      // How many entries the map adds. The length of the history says nothing: a browser keeps no more than fifty.
      await page.evaluate(() => {
        const add = history.pushState.bind(history);
        window.calls = [];
        history.pushState = (...entry) => { window.events.push('entry'); add(...entry); };
      });
      const added = () => page.evaluate(() => window.events.splice(0).filter((one) => one === 'entry').length);
      try {
        await page.locator('#rc1').click();
        assert.equal(await hash(), '#open');
        await back();
        await sheet.waitFor({ state: 'detached' });
        assert.deepEqual([await hash(), await added()], ['', 1]);
        // Closed by hand it leaves one entry, however often.
        for (const id of ['#rc1', '#rc3']) {
          await page.locator(id).click();
          await page.locator('#sheet [data-act=close]').click();
          await sheet.waitFor({ state: 'detached' });
          assert.equal(await hash(), '#home');
        }
        assert.equal(await added(), 1);
        await page.locator('#rc1').click();
        await page.keyboard.press('Escape');
        await sheet.waitFor({ state: 'detached' });
        // The library lies over the plan, with the player beside it.
        await page.locator('[data-shortcut],#rc-mu [data-pl=lib]').first().waitFor({ state: 'attached' });
        await page.evaluate(() => { window.testCard().card.shadowRoot!.querySelector<HTMLElement>('#rc-mu [data-pl=lib]')!.click(); });
        await over.waitFor();
        assert.equal(await hash(), '#open');
        await back();
        await over.waitFor({ state: 'detached' });
        assert.deepEqual([await hash(), await added()], ['', 0], 'they all used the one that was there');
        // An empty entry is passed over: one Back is enough to leave.
        await page.evaluate(() => {
          history.replaceState(null, '', '#before');
          history.pushState(null, '', location.pathname + location.search);
          window.dispatchEvent(new Event('location-changed'));
        });
        await page.locator('#rc1').click();
        await page.locator('#sheet [data-act=close]').click();
        await back();
        await page.waitForFunction(() => location.hash === '#before');
        assert.deepEqual(await page.evaluate(() => window.calls), []);
      } finally {
        await page.evaluate(() => { delete (history as Partial<History>).pushState; }); // the next check has this page too
      }
    },
  },
  {
    name: 'Back closes the list of all rooms first, and then goes home', scenario: 'now',
    async check(page) {
      const tab = () => page.locator('.head [data-tab][aria-current]').getAttribute('data-tab');
      await page.locator('.head [data-tab=lights]').click();
      await page.locator('[data-overlay=lights]').click();
      await page.locator('#overlay.open:not(.moving)').waitFor();
      await page.evaluate(() => history.back());
      await page.locator('#overlay.open').waitFor({ state: 'detached' });
      assert.equal(await tab(), 'lights');
      assert.equal(await page.evaluate(() => location.hash), '#lights');
      await page.evaluate(() => history.back());
      await page.waitForFunction(() => !location.hash);
      assert.equal(await tab(), 'home');
    },
  },
  {
    name: 'for whoever asks for less motion nothing on the map moves without an end', scenario: 'day-busy', still: true,
    async check(page) {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const tab of ['home', 'lights', 'climate', 'chores']) {
        await page.locator(`.head [data-tab=${tab}]`).click();
        assert.deepEqual(await endless(page), [], tab);
      }
    },
  },
];

/** What moves without an end, in the card and in the cards inside it. */
const endless = (page: Page) => page.evaluate(() => {
  const roots: (Document | ShadowRoot)[] = [];
  const look = (root: ShadowRoot) => {
    roots.push(root);
    root.querySelectorAll('*').forEach((el) => { if (el.shadowRoot) look(el.shadowRoot); });
  };
  look(window.testCard().root);
  // Safari's engine still lists one for a moment whose style has gone.
  const goesOn = ({ effect }: Animation) => effect instanceof KeyframeEffect && effect.getComputedTiming().iterations === Infinity
    && getComputedStyle(effect.target!, effect.pseudoElement).animationName !== 'none';
  return roots.flatMap((root) => root.getAnimations()).filter(goesOn).map((one) => (one instanceof CSSAnimation ? one.animationName : 'one'));
});

const quiet = (scenario: string): Behavior => ({
  name: `for whoever asks for less motion nothing moves without an end: ${scenario}`, scenario, still: true,
  async check(page) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.deepEqual(await endless(page), []);
  },
});

export const accessOnSmallCards: Behavior[] = [
  ...['rooms-now', 'hero-day-rain', 'washer-running', 'vacuum-cleaning', 'music-playing'].map(quiet),
  {
    name: 'a tile says whether its light is on, off or offline, and a tap that can’t do anything says why', scenario: 'rooms-now',
    async check(page) {
      const words = (id: string) => page.locator(`[data-id=${id}] .rm span`).last().innerText();
      await page.evaluate(() => {
        const { card } = window.testCard(), { states } = card.hass;
        const all = (group: string, state: string) =>
          Object.fromEntries((states[group]!.attributes!.entity_id as string[]).map((id) => [id, { state, attributes: {} }]));
        card.hass = { ...card.hass, states: { ...states,
          ...all('light.demo_kitchen', 'on'), ...all('light.demo_office', 'off'), ...all('light.demo_bathroom', 'unavailable') } };
      });
      assert.deepEqual([await words('kitchen'), await words('office'), await words('bathroom')], ['2/2 on', '0/4 on', 'Offline']);
      assert.deepEqual(await page.locator('[data-id=kitchen],[data-id=office]').evaluateAll((all) => all.map((el) => el.getAttribute('aria-pressed'))), ['true', 'false']);
      await page.locator('[data-id=bathroom]').click();
      assert.deepEqual(await calls(page), []);
      assert.equal(await page.locator('.toast.on').textContent(), 'Bathroom lights are offline');
    },
  },
  {
    name: 'what can be tapped on the greeting is a button', scenario: 'hero-day-rain',
    async check(page) {
      assert.ok(await page.locator('.chips button').count());
      assert.equal(await page.locator('.chips div[data-act]').count(), 0);
    },
  },
];

export const accessOnPanel: Behavior[] = [
  ...['home-busy', 'bedroom-busy'].map(quiet),
  {
    name: 'the panel’s alarm opens with a key, and each of its two switches says which days it is for and whether it is on', scenario: 'bedroom',
    async check(page) {
      const chip = page.locator('.chips .btn[data-path=alarm]');
      await chip.focus();
      await page.keyboard.press('Enter');
      const says = await page.locator('.al-on').allInnerTexts();
      assert.match(says[0]!, /^Weekdays\n(?:On|Off)$/);
      assert.match(says[1]!, /^Weekend\n(?:On|Off)$/);
      // Whole, also beside a 12-hour clock
      await page.evaluate(() => window.changeHome({ 'home.clock': '12' }));
      await page.locator('.chips .btn[data-path=alarm]').click();
      const cut = await page.locator('.al-on span').evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent));
      assert.deepEqual(cut, []);
    },
  },
  {
    name: 'a thermostat with three modes has buttons large enough for a finger', scenario: 'home-now',
    async check(page) {
      await page.evaluate(() => {
        const { card } = window.testCard();
        const states = Object.fromEntries(Object.entries(card.hass.states).map(([id, one]) =>
          [id, one && id.startsWith('climate.') ? { ...one, attributes: { ...one.attributes, hvac_modes: ['off', 'heat', 'auto'] } } : one]));
        card.hass = { ...card.hass, states };
      });
      const sizes = await page.locator('.mode').evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().width)));
      assert.equal(sizes.length, 3);
      for (const size of sizes) assert.ok(size >= 44, sizes.join());
      const spill = await page.evaluate(() => [...window.testCard().root.querySelectorAll('.therm,.ctl')].map((el) => el.scrollHeight - el.clientHeight));
      for (const extra of spill) assert.ok(extra <= 1, spill.join());
    },
  },
];

/** Asks again until it is so. */
async function expect(so: () => Promise<boolean>) {
  for (let tries = 0; tries < 50; tries++) {
    if (await so()) return;
    await new Promise((done) => { setTimeout(done, 100); });
  }
  assert.fail('it never came to that');
}

/** On a phone a room that is picked shows with the first thing to set in it, above the tabs, and the way back to the whole plan. */
export const reachOnPhone: Behavior[] = [
  ...([
    ['lights', 'Kitchen', '#lights-room .lvb', '#lights-room .rh b'], ['climate', 'Office', '#climate-room [data-climate=raise]', '#climate-room'],
  ] as const).map(([tab, room, control, name]): Behavior => ({
    name: `a room picked on a phone shows its first control whole, also with larger text: ${tab}`, scenario: 'phone',
    async check(page) {
      const size = page.viewportSize()!;
      const look = async (at: string) => {
        await page.locator(`.low [data-tab=${tab}]`).click();
        assert.equal(await page.evaluate(() => window.testCard().root.getElementById('root')!.scrollTop), 0, 'the plan is whole at first');
        await page.locator('.rchip', { hasText: room }).click();
        // It slides there
        await page.waitForFunction(({ control }) => {
          const { root } = window.testCard();
          const [one, tabs] = [control, '.low'].map((part) => root.querySelector(part)!.getBoundingClientRect());
          return one!.height > 0 && one!.bottom <= tabs!.top;
        }, { control }).catch(async () => assert.fail(`${control} is hidden at ${at}: ${await page.evaluate((control) => {
          const { root } = window.testCard(), box = (part: string) => JSON.stringify(root.querySelector(part)?.getBoundingClientRect());
          const { scrollTop, scrollHeight, clientHeight } = root.getElementById('root')!;
          return [box(control), box('.low'), box('#stage'), box('#rail'), scrollTop, scrollHeight, clientHeight].join(' ');
        }, control)}`));
        assert.match(await page.locator(name).textContent() ?? '', new RegExp(room));
        const grip = page.locator('.grip');
        // It has come to rest, and its edge says so
        let last = -1;
        await expect(async () => {
          const [top, says] = await page.evaluate(() => {
            const { root } = window.testCard();
            return [root.getElementById('root')!.scrollTop, root.querySelector('.grip')!.getAttribute('aria-expanded')] as const;
          });
          const rests = top === last && says === String(top > 20);
          last = top;
          return rests;
        });
        if (last > 20) {
          assert.equal(await grip.getAttribute('aria-label'), 'Back to the map');
          await grip.click();
        } else await page.evaluate(() => window.testCard().root.getElementById('root')!.scrollTo({ top: 0 }));
        await page.waitForFunction(() => !window.testCard().root.getElementById('root')!.scrollTop);
        await page.locator('.grip[aria-label="More below the map"][aria-expanded=false]').waitFor();
        await page.locator('.low [data-tab=home]').click();
      };
      for (const width of [320, 375, 390]) {
        await page.setViewportSize({ width, height: 812 });
        await look(`${width}`);
      }
      await largerText(page, 1.3);
      await look('390 with larger text');
      await page.setViewportSize(size);
    },
  })),
  {
    name: 'in a room’s sheet on a phone the light and its scenes come first, and show without scrolling', scenario: 'phone',
    async check(page) {
      await page.locator('.rchip', { hasText: 'Living room' }).first().click();
      const first = page.locator('#sh-body > *').first();
      await page.waitForFunction(() => !window.testCard().root.getElementById('sheet')!.getAnimations().length);
      assert.match(await first.locator('.lamps > .lvb').getAttribute('class') ?? '', /all/);
      const [bar, tabs] = [(await first.locator('.scn > .btn').first().boundingBox())!, (await page.locator('.low').boundingBox())!];
      assert.ok(bar.y + bar.height <= tabs.y);
      assert.equal(await page.locator('#sheet .lvb.all').count(), 1);
    },
  },
];
