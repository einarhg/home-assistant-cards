// Photos over a screen that nobody uses: what brings the screen back, what keeps them away, and which screens have them.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { setState, SMOKE } from './common.mts';
import type { Behavior } from './common.mts';

const GUESTS = 'input_boolean.demo_guest_mode', PLAYER = 'media_player.demo_lounge_audio';
const shows = (page: Page) => page.locator('.photo.on img').waitFor({ timeout: 8000 });
const gone = (page: Page) => page.waitForFunction(() => !window.testCard().root.querySelector('.photos'), undefined, { timeout: 8000 });
const sent = (page: Page) => page.evaluate(() => [...window.calls, ...window.events]);

/** Counts how often the photo goes: in the scenarios it is back before a test could look. */
const watch = (page: Page) => page.evaluate(() => {
  const seen = window as never as { went: number };
  seen.went = 0;
  new MutationObserver((all) => { seen.went += all.flatMap(({ removedNodes }) => [...removedNodes]).filter((node) => node instanceof Element && node.matches('.photos')).length; })
    .observe(window.testCard().root, { subtree: true, childList: true });
});
const went = (page: Page, times: number) => page.waitForFunction((n) => (window as never as { went: number }).went >= n, times, { timeout: 8000 });

const both = (where: string): Behavior[] => [
  {
    name: `${where}: a tap, a drag or a key on a photo only brings back what was there, wherever it is`, scenario: 'photos',
    async check(page) {
      const { width, height } = page.viewportSize()!;
      await watch(page);
      let times = 0;
      for (const [x, y] of [[0.1, 0.1], [0.5, 0.5], [0.9, 0.1], [0.92, 0.45], [0.3, 0.75], [0.9, 0.92]] as const) {
        await shows(page);
        await page.mouse.click(width * x, height * y);
        await went(page, ++times);
      }
      await shows(page);
      await page.mouse.move(width * 0.7, height * 0.6);
      await page.mouse.down();
      await page.mouse.move(width * 0.2, height * 0.5, { steps: 4 });
      await page.mouse.up();
      await went(page, ++times);
      await shows(page);
      await page.keyboard.press('Enter');
      await went(page, ++times);
      // A finger that swipes has no click.
      await shows(page);
      await page.evaluate(() => { for (const type of ['pointerdown', 'pointercancel']) document.body.firstElementChild!.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true })); });
      await went(page, ++times);
      assert.deepEqual(await sent(page), []);
    },
  },
  {
    name: `${where}: guests, music and danger take the photo away at once, and it comes back after them`, scenario: 'photos',
    async check(page) {
      for (const [id, now, before] of [[GUESTS, 'on', 'off'], [GUESTS, 'unavailable', 'off'], [PLAYER, 'playing', 'idle'], [SMOKE, 'on', 'off']] as const) {
        await shows(page);
        await setState(page, id, now);
        await gone(page);
        if (id === SMOKE) assert.ok(await page.locator('.danger').first().isVisible());
        await page.waitForTimeout(300);
        assert.equal(await page.locator('.photos').count(), 0, `${id} ${now}`);
        await setState(page, id, before);
      }
      await shows(page);
    },
  },
  {
    name: `${where}: the time on the lightest photo is readable`, scenario: 'photos',
    async check(page) {
      await shows(page);
      await page.evaluate(() => {
        const { root } = window.testCard(), style = document.createElement('style');
        style.textContent = '.photo img{filter:brightness(0) invert(1)}.over-photo *{color:transparent!important;text-shadow:none!important}';
        root.append(style);
      });
      // What is behind the words, from the picture itself: the shade is no colour that a style says.
      for (const [words, least] of [['.over-photo b', 3], ['.over-photo>span', 4.5]] as const) {
        const picture = (await page.locator(words).first().screenshot()).toString('base64');
        const lightest = await page.evaluate(async (data) => {
          const image = new Image();
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }), pen = canvas.getContext('2d')!;
          pen.drawImage(image, 0, 0);
          const dots = pen.getImageData(0, 0, image.width, image.height).data;
          return Math.max(...dots.filter((_, i) => i % 4 === 0));
        }, picture);
        const light = lightest / 255 <= 0.04045 ? lightest / 255 / 12.92 : ((lightest / 255 + 0.055) / 1.055) ** 2.4;
        assert.ok(1.05 / (light + 0.05) >= least, `${words}: ${(1.05 / (light + 0.05)).toFixed(1)}`);
      }
    },
  },
];

export const photosOnPanel: Behavior[] = [
  ...both('the room panel'),
  {
    name: 'a photo that no browser shows is left out, and a tall one shows whole', scenario: 'photos-odd',
    async check(page) {
      await shows(page);
      assert.match((await page.locator('.photo.on img').getAttribute('src'))!, /\/immich\/demo\/2\/preview/);
      assert.equal(await page.locator('.photo.fills').count(), 0);
      assert.equal(await page.locator('.photo.on img').evaluate((el) => getComputedStyle(el).objectFit), 'contain');
    },
  },
  {
    name: 'after a photo the room panel is on its first page', scenario: 'photos',
    async check(page) {
      await shows(page);
      await setState(page, GUESTS, 'on');
      await page.locator('[data-path=lights]').first().click();
      await page.locator('.lights').waitFor();
      await setState(page, GUESTS, 'off');
      await shows(page);
      await setState(page, GUESTS, 'on');
      await page.locator('.root').waitFor();
    },
  },
];

export const photosOnMap: Behavior[] = [
  ...both('the Home Map'),
  {
    name: 'a screen has photos over the map only while its own switch is on, and none while the window with the switch is open', scenario: 'photos',
    async check(page) {
      const chosen = () => page.evaluate(() => localStorage.getItem('home-cards-photos-here'));
      await shows(page);
      await setState(page, GUESTS, 'on'); // so that the map can be reached
      await page.locator('#alc').click();
      const toggle = page.locator('[data-status=photos]');
      assert.deepEqual([await toggle.getAttribute('aria-checked'), await toggle.locator('small').textContent(), await chosen()], ['true', 'Not while guest mode is on', 'on']);
      await setState(page, GUESTS, 'off');
      await page.waitForTimeout(400);
      assert.equal(await page.locator('.photos').count(), 0, 'the window is open');
      await toggle.click();
      assert.deepEqual([await toggle.getAttribute('aria-checked'), await chosen()], ['false', null]);
      await page.locator('[data-status=close]').click();
      await page.waitForTimeout(500);
      assert.equal(await page.locator('.photos').count(), 0, 'this screen has none any more');
      assert.deepEqual(await sent(page), []);
    },
  },
  {
    name: 'photos that the home has switched off have no switch on the map either', scenario: 'photos',
    async check(page) {
      await page.evaluate(() => window.changeHome({ 'home.photos.off': true }));
      await gone(page);
      await page.locator('#alc').click();
      await page.locator('.to-settings,.to-devices').first().waitFor();
      assert.equal(await page.locator('[data-status=photos]').count(), 0);
    },
  },
];
