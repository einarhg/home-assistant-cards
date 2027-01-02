// What comes late, twice or from somewhere else: states that only a part of a card looks at, answers after something newer, another connection.
import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright';
import { CAST, START_LIGHTS } from '../states.mts';
import { enterOnButton, setState, setStates } from './common.mts';
import type { Behavior } from './common.mts';

const LEVELS = 'input_text.demo_movie_levels';
/** Every folder has two albums, and Shuffle is answered `late` ms after it. What is asked for goes to `sent`. */
const slowMusic = (page: Page, late: number) => page.evaluate((late) => {
  const { card } = window.testCard(), sent: string[] = [];
  const album = (title: string) => ({ title, media_class: 'album', media_content_id: title, media_content_type: 'music', can_play: true, can_expand: true });
  Object.assign(window, { sent });
  card.hass = { ...card.hass,
    callWS: async ({ media_content_id: id }) => (id ? { children: [album('One'), album('Two')] } : { response: { result: [] } }),
    callService: (_domain: string, service: string, data: Record<string, unknown>) => {
      sent.push([service, data.media_id ?? data.media_content_id ?? data.shuffle].join(' '));
      return new Promise((done) => { setTimeout(done, service === 'shuffle_set' ? late : 0); });
    },
  };
}, late);
const sent = (page: Page) => page.evaluate(() => (window as unknown as { sent: string[] }).sent);
/** Shuffles the first album. */
async function shuffleFirst(library: Locator) {
  await library.locator('[data-t=albums]').click();
  await library.locator('[data-a=open]').first().click();
  await library.locator('[data-a=shuffle]').click();
}

export const inTurnOnMap: Behavior[] = [
  {
    name: 'the switch for film lights on the map goes by Home Assistant, also when nothing else on the map changes', scenario: 'movie-night-shelf',
    async check(page) {
      // The home gets that switch. What there is to watch stays, which it needs.
      await page.evaluate(async (id) => {
        const { card } = window.testCard(), { hass } = card, settings = structuredClone(window.settings) as { films: Record<string, unknown> };
        settings.films.start_lights = id;
        await hass.callWS({ type: 'lovelace/config/save', url_path: 'home-cards', config: { home_cards: settings } });
        card.hass = { ...hass, states: { ...hass.states, [id]: { state: 'on', attributes: {} } }, connection: { ...hass.connection } } as typeof hass;
      }, START_LIGHTS);
      const toggle = page.locator('movie-night-card [data-a=start-lights]');
      // The home started over, maybe with the menu closed.
      await toggle.waitFor({ timeout: 2000 }).catch(() => page.locator('.cinema').click());
      await toggle.waitFor();
      for (const [state, checked] of [['off', 'false'], ['on', 'true']] as const) {
        await setState(page, START_LIGHTS, state);
        await page.waitForFunction((checked) => window.testCard().root.querySelector('movie-night-card')!.shadowRoot!
          .querySelector('[data-a=start-lights]')?.getAttribute('aria-checked') === checked, checked);
      }
    },
  },
  {
    name: 'presets that somebody changed on another screen are never written over from the map', scenario: 'movie-night',
    async check(page) {
      const menu = page.locator('movie-night-card');
      await menu.locator('[data-a=edit]').click();
      await setState(page, LEVELS, '{"film":{"tv":1},"intermission":{"tv":2}}');
      await menu.locator('[data-a=save]').click();
      await menu.getByText('Settings changed elsewhere. Cancel and reopen to load them.').waitFor();
      assert.deepEqual((await page.evaluate(() => window.calls)).filter((call) => call.startsWith('input_text')), []);
      await menu.locator('[data-a=cancel]').click();
    },
  },
  {
    name: 'Less motion stops every card that is on the page already, and lets them move again', scenario: 'phone-heart',
    async check(page) {
      const toggle = page.locator('[data-status=motion]').first();
      // In a browser whose device asks for it the switch can't be used.
      if (await toggle.isDisabled()) return;
      const now = () => page.evaluate(() => [...document.querySelectorAll('floorplan-panel-card,room-panel-card')].map((card) => card.hasAttribute('still')));
      await page.evaluate(() => {
        const { card } = window.testCard();
        for (const [tag, config] of [['floorplan-panel-card', {}], ['room-panel-card', { room: 'living' }]] as const) {
          const other = document.createElement(tag) as typeof card;
          other.setConfig(config);
          document.body.append(other);
          other.hass = card.hass;
        }
      });
      try {
        await toggle.click();
        assert.deepEqual(await now(), [true, true, false]);
      } finally {
        if (await page.evaluate(() => !!localStorage.getItem('home-cards-less-motion'))) await toggle.click();
        await page.evaluate(() => { for (const card of [...document.body.children].slice(1)) card.remove(); });
      }
      assert.deepEqual(await now(), [false]);
    },
  },
];

