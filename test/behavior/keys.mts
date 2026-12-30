// What a finger or a mouse does on a badge, in a song or on a graph works with keys too. And what says something about a device
// says when that is old, or nothing happened.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { Behavior } from './common.mts';

const calls = (page: Page) => page.evaluate(() => window.calls.splice(0));
const label = (page: Page, selector: string) => page.locator(selector).first().getAttribute('aria-label');

export const keysOnMap: Behavior[] = [
  {
    name: 'reverse tab from the raised panel reveals the focused map control', scenario: 'phone',
    async check(page) {
      await page.locator('.grip').focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => window.testCard().root.getElementById('root')!.scrollTop > 400);
      await page.keyboard.press('Shift+Tab');
      assert.equal(await page.locator('#root').evaluate(el => el.scrollTop), 0);
    },
  },
  {
    name: 'unreachable lights never give an all-clear', scenario: 'offline',
    async check(page) {
      await page.locator('[data-tab=lights]:visible').click();
      assert.match(await page.locator('#lights-all').innerText(), /unavailable/i);
      await page.locator('[data-rooms=alloff]').first().click();
      assert.match(await page.locator('.toast').first().innerText(), /unavailable/i);
      assert.deepEqual(await calls(page), []);
    },
  },
  {
    name: 'the badges on the map are buttons with a name that says how the device is, and keys press them', scenario: 'now',
    async check(page) {
      const badges = await page.locator('#over :is(.bd,.spk)').evaluateAll((all) => all.map((el) =>
        ({ id: el.id, role: el.getAttribute('role'), key: (el as HTMLElement).tabIndex, name: el.getAttribute('aria-label') ?? '' })));
      assert.ok(badges.length > 4);
      assert.deepEqual(badges.filter(({ role, key, name }) => role !== 'button' || key !== 0 || !name || /undefined|null|· $/.test(name)), []);
      assert.match(await label(page, '.bd[data-kind=lock]') ?? '', /^.+ · (un)?locked$/i);
      const press = async (selector: string, key: string) => {
        await page.locator(selector).first().focus();
        await page.keyboard.press(key);
      };
      await press('.bd[data-kind=lock]', 'Enter');
      assert.equal((await page.evaluate(() => window.events.splice(0))).length, 1, 'its details');
      await press('.spk', ' ');
      assert.match((await calls(page))[0] ?? '', /^media_player\.media_play_pause /);
      await press('.bd[data-wash]', 'Enter');
      assert.equal(await page.locator('.head [aria-current=page]').textContent(), 'Chores');
      // What Chores hides from the eye it hides from the keys.
      assert.deepEqual(await page.locator('#over :is(.bd,.spk)').evaluateAll((all) =>
        all.filter((el) => getComputedStyle(el).opacity === '0' && getComputedStyle(el).visibility === 'visible').map(({ id }) => id)), []);
    },
  },
  {
    name: 'arrow keys go through a song', scenario: 'day-busy',
    async check(page) {
      const bar = page.locator('#rc-mu [data-pl=seek]');
      await bar.focus();
      const now = Number(await bar.getAttribute('aria-valuenow')), all = Number(await bar.getAttribute('aria-valuemax'));
      assert.ok(now > 0 && all > now);
      assert.match(await bar.getAttribute('aria-valuetext') ?? '', /^\d+:\d\d of \d+:\d\d$/);
      const to = async (key: string) => {
        await page.keyboard.press(key);
        const [call = ''] = await calls(page);
        assert.match(call, /^media_player\.media_seek /);
        return Number(/"seek_position":(\d+)/.exec(call)![1]);
      };
      const next = await to('ArrowRight');
      assert.ok(Math.abs(next - now - 5) <= 2, `${now} → ${next}`);
      assert.equal(await to('Home'), 0);
      assert.equal(await to('End'), all - 1);
      assert.ok(Math.abs(Number(await bar.getAttribute('aria-valuenow')) - all) <= 2, 'the bar is there before Home Assistant says so');
    },
  },
  {
    name: 'arrow keys read a graph, and it says the same to a screen reader', scenario: 'climate',
    async check(page) {
      const chart = page.locator('#climate-room [data-day]');
      assert.equal(await chart.getAttribute('role'), 'slider');
      const says = () => chart.getAttribute('aria-valuetext');
      const last = await says();
      assert.match(last ?? '', /\d/);
      await page.locator('#climate-room button').last().focus();
      await chart.focus();
      await page.keyboard.press('PageDown');
      const earlier = await says();
      assert.notEqual(earlier, last);
      assert.equal((await chart.locator('.read').innerText()).replace(/\n/g, ', '), earlier, 'the graph shows it too');
      await page.evaluate(() => { const { card } = window.testCard(); card.hass = { ...card.hass, states: { ...card.hass.states, 'sun.sun': { state: 'above_horizon', attributes: { elevation: 9 } } } }; });
      assert.equal(await says(), earlier, 'it stays there while the card draws itself again');
      await page.keyboard.press('End');
      assert.equal(await says(), last);
      await page.locator('#climate-room button').first().focus();
      assert.equal(await page.locator('.reading').count(), 0);
      // In a list of all rooms a graph is only a part of its button.
      await page.locator('#climate-all [data-overlay]').click();
      assert.equal(await page.locator('.over-climate :is(button,[role=button]) [role=slider]').count(), 0);
    },
  },
  {
    name: 'a robot that takes a command and does nothing: the page says so, with a way to its details', scenario: 'now',
    async check(page) {
      await page.evaluate(() => {
        const later = window.setTimeout;
        window.setTimeout = ((then: () => void, ms?: number) => later(then, ms === 45_000 ? 60 : ms)) as typeof window.setTimeout;
      });
      await page.locator('.head [data-tab=chores]').click();
      await page.locator('#rc0').click();
      await page.locator('[data-cl=go]').click();
      const late = page.locator('.cl-what[role=status]');
      await late.waitFor();
      assert.match(await late.textContent() ?? '', /^No reaction yet\s*Details$/);
      await page.locator('.toast.on', { hasText: 'hasn’t reacted yet' }).waitFor();
      await late.locator('button').click();
      assert.equal(await page.evaluate(() => window.events.length), 1);
      await page.evaluate(() => {
        const { card } = window.testCard(), { states } = card.hass;
        const id = Object.keys(states).find((one) => one.startsWith('vacuum.'))!;
        const status = Object.keys(states).find((one) => /robot_status$/.test(one));
        card.hass = { ...card.hass, states: { ...states, [id]: { ...states[id]!, state: 'cleaning' }, ...(status && { [status]: { ...states[status]!, state: 'sweeping' } }) } };
      });
      await late.waitFor({ state: 'detached' });
    },
  },
];

/** A finished load waits: a tap on the reminder may only mean that somebody wants to know more. */
const reminder = (scenario: string, chip: string): Behavior => ({
  name: 'a tap on the reminder of a finished load asks for a second one before it is gone for everybody', scenario,
  async check(page) {
    const button = page.locator(chip);
    const before = (await button.boundingBox())!;
    await button.click();
    assert.deepEqual(await calls(page), []);
    assert.equal(await button.getAttribute('aria-label'), 'Tap again: Mark emptied');
    // The press makes it smaller for a moment. A glow goes on without an end.
    await button.evaluate((el) => Promise.all(el.getAnimations().filter((one) => one.effect?.getTiming().iterations !== Infinity).map((one) => one.finished)));
    assert.deepEqual(await button.boundingBox(), before, 'it keeps its size, and so do the ones beside it');
    await button.click();
    assert.match((await calls(page))[0] ?? '', /^input_boolean\.turn_off /);
    assert.equal(await button.getAttribute('aria-label'), null);
  },
});
export const reminderOnGreeting = [reminder('hero-golden-fog', '.chips button[data-act=emptied]')];
export const reminderOnPanel = [reminder('home-day', '.chips [data-act=emptied]')];
