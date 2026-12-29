// The window behind the heart of the Home Map: warnings, Home health, and the home's settings.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { overPhone, swipe } from './common.mts';
import type { Behavior } from './common.mts';
import { keepSaved } from './home-settings.mts';

const dialog = (page: Page) => page.locator('dialog.status[open]');
const settings = (page: Page) => dialog(page).locator('home-settings-card');
/** Only these states, and whoever looks may change the settings or not. */
const show = (page: Page, states: Record<string, unknown>, admin = true) => page.evaluate(({ states, admin }) => {
  const { card } = window.testCard();
  card.hass = { ...card.hass, user: { is_admin: admin }, states: { 'sun.sun': card.hass.states['sun.sun']!, ...states } } as typeof card.hass;
}, { states, admin });
const smoke = { 'binary_sensor.demo_smoke_detector_smoke': { state: 'on', attributes: {} } };
const battery = { 'sensor.one': { state: '5', attributes: { device_class: 'battery', friendly_name: 'Remote battery' } } };
const off = { 'automation.lights': { state: 'off', attributes: { friendly_name: 'Lights' } } };
/** From here the browser's Back would leave the map. */
const comeFromElsewhere = (page: Page) => page.evaluate(() => {
  history.replaceState(null, '', '#before');
  history.pushState(null, '', location.pathname + location.search);
  window.dispatchEvent(new Event('location-changed'));
});
const back = (page: Page) => page.evaluate(() => history.back());
const hash = (page: Page, hash: string) => page.waitForFunction((hash) => location.hash === hash, hash, { timeout: 3000 });
const openSettings = async (page: Page) => {
  await page.locator('#alc').click({ timeout: 3000 });
  await dialog(page).locator('.to-settings').click({ timeout: 3000 });
  await settings(page).locator('.tasks').first().waitFor({ timeout: 3000 });
};