export const inTurnOnSmallCards: Behavior[] = [
  {
    name: 'the lights for a film come once, also when the TV shows it before Home Assistant has answered', scenario: 'films-shelf-lights',
    async check(page) {
      await setState(page, START_LIGHTS, 'on');
      await page.evaluate(() => {
        const { card } = window.testCard(), { callService } = card.hass;
        card.hass = { ...card.hass, callService: async (...call: Parameters<typeof callService>) => {
          await callService(...call);
          if (call[1] === 'play_media') await new Promise<void>((answer) => { Object.assign(window, { answer }); });
        } };
        window.calls = [];
      });
      const poster = page.locator('.poster').first(), calls = () => page.evaluate(() => window.calls.map((call) => call.split(' ')[0]));
      const title = (await poster.locator('.name').textContent())!.trim();
      await poster.click();
      await page.waitForFunction(() => 'answer' in window);
      await setStates(page, { [CAST]: { state: 'playing', attributes: { app_name: 'Plex', media_title: title, media_duration: 100, media_position: 1 } } });
      await page.locator('progress').waitFor();
      assert.deepEqual(await calls(), ['media_player.play_media']);
      await page.evaluate(() => (window as unknown as { answer(): void }).answer());
      await page.waitForFunction(() => window.calls.length > 1);
      await page.waitForTimeout(200);
      assert.deepEqual(await calls(), ['media_player.play_media', 'script.demo_movie']);
    },
  },
  {
    name: 'what is picked last plays, although Shuffle of the one before is answered later', scenario: 'music-playing',
    async check(page) {
      await slowMusic(page, 400);
      await page.locator('[data-pl=lib]').first().click();
      const library = page.locator('home-music-library');
      await shuffleFirst(library);
      await library.locator('[data-a=play][data-i="1"]').dispatchEvent('click');
      await library.waitFor({ state: 'detached' });
      await page.waitForTimeout(500);
      assert.deepEqual(await sent(page), ['shuffle_set true', 'play_media Two']);
    },
  },
  {
    name: 'what is shuffled plays on when the library is closed meanwhile', scenario: 'music-playing',
    async check(page) {
      await slowMusic(page, 400);
      await page.locator('[data-pl=lib]').first().click();
      const library = page.locator('home-music-library');
      await shuffleFirst(library);
      await page.keyboard.press('Escape');
      await library.waitFor({ state: 'detached' });
      await page.waitForFunction(() => (window as unknown as { sent: string[] }).sent.length === 2);
      assert.deepEqual(await sent(page), ['shuffle_set true', 'play_media One']);
    },
  },
  {
    name: 'the music library is a dialog: keys stay in it, and closing it goes back to what opened it', scenario: 'music-playing',
    async check(page) {
      await slowMusic(page, 0);
      await page.evaluate(() => { document.body.append(Object.assign(document.createElement('button'), { id: 'behind', textContent: 'Behind' })); });
      const opener = page.locator('button[data-pl=lib]').first(), library = page.locator('home-music-library');
      const at = () => page.evaluate(() => {
        let el = document.activeElement;
        while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
        return { inside: !!document.activeElement?.closest('dialog'), library: el?.getAttribute('data-pl') === 'lib' };
      });
      try {
        for (const close of ['Escape', 'button', 'outside', 'play'] as const) {
          await enterOnButton(opener);
          await library.locator('[data-t=albums]').waitFor();
          assert.equal((await at()).inside, true, 'the focus goes into it');
          assert.equal(await page.getByRole('dialog', { name: 'Music library' }).count(), 1);
          assert.equal(await page.locator('#behind').evaluate((el) => { el.focus(); return el.matches(':focus'); }), false, 'nothing behind it can be reached');
          for (const key of ['Shift+Tab', 'Tab', 'Tab', 'Tab']) {
            await page.keyboard.press(key);
            assert.ok(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement?.closest('dialog')), key);
          }
          if (close === 'Escape') await page.keyboard.press('Escape');
          else if (close === 'button') await library.locator('[data-a=close]').click();
          else if (close === 'outside') await page.mouse.click(5, 300);
          else {
            await library.locator('[data-t=albums]').click();
            await library.locator('[data-a=play]').first().click({ position: { x: 8, y: 8 } }); // its tracks have a button in the middle
          }
          await library.waitFor({ state: 'detached' });
          assert.equal((await at()).library, true, `back to the button after ${close}`);
        }
      } finally { await page.evaluate(() => document.getElementById('behind')!.remove()); }
    },
  },
  {
    name: 'a search that is cleared is over at once, while it runs and after it failed', scenario: 'music-playing',
    async check(page) {
      await page.evaluate(() => {
        const { card } = window.testCard();
        card.hass = { ...card.hass, callWS: ({ media_content_id: id }) => (id ? Promise.resolve({ children: [] })
          : new Promise((_, refuse) => { Object.assign(window, { refuse: () => refuse(new Error('No answer today')) }); })) };
      });
      await page.locator('[data-pl=lib]').first().click();
      const library = page.locator('home-music-library'), prompt = library.getByText('Type to search your music, radio and playlists');
      await library.locator('[data-t=search]').click();
      // Home Assistant answers when it is told to.
      const refuse = () => page.evaluate(() => (window as unknown as { refuse(): void }).refuse());
      for (const [failed, clear] of [[false, 'button'], [true, 'button'], [false, 'typing'], [true, 'typing']] as const) {
        await library.locator('#q').fill('jazz');
        await library.locator('.spin').waitFor();
        if (failed) {
          await refuse();
          await library.getByText('No answer today').waitFor();
        }
        if (clear === 'button') await library.locator('[data-a=clear]').click();
        else await library.locator('#q').fill('j');
        assert.ok(await prompt.isVisible(), `${failed}, ${clear}`);
        assert.ok(await library.locator('#q').evaluate((el) => el.matches(':focus')));
        await refuse();
        assert.ok(await prompt.isVisible(), 'and a late answer changes nothing');
      }
    },
  },
  {
    name: 'a late update of a connection that is gone draws nothing, listens to nothing and sends nothing', scenario: 'music-playing',
    async check(page) {
      const seen = await page.evaluate(async () => {
        const { card } = window.testCard(), { hass } = card, calls: string[] = [], listens: string[] = [], tick = () => new Promise((done) => { setTimeout(done, 50); });
        const of = (name: string, title: string) => ({ ...hass, callService: async () => { calls.push(name); },
          states: Object.fromEntries(Object.entries(hass.states).map(([id, state]) => [id, state && id.startsWith('media_player.') ? { ...state, attributes: { ...state.attributes, media_title: title } } : state])),
          connection: { ...hass.connection, subscribeMessage: (...[tell, query]: Parameters<typeof hass.connection.subscribeMessage>) => {
            if (query.type === 'lovelace/resources/subscribe') listens.push(name);
            return hass.connection.subscribeMessage(tell, query);
          } } }) as typeof hass;
        const first = of('first', 'Old song'), second = of('second', 'New song');
        // Another card on the page, which hears of the second one late.
        const other = document.createElement(card.localName) as typeof card;
        other.setConfig({});
        document.body.append(other);
        card.hass = other.hass = first;
        await tick();
        card.hass = second;
        await tick();
        card.hass = { ...first };
        const press = (one: HTMLElement) => one.shadowRoot!.querySelector<HTMLElement>('[data-pl=pp]')!.click();
        press(other);
        press(card);
        await tick();
        const text = card.shadowRoot!.querySelector('.pl-t')!.textContent;
        other.hass = second;
        press(other);
        await tick();
        other.remove();
        return { calls, listens, text };
      });
      assert.deepEqual(seen, { calls: ['second', 'second'], listens: ['first', 'second'], text: 'New song' });
    },
  },
  {
    name: 'an open library and a poster on a card with a connection that is gone send nothing, and leave alone what was picked since', scenario: 'films-shelf-lights',
    async check(page) {
      const seen = await page.evaluate(async () => {
        const { card } = window.testCard(), { hass } = card, calls: string[] = [], tick = (ms = 60) => new Promise((done) => { setTimeout(done, ms); });
        const album = { title: 'One', media_class: 'album', media_content_id: 'One', media_content_type: 'music', can_play: true, can_expand: true };
        const of = (name: string) => ({ ...hass, connection: { ...hass.connection },
          callWS: async (query: Parameters<typeof hass.callWS>[0]) => (query.media_content_id && !query.media_content_id.startsWith('plex') && query.type.startsWith('media_player') ? { children: [album] } : hass.callWS(query)),
          callService: (_domain: string, service: string) => { calls.push(`${name} ${service}`); return new Promise<void>((done) => { setTimeout(done, service === 'shuffle_set' ? 300 : 0); }); },
        }) as typeof hass;
        const first = of('first'), second = of('second');
        const make = () => {
          const one = document.createElement('fancy-music-card') as typeof card;
          one.setConfig({});
          document.body.append(one);
          one.hass = first;
          return one;
        };
        card.hass = first;
        const [lags, follows] = [make(), make()];
        await tick();
        const press = async (root: ShadowRoot, selector: string) => {
          for (let n = 0; n < 100 && !root.querySelector(selector); n++) await tick(20);
          root.querySelector<HTMLElement>(selector)!.click();
        };
        /** Opens the library of a card, and its first album. */
        const open = async (one: typeof card) => {
          await press(one.shadowRoot!, '[data-pl=lib]');
          const library = [...document.querySelectorAll('home-music-library')].at(-1)!.shadowRoot!;
          for (const selector of ['[data-t=albums]', '[data-a=open]']) await press(library, selector);
          return () => press(library, '[data-a=shuffle]');
        };
        const late = await open(lags);
        follows.hass = second;
        const live = await open(follows);
        await live();
        await late();
        card.shadowRoot!.querySelector<HTMLElement>('button.poster')!.click();
        await tick(700);
        for (const el of document.querySelectorAll('fancy-music-card,dialog')) el.remove();
        return calls;
      });
      assert.deepEqual(seen.filter((call) => call.startsWith('first')), []);
      assert.deepEqual(seen, ['second shuffle_set', 'second play_media']);
    },
  },
];
