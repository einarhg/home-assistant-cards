// The menu for films, on its own and on the map.
import assert from 'node:assert/strict';
import { CAST, LEVELS, PLEX, SCAN, START_LIGHTS, START_SCRIPT, TV, tvApp } from '../states.mts';
import { offerNewerCards, setState } from './common.mts';
import type { Behavior } from './common.mts';

const script = (preset: string) => `script.demo_movie {"preset":"${preset}"}`;

export const films: Behavior[] = [
  {
    name: 'a room rename keeps the draft and a helper change prevents writing to the new helper', scenario: 'films-off',
    async check(page) {
      await page.locator('[data-a=edit]').click();
      const slider = page.getByRole('slider', { name: 'Hallway' });
      await slider.press('End');
      await page.evaluate(() => window.changeHome({ 'rooms.kitchen.name': 'Galley' }));
      assert.equal(await slider.getAttribute('aria-valuenow'), '100');
      await page.evaluate(() => window.changeHome({ 'films.levels': 'input_text.other' }));
      await page.getByText('Settings changed elsewhere. Cancel and reopen to load them.').waitFor();
      assert.ok(await page.locator('[data-a=save]').isDisabled());
      assert.deepEqual(await page.evaluate(() => window.calls), []);
      await page.locator('[data-a=cancel]').click();
    },
  },
  {
    name: 'a helper too short for both presets leaves the draft on screen', scenario: 'films-off',
    async check(page) {
      await page.evaluate(() => {
        const { card } = window.testCard(), h = card.hass, id = 'input_text.demo_movie_levels';
        card.hass = { ...h, states: { ...h.states, [id]: { ...h.states[id]!, attributes: { max: 25 } } } };
      });
      await page.locator('[data-a=edit]').click();
      await page.locator('[data-a=save]').click();
      assert.match(await page.locator('footer').innerText(), /helper holds 25/);
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  {
    name: 'the menu starts a film, and restores the lights only when there is something saved', scenario: 'films-off',
    async check(page) {
      const on = () => page.locator('nav [aria-pressed=true]').allTextContents();
      assert.ok(await page.locator('[data-a=restore]').isDisabled());
      assert.deepEqual([await on(), await page.locator('.follow').count()], [[], 0], 'nothing is on, so nothing follows');
      await page.locator('[data-a=film]').click();
      await page.evaluate(() => {
        const { card } = window.testCard();
        card.hass = window.makeHass({ ...card.hass.states, 'scene.demo_movie_before': { state: 'unknown' }, 'input_select.demo_movie_mode': { state: 'Film' } });
      });
      assert.deepEqual([await on(), await page.locator('.follow').count()], [['Film lights'], 1]);
      await page.locator('[data-a=intermission]').click();
      await page.locator('[data-a=restore]').click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['film', 'intermission', 'restore'].map(script));
    },
  },
  {
    name: 'the player’s buttons work on the film, and following it is switched in the script', scenario: 'films-break',
    async check(page) {
      assert.equal(await page.locator('.follow').getAttribute('aria-checked'), 'true');
      assert.equal(await page.locator('nav [aria-pressed=true]').textContent(), 'Break lights');
      assert.equal(await page.locator('.times').textContent(), '0:05  /  −1:55');
      for (const action of ['playback', 'back', 'ahead', 'toggle']) await page.locator(`[data-a=${action}]`).click();
      assert.deepEqual(await page.evaluate(() => window.calls), [
        `media_player.media_play {"entity_id":"${PLEX}"}`,
        `media_player.media_seek {"entity_id":"${PLEX}","seek_position":0}`,
        `media_player.media_seek {"entity_id":"${PLEX}","seek_position":30}`,
        script('manual'),
      ]);
    },
  },
  {
    name: 'the player shows only while the TV shows it, even if it says that it plays', scenario: 'films-break',
    async check(page) {
      for (const [state, source, visible] of [['playing', 'Plex', true], ['off', 'Plex', false], ['on', 'HDMI 4', false], ['playing', 'HDMI 4', false], ['playing', 'Plex', true]] as const) {
        await page.evaluate(({ state, source, TV, PLEX }) => {
          const { card } = window.testCard();
          const { states } = card.hass;
          card.hass = window.makeHass({ ...states, [PLEX]: { ...states[PLEX]!, state: 'playing' }, [TV]: { state, attributes: { source } } });
        }, { state, source, TV, PLEX });
        assert.equal(await page.locator('progress').isVisible(), visible, `${state} ${source}`);
        assert.equal(await page.locator('.transport').isVisible(), visible);
      }
    },
  },
  {
    name: 'a home without lights for films has a menu that only watches, and it says why nothing shows', scenario: 'films-only',
    async check(page) {
      const button = (name: string) => page.locator(`.transport [data-a=${name}]`);
      assert.deepEqual([await button('playback').count(), await button('stop').count(), await button('back').count()], [1, 0, 0], 'only what this player can do');
      await button('playback').click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['media_player.media_pause {"entity_id":"media_player.demo_plex"}']);
      assert.equal(await page.locator('[data-a=film],[data-a=edit],.bars,[data-a=toggle]').count(), 0, 'nothing about lights');
      await setState(page, TV, 'off');
      assert.match(await page.locator('.none').innerText(), /plays something, and the TV is off/);
      assert.equal(await page.locator('.film').count(), 0);
      await setState(page, PLEX, 'idle');
      assert.match(await page.locator('.none').innerText(), /^Nothing is on: /);
    },
  },
  {
    name: 'levels are edited in a draft and saved together', scenario: 'films-off',
    async check(page) {
      const tap = (action: string) => page.locator(`[data-a=${action}]`).click();
      const calls = () => page.evaluate(() => window.calls);
      await tap('edit');
      const slider = page.getByRole('slider', { name: 'Hallway' });
      const bounds = (await slider.boundingBox())!;
      await page.mouse.move(bounds.x + 10, bounds.y + 20);
      await page.mouse.down();
      await page.mouse.move(bounds.x + bounds.width * 0.75, bounds.y + 20, { steps: 5 });
      await page.mouse.up();
      assert.equal(await slider.locator('.lvb-v').textContent(), '75%');
      assert.deepEqual(await calls(), []);
      await tap('cancel');
      await tap('edit');
      assert.equal(await slider.getAttribute('aria-valuenow'), '5');
      await slider.press('Home');
      await tap('intermission');
      await slider.press('End');
      await tap('film');
      assert.equal(await slider.locator('.lvb-v').textContent(), 'Off');
      assert.deepEqual(await calls(), []);
      await tap('save');
      const value = JSON.stringify({ film: { ...LEVELS.film, hallway: 0 }, intermission: { ...LEVELS.intermission, hallway: 100 } });
      assert.deepEqual(await calls(), ['input_text.set_value ' + JSON.stringify({ entity_id: 'input_text.demo_movie_levels', value })]);
    },
  },
  {
    name: 'an open page waits with newer cards while levels are edited', scenario: 'films-off',
    async check(page) {
      let loaded = 0;
      page.on('load', () => { loaded++; });
      await page.locator('[data-a=edit]').click();
      await offerNewerCards(page);
      await page.waitForTimeout(300);
      assert.equal(loaded, 0);
      const again = page.waitForEvent('load');
      await page.locator('[data-a=cancel]').click();
      await again;
      await page.evaluate(() => sessionStorage.clear());
    },
  },
];