export const statusWindow: Behavior[] = [
  {
    name: 'an alarm that goes off has the red banner on the map, and stays in sight above the settings', scenario: 'now',
    async check(page) {
      await page.evaluate(() => window.changeHome({ devices: [{ id: 'panel', kind: 'other', name: 'House alarm', entity: 'alarm_control_panel.house' }] }));
      const panel = (state: string) => show(page, { 'alarm_control_panel.house': { state, attributes: {} } });
      await panel('armed_night');
      assert.equal(await page.locator('#danger').innerText(), '');
      await panel('triggered');
      assert.equal(await page.locator('#danger').innerText(), 'House alarm · Triggered');
      assert.ok(await page.locator('#danger').isVisible());
      await openSettings(page);
      assert.match(await dialog(page).locator('.urgent').innerText(), /House alarm/);
      await panel('disarmed');
      assert.ok(await dialog(page).locator('.urgent').isHidden());
    },
  },
  {
    name: 'a live danger stays above the settings and clears without closing them', scenario: 'phone-settings',
    async check(page) {
      const alert = dialog(page).locator('.urgent');
      await show(page, smoke);
      assert.ok(await alert.isVisible());
      assert.match(await alert.innerText(), /Smoke/);
      await show(page, {});
      assert.ok(await alert.isHidden());
      assert.ok(await settings(page).isVisible());
    },
  },
  {
    name: 'the editor fits above Save with Back and Close in the same corners as the overview', scenario: 'now',
    async check(page) {
      await show(page, {});
      await openSettings(page);
      const form = settings(page), size = async (sel: string) => (await form.locator(sel).boundingBox())!.width;
      const width = (await dialog(page).boundingBox())!.width;
      const corners = () => form.locator('header .back,header .x').evaluateAll(buttons =>
        buttons.map(el => { const { x, y } = el.getBoundingClientRect(); return [x, y]; }));
      const positions = await corners();
      assert.equal(positions.length, 2);
      assert.ok(await size('.atlas') > width / 2);
      await form.locator('[data-a=draw]').click();
      assert.deepEqual(await corners(), positions);
      const box = (await form.locator('.plan-box').boundingBox())!;
      const bottom = (await form.locator('.save').boundingBox())!.y;
      assert.ok(box.y + box.height <= bottom + 1 && box.height > (bottom - box.y) * .94);
      await form.locator('[data-do=closer]').click();
      assert.equal(await form.locator('[data-do=fit]').textContent(), '1.5×');
      await form.locator('[data-a=back]').click();
      await form.locator('[data-a=create]').click();
      await page.keyboard.press('Escape');
      await form.locator('.create').waitFor({ state: 'hidden' });
      assert.ok(await form.locator('.atlas').isVisible());
    },
  },
  {
    name: 'a finger pans the enlarged plan in the settings window without moving an item', scenario: 'phone-settings', finger: true,
    async check(page) {
      const form = settings(page), drawing = form.locator('.plan-box > svg');
      await form.locator('[data-a=draw]').click();
      await form.locator('[data-do=closer]').click();
      await form.locator('[data-do=pan]').click();
      const before = await drawing.getAttribute('viewBox'), box = await drawing.boundingBox();
      await swipe(page, '.plan-box', [.55, .55], [.38, .41]);
      assert.notEqual(await drawing.getAttribute('viewBox'), before);
      assert.deepEqual(await drawing.boundingBox(), box);
      assert.ok(await form.locator('[data-a=save]').isDisabled());
    },
  },
  {
    name: 'the background picker previews, saves and restores the sky behind the open settings window', scenario: 'now',
    async check(page) {
      await show(page, {});
      await keepSaved(page);
      await openSettings(page);
      const form = settings(page);
      const choose = (style: string) => form.locator(`[name=background_style][value=${style}]`);
      const save = form.locator('[data-a=save]');
      await form.locator('.lookup input').fill('sky');
      await form.locator('[data-a=background]').click();
      assert.ok(await choose('classic').isChecked());
      await choose('abstract').check();
      assert.ok(await save.isEnabled());
      await choose('classic').check();
      assert.ok(await save.isDisabled());
      await choose('ribbons').check();
      assert.equal(await page.locator('#bg .ribbons').count(), 0, 'a draft does not change the map');
      await save.click();
      await page.locator('#bg .ribbons').waitFor();
      assert.equal(await form.locator('.lookup input').inputValue(), '');
      assert.equal(await page.locator('#bg canvas').count(), 0);
      await form.locator('[data-a=background]').click();
      assert.ok(await choose('ribbons').isChecked());
      await choose('subtle').check();
      await save.click();
      await page.locator('#bg .layer-sky div').first().waitFor();
      await form.locator('[data-a=undo]').click();
      await page.locator('#bg .ribbons').waitFor();
    },
  },
  {
    name: 'the heart is there with nothing to say, and only an administrator gets from it to the settings', scenario: 'now',
    async check(page) {
      await page.evaluate(() => window.changeHome({ devices: [], 'home.outside': null }));
      await show(page, {}, false);
      assert.equal(await page.locator('#alc').getAttribute('aria-label'), 'Home health');
      await page.locator('#alc').click({ timeout: 3000 });
      assert.equal(await dialog(page).locator('header span').textContent(), 'Home health');
      assert.equal(await dialog(page).locator('home-health-card header').count(), 0, 'it has its name once');
      assert.equal(await dialog(page).locator('.to-settings').count(), 0);
      await page.keyboard.press('Escape');
      await show(page, {});
      await openSettings(page);
      assert.equal(await dialog(page).getAttribute('aria-label'), 'Settings');
    },
  },
  {
    name: 'below a warning Home health never says that all is well, and what only needs a look is there at once', scenario: 'alerts',
    async check(page) {
      await show(page, { ...smoke, ...off });
      await page.locator('#alc').click({ timeout: 3000 });
      const health = dialog(page).locator('home-health-card');
      assert.match(await dialog(page).locator('.warning-list').textContent() ?? '', /Smoke/);
      await health.locator('header', { hasText: 'Home health' }).waitFor({ timeout: 3000 });
      assert.match(await health.locator('h3[data-filter=review]').textContent() ?? '', /Review/);
      await health.locator('.row', { hasText: 'Lights' }).waitFor({ timeout: 3000 });
      await show(page, { ...smoke, ...off, ...battery });
      await health.locator('.row', { hasText: 'Remote battery' }).waitFor({ timeout: 3000 });
      await health.locator('[data-filter=review]').click();
      await page.keyboard.press('Escape');
      await page.locator('#alc').click();
      assert.equal(await health.locator('[aria-pressed=true]').getAttribute('data-filter'), 'attention');
      // Nothing to maintain is nothing to say.
      await show(page, smoke);
      await health.locator('header').waitFor({ state: 'detached', timeout: 3000 });
    },
  },
  {
    name: 'a finding is ignored in the window, which stays open while the map starts over', scenario: 'now',
    async check(page) {
      await page.evaluate(() => window.changeHome({ devices: [], 'home.outside': null }));
      await show(page, { ...battery, ...off });
      await keepSaved(page);
      await page.locator('#alc').click({ timeout: 3000 });
      const health = dialog(page).locator('home-health-card');
      await health.locator('.row', { hasText: 'Remote battery' }).click({ timeout: 3000 });
      await health.locator('[data-a=ignore]').click({ timeout: 3000 });
      await health.locator('.row', { hasText: 'Remote battery' }).waitFor({ state: 'detached', timeout: 3000 });
      assert.equal(await health.locator('[aria-pressed=true]').getAttribute('data-filter'), 'review', 'an empty category gives way to the next finding');
      assert.equal(await health.locator('[data-filter=ignored] b').textContent(), '1');
      assert.equal(await page.locator('#al-n').textContent(), '');
      await health.locator('[data-a=undo]').click();
      await health.locator('[data-filter=attention]').click();
      await health.locator('.row', { hasText: 'Remote battery' }).waitFor({ timeout: 3000 });
    },
  },
  {
    name: 'the settings open over the map, and Back goes a step at a time, asks before it drops a change, and leaves the map last', scenario: 'now',
    async check(page) {
      await show(page, {});
      await comeFromElsewhere(page);
      await openSettings(page);
      await hash(page, '#open');
      const search = settings(page).locator('.lookup input');
      await search.fill('sensors');
      await settings(page).locator('[data-a=rooms]').click();
      await settings(page).locator('[data-room=living]').click();
      await settings(page).locator('[data-topic=lights]').click();
      await settings(page).locator('.goes label').first().click();
      await back(page);
      await settings(page).locator('.discard[open]').waitFor({ timeout: 3000 });
      await hash(page, '#open');
      assert.equal(await settings(page).locator('.goes').count(), 1, 'the form is still there');
      await settings(page).locator('[data-a=discard]').click();
      await settings(page).locator('[data-room=living]').waitFor({ timeout: 3000 });
      await hash(page, '#open');
      await page.keyboard.press('Escape');
      await settings(page).locator('.tasks').first().waitFor({ timeout: 3000 });
      await settings(page).locator('[data-a=back]').click();
      await dialog(page).locator('.to-settings').waitFor({ timeout: 3000 });
      await dialog(page).locator('.to-settings').click();
      assert.equal(await search.inputValue(), '');
      await settings(page).locator('[data-a=back]').click();
      await back(page);
      await dialog(page).waitFor({ state: 'detached', timeout: 3000 });
      await hash(page, '');
      await back(page);
      await hash(page, '#before');
    },
  },
  {
    name: 'the settings are as wide as their window, with nothing to scroll sideways, on a phone and on a wide screen', scenario: 'now',
    async check(page) {
      for (const width of [320, 390, 480, 600, 640, 700, 920, 1400]) {
        await page.setViewportSize({ width, height: 844 });
        await show(page, {});
        await openSettings(page);
        const [wide, room] = await settings(page).evaluate((el) => [el.scrollWidth, el.clientWidth]);
        assert.ok(wide! <= room!, `${wide} in ${room}, on a screen of ${width}`);
        await settings(page).locator('[data-a=shut]').click();
        await dialog(page).waitFor({ state: 'detached', timeout: 3000 });
      }
    },
  },
  {
    name: 'a device is dragged in the window over the map, and the map behind it has it there once it is saved', scenario: 'now',
    async check(page) {
      await show(page, {});
      await keepSaved(page);
      await openSettings(page);
      await settings(page).locator('.tasks [data-a=plan]').click();
      const mark = settings(page).locator('.mark[data-device=washer]');
      await mark.scrollIntoViewIfNeeded();
      const box = (await mark.boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 30, y + 20, { steps: 6 });
      await page.mouse.up();
      const place = () => page.evaluate(() => (window.settings as { devices: { id: string; at?: number[] }[] }).devices.find(({ id }) => id === 'washer')!.at!);
      const before = await place();
      await settings(page).locator('[data-a=save]').click({ timeout: 3000 });
      await settings(page).locator('.saved').waitFor({ timeout: 3000 });
      const after = await place();
      assert.ok(after[0]! > before[0]! && after[1]! > before[1]!, `${before.join()} → ${after.join()}`);
      assert.equal(await dialog(page).count(), 1, 'the window stays open');
    },
  },
  {
    name: 'on another tab Back closes the settings step by step too, and stays on the tab', scenario: 'now',
    async check(page) {
      await show(page, { 'light.demo_kitchen': { state: 'on', attributes: {} } });
      await page.locator('.head [data-tab=lights]').click();
      await openSettings(page);
      for (const gone of ['home-settings-card', 'home-health-card']) {
        await back(page);
        await dialog(page).locator(gone).waitFor({ state: 'detached', timeout: 3000 });
        await hash(page, '#lights');
      }
      assert.equal(await dialog(page).count(), 0);
      assert.equal(await page.locator('.head [data-tab][aria-current]').getAttribute('data-tab'), 'lights');
    },
  },
  {
    name: 'a room gets another name over the map, which shows it behind the open window, and it can be undone after a look', scenario: 'now',
    async check(page) {
      await show(page, {});
      await keepSaved(page);
      const name = page.locator('#stage .rchip .n').filter({ hasText: 'Den' });
      await openSettings(page);
      await settings(page).locator('[data-a=rooms]').click();
      await settings(page).locator('[data-room=living]').click();
      await settings(page).locator('input[name=name]').fill('Den');
      // ✕ asks first, and what was typed is still there.
      await settings(page).locator('[data-a=shut]').click();
      await settings(page).locator('.discard [data-a=keep]').click();
      assert.equal(await settings(page).locator('input[name=name]').inputValue(), 'Den');
      await settings(page).locator('[data-a=save]').click({ timeout: 3000 });
      await settings(page).locator('.saved').waitFor({ timeout: 3000 });
      await name.waitFor({ state: 'attached', timeout: 3000 });
      await settings(page).locator('[data-a=shut]').click();
      await dialog(page).waitFor({ state: 'detached', timeout: 3000 });
      assert.equal(await page.evaluate(() => window.testCard().card.shadowRoot!.activeElement?.id), 'alc', 'the keyboard is back at the heart');
      await openSettings(page);
      await settings(page).locator('[data-a=undo]').click({ timeout: 3000 });
      await name.waitFor({ state: 'detached', timeout: 3000 });
    },
  },
  {
    name: 'a link in the settings to this map shows the map, and the window goes when somebody deletes the settings', scenario: 'now',
    async check(page) {
      await show(page, {});
      await openSettings(page);
      await page.evaluate(() => {
        history.pushState(null, '', location.pathname + location.search);
        window.dispatchEvent(new Event('location-changed'));
      });
      await dialog(page).waitFor({ state: 'detached', timeout: 3000 });
      await openSettings(page);
      await page.evaluate(() => {
        const { card } = window.testCard();
        window.settings = undefined;
        card.hass = window.makeHass(card.hass.states);
      });
      await dialog(page).waitFor({ state: 'detached', timeout: 3000 });
      await page.locator('.trouble').waitFor({ timeout: 3000 });
    },
  },
  {
    name: 'the settings fill a phone, clear of its edges, with the way back and ✕ always there', scenario: 'now',
    async check(page) {
      await show(page, {});
      await openSettings(page);
      await overPhone(page, 'dialog.status home-settings-card');
      const size = page.viewportSize()!;
      await page.setViewportSize({ width: 360, height: 700 });
      await settings(page).locator('footer.version').scrollIntoViewIfNeeded();
      for (const control of ['back', 'shut']) {
        const { x, y, width, height } = (await settings(page).locator(`[data-a=${control}]`).boundingBox())!;
        assert.ok(x >= 0 && x + width <= 360 && y >= 0 && y < 40 && Math.min(width, height) >= 43.9, `${control} is at ${x}, ${y}`);
      }
      assert.equal(await settings(page).evaluate((el) => el.scrollWidth - el.clientWidth), 0, 'nothing is wider than the phone');
      await page.setViewportSize(size);
    },
  },
];
