// The menu for films, on its own and on the map.
import assert from 'node:assert/strict';
import { LEVELS, PLEX, TV } from '../states.mts';
import type { Behavior } from './common.mts';

const script = (preset: string) => `script.demo_movie {"preset":"${preset}"}`;

export const films: Behavior[] = [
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
      assert.deepEqual([await on(), await page.locator('.follow').count()], [['Film'], 1]);
      await page.locator('[data-a=intermission]').click();
      await page.locator('[data-a=restore]').click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['film', 'intermission', 'restore'].map(script));
    },
  },
  {
    name: 'the player’s buttons work on the film, and following it is switched in the script', scenario: 'films-break',
    async check(page) {
      assert.equal(await page.locator('.follow').getAttribute('aria-checked'), 'true');
      assert.equal(await page.locator('nav [aria-pressed=true]').textContent(), 'Intermission');
      assert.equal(await page.locator('.times').textContent(), '0:05  /  −1:55');
      for (const action of ['playback', 'back', 'ahead', 'toggle']) await page.locator(`[data-a=${action}]`).click({ timeout: 3000 });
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
    name: 'levels are edited in a draft and saved together', scenario: 'films-off',
    async check(page) {
      const tap = (action: string) => page.locator(`[data-a=${action}]`).click({ timeout: 3000 });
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
];

export const filmsOnMap: Behavior[] = [
  {
    name: 'the TV on the plan opens the menu for films on every screen, and Escape closes it', scenario: 'films',
    async check(page) {
      const popup = page.locator('#wpop.open movie-night-card');
      for (const [width, height] of [[1200, 800], [320, 740]] as const) {
        await page.setViewportSize({ width, height });
        await page.locator('.cinema').click({ timeout: 3000 });
        assert.ok(await popup.locator('[data-a=film]').isEnabled());
        assert.ok(await popup.evaluate((el) => el.clientHeight < innerHeight && el.clientWidth <= 480));
        await page.keyboard.press('Escape');
        assert.equal(await popup.count(), 0);
        if (width === 1200) assert.ok(await page.locator('[data-backlight]').isVisible());
      }
      await page.locator('#rc1').click({ timeout: 3000 }); // the films room's name opens the room, like any other
      assert.equal(await popup.count(), 0);
      await page.locator('.movie-link').click({ timeout: 3000 });
      assert.ok(await popup.isVisible());
      await page.locator('#wpop').click({ position: { x: 3, y: 3 }, timeout: 3000 });
      await page.locator('.clim .big').click({ timeout: 3000 });
      assert.equal(await page.locator('#climate-room .cr-name').textContent(), 'Living room');
      assert.deepEqual(await page.evaluate(() => [window.events, window.calls]), [[], []]);
    },
  },
  {
    name: 'a film takes the place of the music only while the TV shows it, in the same space', scenario: 'films',
    async check(page) {
      const media = page.locator('#rc-mu');
      const size = () => media.evaluate((el) => [el.clientWidth, el.clientHeight]);
      const music = await size();
      for (const [tv, source, state, active] of [
        ['playing', 'Plex', 'playing', true], ['paused', 'Plex', 'paused', true],
        ['playing', 'Plex', 'idle', false], ['off', 'Plex', 'playing', false], ['playing', 'HDMI', 'playing', false],
      ] as const) {
        await page.evaluate(({ tv, source, state, TV, PLEX }) => {
          const { card } = window.testCard();
          card.hass = window.makeHass({ ...card.hass.states, [TV]: { state: tv, attributes: { source } },
            [PLEX]: { state, attributes: { media_title: 'Example', media_duration: 120, media_position: 45, supported_features: 16386 } } });
        }, { tv, source, state, TV, PLEX });
        await media.locator(active ? '.transport' : '[data-pl=pp]').waitFor({ state: 'attached', timeout: 3000 });
        assert.equal(await media.locator('.transport').count(), active ? 1 : 0);
        if (!active) continue;
        assert.deepEqual(await size(), music);
        for (const [button, call] of [['stop', 'media_stop'], ['playback', state === 'playing' ? 'media_pause' : 'media_play']] as const) {
          await media.locator(`[data-film=${button}]`).click({ timeout: 3000 });
          assert.equal(await page.evaluate(() => window.calls.pop()), `media_player.${call} {"entity_id":"${PLEX}"}`);
        }
      }
    },
  },
];