/** The names on the posters, in their order. */
const posters = '.poster .name';
export const filmShelf: Behavior[] = [
  {
    name: 'a tap on a poster starts it on the TV, and another one on it does nothing until it is there', scenario: 'films-shelf',
    async check(page) {
      const poster = (n: number) => page.locator('button.poster').nth(n), sent = () => page.evaluate(() => window.calls);
      const starts = () => page.locator('.poster[aria-busy=true]').evaluateAll((all) => all.map((el) => el.getAttribute('data-i')));
      const play = (id: string, type: string) => `media_player.play_media {"entity_id":"${CAST}","media_content_id":"plex://demo/${id}","media_content_type":"${type}"}`;
      assert.deepEqual(await page.locator(posters).allTextContents(), ['Salt (2024)', 'Harbour Lights', 'The Lantern Maker (2026)', 'Understudies - Season 2',
        'Nine Quiet Miles (2025)', 'The Allotment (2026)', 'Paper Orchard (2026)', 'Twelve Ferries (2023)']);
      assert.deepEqual([await poster(1).getAttribute('aria-label'), await poster(2).getAttribute('aria-label')],
        ['Go on with Harbour Lights - S01E03 - Low water', 'Play The Lantern Maker (2026)']);
      await poster(2).click();
      await page.getByText('The Lantern Maker (2026) starts on TV').waitFor();
      assert.deepEqual([await starts(), await poster(2).locator('b').textContent()], [['2'], 'Starting…']);
      await poster(2).click();
      assert.deepEqual(await sent(), [play('21', 'movie')], 'an impatient tap starts nothing twice');
      await poster(1).click();
      assert.deepEqual([await starts(), await sent()], [['1'], [play('21', 'movie'), play('11?resume=1', 'episode')]], 'whoever tapped the wrong one can tap the right one');
    },
  },
  {
    name: 'a poster that Home Assistant refuses to start can be tapped again', scenario: 'films-shelf',
    async check(page) {
      await page.evaluate(() => {
        const { card } = window.testCard();
        card.hass = { ...card.hass, callService: (domain: string) => { window.calls.push(domain); return Promise.reject({ code: 'service_validation_error', message: 'No' }); } } as never;
      });
      await page.locator('button.poster').nth(2).click();
      await page.waitForFunction(() => window.calls.length && !window.testCard().root.querySelector('[aria-busy=true]'));
      await page.locator('button.poster').nth(2).click();
      await page.waitForFunction(() => window.calls.length === 2);
    },
  },
  {
    name: 'with automatic film lights a poster sets them once the TV has the film, and never twice', scenario: 'films-shelf-lights',
    async check(page) {
      const poster = (n: number) => page.locator('button.poster').nth(n), sent = () => page.evaluate(() => window.calls.map((call) => call.replace(/ .*"preset":"(\w+)".*/, ' $1').replace(/ \{"entity_id".*/, '')));
      const toggle = page.locator('[data-a=start-lights]');
      assert.deepEqual([await toggle.getAttribute('aria-checked'), await toggle.innerText()], ['true', 'Automatic film lights']);
      await poster(2).click();
      await page.waitForFunction(() => window.calls.length === 2);
      assert.deepEqual(await sent(), ['media_player.play_media', 'script.demo_movie film']);
      await page.evaluate((mode) => { const { card } = window.testCard(); card.hass = { ...card.hass, states: { ...card.hass.states, 'scene.demo_movie_before': { state: 'unknown' }, 'input_select.demo_movie_mode': { state: mode } } } as never; }, 'Film · Plex');
      await poster(1).click();
      await page.waitForFunction(() => window.calls.length === 3);
      await page.waitForTimeout(100);
      assert.deepEqual((await sent()).slice(2), ['media_player.play_media'], 'the lights are set already');
    },
  },
  {
    name: 'without automatic film lights, with a lamp that is offline or a film that is refused, no lights change', scenario: 'films-shelf-lights',
    async check(page) {
      const sent = () => page.evaluate(() => window.calls.splice(0).map((call) => call.split(' ')[0])), toggle = page.locator('[data-a=start-lights]');
      const start = async (n: number) => {
        await page.locator('button.poster').nth(n).click();
        await page.waitForFunction(() => window.calls.length);
        await page.waitForTimeout(100);
        return sent();
      };
      await toggle.click();
      assert.deepEqual(await page.evaluate(() => window.calls.splice(0)), [`input_boolean.turn_off {"entity_id":"${START_LIGHTS}"}`]);
      await setState(page, START_LIGHTS, 'off');
      assert.equal(await toggle.getAttribute('aria-checked'), 'false');
      assert.deepEqual(await start(2), ['media_player.play_media']);
      await setState(page, START_LIGHTS, 'on');
      await setState(page, 'light.demo_lava_lamp', 'unavailable');
      assert.deepEqual(await start(3), ['media_player.play_media'], 'the film starts all the same');
      await setState(page, 'light.demo_lava_lamp', 'on');
      await setState(page, START_LIGHTS, 'unavailable');
      assert.equal(await toggle.count(), 0);
      assert.deepEqual(await start(4), ['media_player.play_media']);
      await setState(page, START_LIGHTS, 'on');
      await page.evaluate(() => {
        const { card } = window.testCard();
        card.hass = { ...card.hass, callService: (domain: string) => { window.calls.push(domain); return Promise.reject({ code: 'service_validation_error', message: 'No' }); } } as never;
      });
      assert.deepEqual(await start(5), ['media_player']);
    },
  },
  {
    name: 'what was begun is above what is new, and is one line of tiles as wide as each other', scenario: 'films-shelf',
    async check(page) {
      assert.deepEqual(await page.locator('.shelf h3').allTextContents(), ['Continue watching', 'New to watch']);
      const boxes = await page.locator('.pic').evaluateAll((all) => all.map((el) => { const { top, bottom, width } = el.getBoundingClientRect(); return { top, bottom, width }; }));
      const [one, two, fresh] = boxes;
      assert.ok(one!.top === two!.top && one!.bottom === two!.bottom && fresh!.top > two!.bottom && Math.abs(one!.width - fresh!.width) < 1, JSON.stringify(boxes));
    },
  },
  {
    name: 'a poster turns the TV on, opens its Plex app, waits for it and starts there, also once the menu is gone', scenario: 'films-shelf-app',
    async check(page) {
      const sent = (n: number) => page.waitForFunction((n) => window.calls[n - 1], n).then((call) => call.jsonValue());
      await page.locator('button.poster').nth(2).click();
      assert.equal(await sent(1), `media_player.turn_on {"entity_id":"${TV}"}`);
      assert.equal(await page.locator('.poster[aria-busy=true] b').textContent(), 'Starting…');
      await page.evaluate(() => window.testCard().card.remove());
      const now = (states: object) => page.evaluate((states) => { for (const feed of [...window.feeds]) feed(states as never); }, states);
      await now(tvApp('HDMI 1'));
      assert.equal(await sent(2), `media_player.select_source {"entity_id":"${TV}","source":"Plex"}`);
      await now(tvApp('Plex'));
      assert.equal(await sent(3), `button.press {"entity_id":"${SCAN}"}`);
      await now(tvApp('Plex', 'idle'));
      assert.equal(await sent(4), `media_player.play_media {"entity_id":"${PLEX}","media_content_id":"plex://demo/21","media_content_type":"movie"}`);
      assert.match(String(await sent(5)), /^script\.demo_movie .*"film"/);
    },
  },
  {
    name: 'with a script of the home for it one tap is all: it gets the film, the TV, its app and the lights', scenario: 'films-shelf-script',
    async check(page) {
      const says = (state: string) => page.evaluate(([id, state]) => { for (const feed of [...window.feeds]) feed({ [id!]: { state: state! } } as never); }, [START_SCRIPT, state]);
      // Home Assistant says that a script runs before it answers whoever started it.
      await page.evaluate((id) => {
        const { card } = window.testCard(), { callService } = card.hass as never as { callService: (...call: unknown[]) => Promise<unknown> };
        card.hass = { ...card.hass, callService: (...call: unknown[]) => {
          if (call[1] === 'turn_on') for (const feed of [...window.feeds]) feed({ [id]: { state: 'on' } } as never);
          return callService(...call);
        } } as never;
      }, START_SCRIPT);
      await page.locator('button.poster').nth(2).click();
      await page.waitForFunction(() => window.calls.length === 2);
      const [off, on] = await page.evaluate(() => window.calls);
      assert.equal(off, `script.turn_off {"entity_id":"${START_SCRIPT}"}`);
      assert.deepEqual(JSON.parse(on!.replace('script.turn_on ', '')), { entity_id: START_SCRIPT, variables: { tv: TV, player: PLEX, source: 'Plex',
        media_content_id: 'plex://demo/21', media_content_type: 'movie', search: SCAN, lights: 'script.demo_movie' } });
      await page.waitForTimeout(1300); // the page itself asks for nothing more
      assert.equal(await page.locator('.poster[aria-busy=true] b').textContent(), 'Starting…');
      await says('off'); // it gave up, and no film is on
      await page.locator('.toast.on', { hasText: 'Could not start' }).waitFor();
      assert.equal(await page.evaluate(() => window.calls.length), 2);
    },
  },
  {
    name: 'a film from before that Home Assistant still calls playing doesn’t end the start of the next one', scenario: 'films-shelf-app',
    async check(page) {
      const [{ [TV]: on }, { [TV]: off }] = [tvApp('Plex'), tvApp()];
      /** The TV says this now. Its player says what it said before the TV was turned off, or something `fresh`. */
      const now = (tv: object, fresh = false) => page.evaluate(([TV, PLEX, tv, fresh]) => {
        const { card } = window.testCard(), hass = card.hass as { states: Record<string, unknown> };
        const old = hass.states[PLEX] as { state: string };
        const playing = { state: 'playing', attributes: { supported_features: 152127, media_title: 'Paper Orchard', media_duration: 5400, media_position: 0 } };
        const states = { ...hass.states, [TV]: tv, [PLEX]: old.state === 'playing' && !fresh ? old : playing };
        card.hass = { ...hass, states } as never;
        for (const feed of [...window.feeds]) feed(states as never);
      }, [TV, PLEX, tv, fresh] as const);
      const tries = (n: number) => page.waitForFunction((n) => window.calls.filter((call) => call.includes('play_media')).length === n, n);
      await now(off);
      // The app refuses while it signs in.
      await page.evaluate(() => {
        const { card } = window.testCard(), { callService } = card.hass as never as { callService: (...call: unknown[]) => Promise<unknown> };
        let refuses = 2;
        card.hass = { ...card.hass, callService: (...call: unknown[]) => {
          const sent = callService(...call);
          return call[1] === 'play_media' && refuses-- > 0 ? Promise.reject({ code: 'unknown_error', message: '(401) unauthorized' }) : sent;
        } } as never;
      });
      await page.locator('button.poster').nth(2).click();
      await now(on);
      await tries(1);
      await now({ ...on, state: 'playing' });
      const waits = page.locator('.poster[aria-busy=true]');
      assert.ok(await waits.isVisible());
      await tries(3);
      await now({ ...on, state: 'playing' }, true);
      await waits.waitFor({ state: 'detached' });
      assert.ok(await page.getByText('Paper Orchard').first().isVisible());
    },
  },
  {
    name: 'the menu has the posters of last time at once, small and without any address, and a page loaded anew too', scenario: 'films-shelf',
    async check(page) {
      const kept = await page.evaluate(() => localStorage.getItem('home-cards-shelf')!);
      assert.doesNotMatch(kept, /https?:|Token|authSig/);
      // Capture the initial set immediately. A data URL can still be decoding when the menu opens.
      const sizes = await page.locator('.poster img').evaluateAll(all => Promise.all(all.map(async img => {
        if (!(img instanceof HTMLImageElement)) throw new Error('Expected a poster image');
        const format = img.getAttribute('src')?.slice(0, 15);
        await img.decode();
        return [img.naturalWidth, format];
      })));
      assert.deepEqual(sizes, Array.from({ length: 7 }, () => [240, 'data:image/jpeg']));
      const again = await page.evaluate(async () => {
        const { card } = window.testCard(), other = document.createElement(card.localName) as typeof card;
        other.setConfig({});
        const { hass } = card;
        card.remove();
        document.body.append(other);
        other.hass = hass;
        return other.shadowRoot!.querySelectorAll('.poster img').length;
      });
      assert.equal(again, 7);
      await page.evaluate(() => {
        const { card } = window.testCard();
        card.hass = window.makeHass(card.hass.states, { user: { id: 'second' } });
      });
      await page.locator('article').waitFor();
      assert.equal(await page.locator('.poster').count(), 0, 'the next viewer has no shelf');
    },
  },
  {
    name: 'while the TV can’t be asked nothing can be started, and the menu says what to do', scenario: 'films-shelf-away',
    async check(page) {
      assert.deepEqual([await page.locator('div.poster').count(), await page.locator('button.poster').count()], [8, 0]);
      assert.equal(await page.locator('.shelf p').textContent(), 'Turn the TV on to start one from here');
      await page.locator('.poster').first().click();
      assert.deepEqual(await page.evaluate(() => window.calls), [], 'and never on another player');
      await setState(page, CAST, 'off');
      assert.deepEqual([await page.locator('button.poster').count(), await page.locator('.shelf p').count()], [8, 0]);
    },
  },
  {
    name: 'a film that the TV’s Cast player has takes the place of the posters, and Stop closes its app', scenario: 'films-cast',
    async check(page) {
      assert.deepEqual([await page.locator('.film strong').textContent(), await page.locator('.shelf').count()], ['Paper Orchard', 0]);
      await page.locator('.transport [data-a=stop]').click();
      assert.deepEqual(await page.evaluate(() => window.calls), [`media_player.turn_off {"entity_id":"${CAST}"}`]);
      await setState(page, CAST, 'off');
      await page.locator('button.poster').first().waitFor();
    },
  },
];

export const filmsOnMap: Behavior[] = [
  {
    name: 'editing preset levels on the map survives a room rename', scenario: 'movie-night',
    async check(page) {
      const menu = page.locator('#media-film movie-night-card');
      await menu.locator('[data-a=edit]').click();
      await menu.locator('[data-group=floor]').press('End');
      await page.evaluate(() => window.changeHome({ 'rooms.kitchen.name': 'Galley' }));
      assert.equal(await menu.locator('[data-group=floor] .lvb-v').textContent(), '100%');
      await menu.locator('[data-a=cancel]').click();
    },
  },
  {
    name: 'Movie night is still open when the map comes back, whatever was pressed on another page', scenario: 'films',
    async check(page) {
      const menu = page.locator('#media-film movie-night-card');
      await page.locator('.cinema').click();
      const map = await page.evaluateHandle(() => {
        const { card } = window.testCard();
        card.remove();
        return card;
      });
      await page.keyboard.press('Escape');
      await map.evaluate((card) => document.body.prepend(card));
      assert.equal(await menu.count(), 1);
      await page.keyboard.press('Escape');
      assert.equal(await menu.count(), 0);
    },
  },
  {
    name: 'the TV on the plan opens Movie night in the side panel on every screen, and Escape, ✕ or another tab closes it', scenario: 'films',
    async check(page) {
      const menu = page.locator('#media-film movie-night-card');
      for (const [width, height] of [[1200, 800], [320, 740]] as const) {
        await page.setViewportSize({ width, height });
        await page.waitForFunction((narrow) => window.testCard().card.classList.contains('narrow') === narrow, width < 600);
        for (const leave of [() => page.keyboard.press('Escape'), () => page.locator('#media-film .x').click(), () => page.locator('[data-tab=climate]:visible').click()]) {
          await page.locator('[data-tab=home]:visible').click();
          await page.locator('.cinema').click();
          assert.ok(await menu.locator('[data-a=film]').isEnabled());
          assert.equal(await page.locator('#rc-mu:visible,#rc-wx:visible').count(), 0);
          assert.equal(await page.locator('#rc-act:visible').count(), 1, 'Goodnight stays');
          // Beside the plan, or slid up over it from below.
          await page.waitForFunction(() => {
            const [film, plan] = ['media-film', 'plan'].map((id) => window.testCard().root.getElementById(id)!.getBoundingClientRect());
            return innerWidth > 600 ? film!.left >= plan!.right - 1 : film!.top < plan!.bottom;
          });
          await leave();
          assert.equal(await menu.count(), 0);
        }
      }
      await page.setViewportSize({ width: 1200, height: 800 });
      await page.locator('.head [data-tab=home]').click();
      await page.locator('#rc1').click(); // the films room's name opens the room, like any other
      assert.equal(await menu.count(), 0);
      await page.locator('#sheet [data-media=film]').click();
      assert.ok(await menu.isVisible());
      assert.equal(await page.locator('#sheet.open').count(), 0);
      await page.locator('#rc1').click();
      await page.locator('.clim .big').click();
      assert.equal(await page.locator('#climate-room .cr-name').textContent(), 'Living room');
      assert.deepEqual(await page.evaluate(() => [window.events, window.calls]), [[], []]);
    },
  },
  ...(['films', 'movie-night-shelf'] as const).map((scenario): Behavior => ({
    name: `Movie night slides the panel up where it is below the plan, as far as the menu needs or the top bar, and back when it closes: ${scenario}`,
    scenario,
    async check(page) {
      const close = page.locator('#media-film .x');
      if (await close.count()) await close.click();
      const top = () => page.evaluate(() => window.testCard().root.getElementById('root')!.scrollTop);
      const back = () => page.waitForFunction(() => !window.testCard().root.getElementById('root')!.scrollTop);
      for (const [width, height] of [[390, 844], [320, 740], [844, 390], [690, 830]] as const) {
        await page.setViewportSize({ width, height });
        await page.waitForFunction((width) => window.testCard().card.clientWidth === width, width);
        // From the card on Home, right where it shows and with the panel slid up past it, and from the TV on the plan.
        for (const [from, slid] of [['#rc-mu [data-media=film]', 0], ['#rc-mu [data-media=film]', 1e4], ['.cinema', 0]] as const) {
          const at = `${from} at ${width} × ${height}, slid ${slid}`;
          await page.locator('#root').evaluate((el, slid) => { el.scrollTop = slid; }, slid);
          await page.locator(from).click();
          await page.waitForFunction(() => {
            const { root } = window.testCard();
            const [film, head, page] = ['#media-film', '.head', '#root'].map((part) => root.querySelector(part)!.getBoundingClientRect());
            // Its title and ✕ are below the top bar, and it shows whole, or fills all there is below that.
            return film!.top >= head!.bottom - 1 && (film!.bottom <= page!.bottom + 1 || film!.top <= head!.bottom + 40);
          }).catch(() => assert.fail(`the menu is out of sight: ${at}`));
          assert.ok(await top() > 20, at);
          await close.click();
          await back();
        }
      }
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  })),
  {
    name: 'Movie night keeps the side panel to itself when another floor shows', scenario: 'townhouse',
    async check(page) {
      const cards = () => page.locator('#rail>:visible').evaluateAll((all) => all.map(({ id }) => id));
      await page.evaluate(() => window.changeHome({ films: {
        room: 'living', script: 'script.films', saved: 'scene.films', mode: 'input_select.films',
        lamps: [{ id: 'sofa', name: 'Sofa', lights: ['light.sofa'], film: 10, intermission: 40 }],
      } }));
      await page.locator('#rc2').click();
      await page.locator('#sheet [data-media=film]').click();
      const open = await cards();
      assert.ok(open.includes('media-film') && !open.includes('rc-wx'), open.join());
      await page.locator('[data-floor=upper]').click();
      assert.equal(await page.locator('.floors [aria-pressed=true]').getAttribute('title'), 'Upstairs');
      assert.deepEqual(await cards(), open);
      await page.locator('#media-film .x').click();
      assert.ok((await cards()).includes('rc-wx'));
    },
  },
  {
    name: 'each TV on the plan shines on its own, and only the one with the film shows that it plays or waits', scenario: 'two-tvs',
    async check(page) {
      const BED = 'media_player.demo_bed_tv';
      const lit = () => page.locator('.tv.on,.tvl.on').evaluateAll((all) => all.map(({ id }) => id).sort());
      const colours = () => page.locator('.tv').evaluateAll((all) => (all as SVGElement[]).map(({ style }) => !!style.stroke));
      const set = (states: Record<string, string>) => page.evaluate((states) => {
        const { card } = window.testCard();
        const changed = Object.entries(states).map(([id, state]) => [id, { ...card.hass.states[id]!, state }]);
        card.hass = window.makeHass({ ...card.hass.states, ...Object.fromEntries(changed) });
      }, states);
      assert.deepEqual([await lit(), await colours()], [['tv-tv', 'tvl-tv'], [true, false]]);
      await set({ [BED]: 'on' });
      assert.deepEqual([await lit(), await colours()], [['tv-bed-tv', 'tv-tv', 'tvl-bed-tv', 'tvl-tv'], [true, false]]);
      await set({ [TV]: 'off' });
      assert.deepEqual([await lit(), await colours()], [['tv-bed-tv', 'tvl-bed-tv'], [false, false]]);
      await set({ [BED]: 'unavailable' });
      assert.deepEqual(await lit(), []);
    },
  },
  {
    name: 'the room shows through a seat, a grill and a TV that is off on every tab, and in Climate also through one with a film', scenario: 'two-tvs',
    async check(page) {
      const drawing = ['solid', 'seat', 'bbq'].map((look) => `<rect class="f ${look}" width="9" height="9"/>`).join('');
      await page.evaluate((artwork) => window.changeHome({ 'plan.floors.0.artwork': artwork }), `<g data-layer="furniture">${drawing}</g>`);
      for (const tab of ['lights', 'climate', 'chores', 'home']) {
        await page.locator(`.head [data-tab=${tab}]`).click();
        // Once the colours have faded: which of the seat, the grill, the TV with the film and the other one look like see-through furniture.
        await page.waitForFunction((film) => {
          const { root } = window.testCard();
          const look = (what: string) => Array.from(root.querySelectorAll(what), (el) => getComputedStyle(el));
          const [solid] = look('.f.solid');
          const through = [
            ...look('.f:is(.seat,.bbq)').map(({ fill }) => fill === solid!.fill),
            ...look('#tv-tv,#tv-bed-tv').map(({ stroke, filter }) => stroke === solid!.stroke && filter === 'none'),
          ];
          return through.join() === [true, true, film, true].join();
        }, tab === 'climate');
      }
    },
  },
  {
    name: 'a TV in the home’s own drawing shines while any TV without a direction is on', scenario: 'films',
    async check(page) {
      const lit = () => page.locator('.tv.on,.tvl.on').count();
      const set = (state: string) => page.evaluate(({ state, TV }) => {
        const { card } = window.testCard();
        card.hass = window.makeHass({ ...card.hass.states, [TV]: { state, attributes: {} } });
      }, { state, TV });
      const drawing = '<g data-layer="tv"><path class="tv" d="M0 0V9"/><g id="tvl" class="tvl"></g></g>';
      await page.evaluate((drawing) => window.changeHome({ 'plan.floors.0.artwork': drawing }), drawing);
      await set('on');
      assert.equal(await lit(), 2);
      await set('off');
      assert.equal(await lit(), 0);
    },
  },
  {
    name: 'a home without a music player has the way to its films on Home all the same', scenario: 'films',
    async check(page) {
      await page.evaluate(() => window.changeHome({ devices: [{ id: 'tv', kind: 'tv', entity: 'media_player.demo_main_tv' }], 'films.lamps': null, 'films.script': null, 'films.saved': null }));
      const way = page.locator('#rc-mu [data-media=film]');
      await way.waitFor();
      await way.click();
      await page.locator('movie-night-card').waitFor();
      assert.equal(await page.locator('movie-night-card .bars, movie-night-card [data-a=film]').count(), 0);
    },
  },
  {
    name: 'a film takes the place of the music only while the TV shows it, with its lights below', scenario: 'films',
    async check(page) {
      const media = page.locator('#rc-mu');
      for (const [tv, source, state, active] of [
        ['playing', 'Plex', 'playing', true], ['paused', 'Plex', 'paused', true],
        ['playing', 'Plex', 'idle', false], ['off', 'Plex', 'playing', false], ['playing', 'HDMI', 'playing', false],
      ] as const) {
        await page.evaluate(({ tv, source, state, TV, PLEX }) => {
          const { card } = window.testCard();
          card.hass = window.makeHass({ ...card.hass.states, [TV]: { state: tv, attributes: { source } },
            [PLEX]: { state, attributes: { media_title: 'Example', media_duration: 120, media_position: 45, supported_features: 152127 } } });
        }, { tv, source, state, TV, PLEX });
        await media.locator(active ? '.transport' : '[data-pl=pp]').waitFor({ state: 'attached' });
        assert.equal(await media.locator('.transport,.film-lights').count(), active ? 2 : 0);
        if (!active) continue;
        for (const [button, call] of [['stop', 'media_stop'], ['playback', state === 'playing' ? 'media_pause' : 'media_play']] as const) {
          await media.locator(`[data-film=${button}]`).click();
          assert.equal(await page.evaluate(() => window.calls.pop()), `media_player.${call} {"entity_id":"${PLEX}"}`);
        }
        assert.ok(await media.locator('[data-preset=restore]').isDisabled(), 'nothing to go back to');
        await media.locator('[data-preset=intermission]').click();
        assert.equal(await page.evaluate(() => window.calls.pop()), script('intermission'));
      }
    },
  },
];
