// What people see who made the text on their phone larger, or everything on it: words stay whole and apart.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { largerText, setState, SMOKE } from './common.mts';
import type { Behavior } from './common.mts';

/** An unfolded phone in portrait whose owner made everything larger: nearly square, and narrower than 600 pixels. */
const UNFOLDED = { width: 598, height: 719 };

/** Which of these things that show lie on each other, by ID. */
const collisionsNow = (page: Page) => page.evaluate(() => {
  const { root } = window.testCard();
  const shown = Array.from(root.querySelectorAll('.rchip,.over>.bd:not(.bad,.warn)'), (el) => ({ el, box: el.getBoundingClientRect() }))
    .filter(({ el, box }) => box.width && getComputedStyle(el).opacity !== '0');
  return shown.flatMap(({ el, box }, i) => shown.slice(i + 1).filter(({ box: other }) =>
    Math.min(box.right, other.right) - Math.max(box.left, other.left) > 1.5 && Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top) > 1.5)
    .map(({ el: other }) => `${el.id} ${other.id}`));
});

/** The same once the plan has its final size. */
async function collisions(page: Page) {
  let found = await collisionsNow(page);
  for (let i = 0; found.length && i < 20; i++) {
    await page.waitForTimeout(50);
    found = await collisionsNow(page);
  }
  return found;
}

/** Which labels aren't whole in their own rooms, or have letters too small to read, by what they say. */
const outOfRoom = (page: Page) => page.evaluate(() => {
  const { root } = window.testCard();
  return Array.from(root.querySelectorAll<HTMLElement>('.rchip')).filter((el) => el.offsetWidth).filter((el) => {
    const floor = root.querySelector<SVGPolygonElement>(`#fl-${el.dataset.room}`)!;
    const toPlan = floor.getScreenCTM()!.inverse();
    const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
    const line = Array.from(el.querySelectorAll<HTMLElement>('.n,.v')).find((one) => one.offsetWidth)!;
    const scale = Math.max(width, height) / Math.max(el.offsetWidth, el.offsetHeight);
    return [[left, top], [right, top], [right, bottom], [left, bottom]].some(([x, y]) => !floor.isPointInFill(new DOMPoint(x, y).matrixTransform(toPlan)))
      || parseFloat(getComputedStyle(line).fontSize) * scale < 10.9 || line.scrollWidth > line.offsetWidth + 1;
  }).map((el) => el.textContent);
});

const has = (page: Page, ...layouts: string[]) => page.waitForFunction((names) => {
  const { card } = window.testCard();
  return names.every((name) => card.classList.contains(name));
}, layouts, { timeout: 3000 });

export const largerTextOnMap: Behavior[] = [{
  name: 'the buttons under the plan share a row, and their icons keep their shape', scenario: 'phone',
  async check(page) {
    for (const width of [360, 390, UNFOLDED.width]) {
      await page.setViewportSize({ width, height: 844 });
      const boxes = (selector: string) => page.locator(selector).evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
      const rows = new Set((await boxes('#rc-act button')).map(({ y }) => y));
      assert.ok(rows.size <= (width < 400 ? 2 : 1), `${rows.size} rows at ${width}`);
      for (const icon of await boxes('#rc-act ha-icon')) assert.equal(icon.width, icon.height);
    }
  },
}, {
  name: 'on an unfolded phone with larger text the plan is large, and its labels and badges are clear of each other', scenario: 'now',
  async check(page) {
    await page.setViewportSize(UNFOLDED);
    await largerText(page, 1.5);
    await has(page, 'medium', 'stacked', 'narrow');
    const { width, height } = (await page.locator('#plan').boundingBox())!;
    assert.ok(width > height && width > 0.7 * UNFOLDED.width, `${width} × ${height}`);
    for (const tab of ['home', 'climate', 'chores']) {
      await page.locator(`.low [data-tab=${tab}]`).click({ timeout: 3000 });
      assert.deepEqual(await collisions(page), [], tab);
    }
  },
}, {
  name: 'a crowded home on that phone has a plan as large as the screen allows, with whole names and nothing under them', scenario: 'crowded',
  async check(page) {
    await page.setViewportSize(UNFOLDED);
    await largerText(page, 1.5);
    await has(page, 'stacked', 'narrow');
    const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
    const [plan, panel, bar] = [await box('#plan'), await box('#rail'), await box('.low')];
    assert.ok(plan.width > 0.8 * UNFOLDED.width, `${plan.width} wide`);
    assert.ok(plan.y + plan.height <= panel.y && panel.y + 30 <= bar.y, 'the panel starts below the plan, and its edge shows');
    for (const tab of ['home', 'lights', 'climate']) {
      await page.locator(`.low [data-tab=${tab}]`).click({ timeout: 3000 });
      assert.deepEqual(await collisions(page), [], tab);
    }
    await page.locator('.low [data-tab=home]').click({ timeout: 3000 });
    const readings = await page.locator('.rchip .v').evaluateAll((all) => all.filter((el) => (el as HTMLElement).offsetWidth).length);
    assert.equal(readings, 0, 'no label has a reading when most have no room for one');
    const floors = await box('.floors');
    assert.ok(floors.y >= plan.y + plan.height && floors.y + floors.height <= panel.y, 'the floors’ buttons are between the two');
    // A tap on the panel's edge slides it up, and another one back.
    const tapEdge = async () => {
      const { x, y, width } = await box('#rail');
      // The page says itself when it has scrolled there. On a busy computer it also stands still on the way.
      const arrived = page.evaluate(() => new Promise<void>((done, fail) => {
        window.testCard().root.getElementById('root')!.addEventListener('scrollend', () => done(), { once: true });
        setTimeout(() => fail(new Error('the panel did not move')), 5000);
      }));
      await page.evaluate(() => undefined); // now it listens
      await page.mouse.click(x + width - 40, y + 20);
      await arrived;
      return (await box('#rail')).y;
    };
    const up = await tapEdge();
    assert.ok(up < panel.y - 100 && up >= (await box('.head')).y + (await box('.head')).height - 1, `from ${panel.y} to ${up}, below the top bar`);
    assert.ok(Math.abs(await tapEdge() - panel.y) < 1, 'and back');
    // On a shorter screen they are beside the plan. With names too long for that they would cost it too much, and are on the panel.
    // They stay there with another floor.
    await page.evaluate(() => document.documentElement.style.setProperty('--header-height', '56px'));
    await page.setViewportSize({ width: UNFOLDED.width, height: 565 });
    await page.locator('.stage > .floors.column').waitFor({ timeout: 3000 });
    await page.evaluate(() => window.changeHome({ 'plan.floors.0.name': 'Erdgeschoss mit Wintergarten' }));
    const onPanel = () => page.waitForFunction(() => {
      const { root } = window.testCard();
      const top = (one: string) => root.querySelector(one)!.getBoundingClientRect().top;
      return top('.floors') >= top('#rail') && top('.floors') < top('.low');
    }, undefined, { timeout: 3000 });
    await onPanel();
    await page.locator('.floors [data-floor=loft]').click({ timeout: 3000 });
    await page.locator('.rchip', { hasText: 'Speicher' }).waitFor({ timeout: 3000 });
    await onPanel();
  },
}, {
  name: 'folded, its plan goes from edge to edge, with its names whole and only the badges that say something', scenario: 'crowded',
  async check(page) {
    const size = { width: 326, height: 836 };
    await page.evaluate(() => document.documentElement.style.setProperty('--header-height', '88px'));
    await page.setViewportSize(size);
    await largerText(page, 1.5);
    await has(page, 'isport', 'narrow');
    await page.waitForFunction((width) => Math.abs(window.testCard().root.getElementById('plan')!.offsetWidth - width) < 1, size.width, { timeout: 3000 });
    const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
    const [plan, floors, button, bar] = [await box('#plan'), await box('.floors'), await box('#rc-act button'), await box('.low')];
    assert.ok(floors.y >= plan.y + plan.height && floors.y + floors.height <= button.y, 'the floors’ buttons are under the plan');
    assert.ok(button.y + button.height <= bar.y, 'the first buttons of the home show');
    assert.deepEqual(await collisions(page), []);
    const outside = await page.locator('.rchip').evaluateAll((all) => all.filter((el) => {
      const { left, right } = el.getBoundingClientRect();
      return left < 0 || right > innerWidth;
    }).map((el) => el.textContent));
    assert.deepEqual(outside, []);

    const badges = () => page.locator('.over>:is(.bd,.spk)').evaluateAll((all) => all.filter((el) => (el as HTMLElement).offsetWidth).map(({ id }) => id).sort());
    assert.deepEqual(await badges(), ['bd-front-lock', 'bd-hot-tub', 'spk-lounge-speaker']);
    await setState(page, SMOKE, 'on');
    await setState(page, 'lock.demo_front', 'locked');
    assert.deepEqual(await badges(), ['bd-hot-tub', 'bd-smoke', 'spk-lounge-speaker'], 'as soon as there is something to say');
    await setState(page, SMOKE, 'off');
    // The others are in their rooms.
    await page.locator('.rchip', { hasText: 'Wohnzimmer' }).click({ timeout: 3000 });
    assert.match((await page.locator('#sheet .sec', { hasText: 'Detectors' }).textContent())!, /No smoke detected/);
    await page.locator('.low [data-tab=chores]').click({ timeout: 3000 });
    assert.ok((await badges()).includes('bd-washer'), 'Chores shows what it is about');
  },
}, ...[1.15, 1.5, 2].flatMap((scale): Behavior[] => [{
  name: `on that phone, folded or not, every label is in its own room on every tab, with letters that can be read: text × ${scale}`, scenario: 'crowded',
  async check(page) {
    for (const [size, layout] of [[{ width: 326, height: 836 }, 'isport'], [UNFOLDED, 'stacked']] as const) {
      await page.setViewportSize(size);
      if (layout === 'isport') await largerText(page, scale);
      await has(page, layout, 'narrow');
      // Unfolded, letters that are only a little larger just have room for their boxes.
      const cramped = layout === 'isport' || scale > 1.2;
      for (const tab of ['home', 'lights', 'climate', 'chores']) {
        await page.locator(`.low [data-tab=${tab}]`).click({ timeout: 3000 });
        if (cramped) await page.locator('.over.cramped').waitFor({ timeout: 3000 });
        if (cramped) assert.deepEqual([await outOfRoom(page), await collisions(page)], [[], []], `${layout}, ${tab}`);
        // With their boxes all badges are there as well, and two that stand on each other may have nowhere to go.
        else assert.deepEqual((await collisions(page)).filter((pair) => /^rc\d+ rc/.test(pair)), [], `${layout}, ${tab}`);
      }
      assert.deepEqual(await tooWide(page, '.low button'), [], 'the tabs along the bottom edge are whole');
      // A room picked for the robot is marked, and its name stays where it was. With a box it gets a check mark.
      const room = page.locator('.rchip', { hasText: 'Wohnzimmer' });
      const before = await room.boundingBox();
      await room.click({ timeout: 3000 });
      await page.locator('.rchip.chosen', { hasText: 'Wohnzimmer' }).waitFor({ timeout: 3000 });
      if (cramped) {
        const after = await room.boundingBox();
        assert.ok(before && after, 'the room label remains visible');
        assert.deepEqual({ width: after.width, height: after.height }, { width: before.width, height: before.height });
        // Sticky layout and scroll positions can differ by a fraction of a CSS pixel between browsers.
        assert.ok(Math.abs(after.x - before.x) < 0.5 && Math.abs(after.y - before.y) < 0.5,
          `the selected label stays in place: ${JSON.stringify({ before, after })}`);
      }
      await room.click({ timeout: 3000 });
    }
  },
}, {
  name: `the button and the bars for all rooms, and a room’s title, are whole on that phone: text × ${scale}`, scenario: 'crowded',
  async check(page) {
    await page.setViewportSize({ width: 326, height: 836 });
    for (const text of [1, scale]) {
      if (text > 1) await largerText(page, text);
      await has(page, 'isport');
      await page.locator('.low [data-tab=lights]').click({ timeout: 3000 });
      assert.deepEqual(await tooWide(page, '#lights-all :is(b,small)'), [], `the button, text × ${text}`);
      assert.equal(await page.locator('#lights-all .mix').evaluate((el) => (el as HTMLElement).offsetWidth > 0), text === 1);
      await page.locator('#lights-all [data-overlay]').click({ timeout: 3000 });
      const bar = page.locator('.over-lights .tiles .lvb').first();
      await bar.waitFor({ timeout: 3000 });
      const cut = await bar.evaluate((el) => {
        const { top, bottom } = el.getBoundingClientRect();
        return Array.from(el.querySelectorAll('.lvb-n,.lvb-v,.lvb-b'), (part) => part.getBoundingClientRect()).some((part) => part.top < top || part.bottom > bottom);
      });
      assert.equal(cut, false, `a bar, text × ${text}`);
      await page.locator('#lights-all [data-overlay]').click({ timeout: 3000 });
    }
    await page.locator('.low [data-tab=home]').click({ timeout: 3000 });
    await page.locator('.rchip', { hasText: 'Kinderzimmer' }).click({ timeout: 3000 });
    const lines = await page.locator('#sheet .ttl>span').evaluate((name) => Array.from(name.childNodes).filter((part) => part.nodeType === Node.TEXT_NODE).map((part) => {
      const words = document.createRange();
      words.selectNodeContents(part);
      return words.getClientRects().length;
    }));
    assert.deepEqual(lines, [1, 1], 'no part of the name goes on in another line');
    // Unfolded a tile of Climate gives up the target and the end of a long name, but not the reading.
    await page.setViewportSize(UNFOLDED);
    await has(page, 'stacked');
    await page.locator('.low [data-tab=climate]').click({ timeout: 3000 });
    await page.locator('#climate-all [data-overlay]').click({ timeout: 3000 });
    await page.locator('.over-climate .rd').first().waitFor({ timeout: 3000 });
    const beyond = await page.locator('.over-climate .rd').evaluateAll((all) => all.filter((tile) => {
      // It may still be growing.
      const { right, width } = tile.getBoundingClientRect(), grown = width / (tile as HTMLElement).offsetWidth;
      return right - tile.querySelector('.rd-v')!.getBoundingClientRect().right < 8 * grown;
    }).map((tile) => tile.textContent));
    assert.deepEqual(beyond, []);
  },
}]), {
  name: 'a room has its speakers, which go on or pause there', scenario: 'crowded',
  async check(page) {
    await page.locator('.rchip', { hasText: 'Esszimmer' }).click({ timeout: 3000 });
    const music = page.locator('#sheet .sec', { hasText: 'Music' });
    assert.match((await music.textContent())!, /Lounge · Play That Funky Music/);
    await page.evaluate(() => window.calls.splice(0));
    await music.locator('[data-act=spk]').click({ timeout: 3000 });
    assert.deepEqual(await page.evaluate(() => window.calls.splice(0)), ['media_player.media_play_pause {"entity_id":"media_player.demo_lounge_audio"}']);
    await setState(page, 'media_player.demo_lounge_audio', 'unavailable');
    assert.match((await music.textContent())!, /Lounge · Offline/);
    assert.equal(await music.locator('[data-act=spk]').count(), 0);
  },
}, {
  name: 'where two lines don’t fit, a label keeps the name, or in Climate the reading, and has both again with room', scenario: 'now',
  async check(page) {
    const lines = () => page.evaluate(() => Array.from(window.testCard().root.querySelectorAll<HTMLElement>('.rchip'), (chip) =>
      ['.n', '.v'].filter((line) => chip.querySelector<HTMLElement>(line)!.offsetWidth).join('')));
    const before = await lines();
    await page.setViewportSize({ width: 390, height: 844 });
    await largerText(page, 1.5);
    await has(page, 'isport');
    const home = await lines();
    assert.ok(home.filter((l) => l === '.n').length > before.filter((l) => l === '.n').length);
    assert.ok(home.every((l) => l.startsWith('.n')), 'every room has its name');
    await page.locator('.low [data-tab=climate]').click({ timeout: 3000 });
    assert.ok((await lines()).includes('.v'));
    await page.locator('.low [data-tab=home]').click({ timeout: 3000 });
    await page.setViewportSize({ width: 1400, height: 1300 });
    await page.waitForFunction(() => !window.testCard().card.classList.contains('isport'), undefined, { timeout: 3000 });
    assert.deepEqual(await lines(), before);
  },
}, {
  name: 'larger text makes the top bar no higher, though its words are a little larger', scenario: 'now',
  async check(page) {
    const bar = () => page.evaluate(() => {
      const { root } = window.testCard();
      const letters = (id: string) => parseFloat(getComputedStyle(root.getElementById(id)!).fontSize);
      return { height: root.querySelector<HTMLElement>('.head')!.offsetHeight, time: letters('time'), headline: letters('sum1') };
    });
    await page.setViewportSize(UNFOLDED);
    await has(page, 'stacked');
    const usual = await bar();
    await largerText(page, 1.5);
    await page.waitForFunction(() => window.testCard().card.style.getPropertyValue('--text') === '1.5', undefined, { timeout: 3000 });
    const larger = await bar();
    assert.ok(larger.height <= usual.height, `${larger.height} instead of ${usual.height}`);
    assert.ok(Math.abs(larger.time - usual.time) < 0.5);
    assert.ok(Math.abs(larger.headline / usual.headline - 1.2) < 0.02);
  },
}, {
  name: 'larger text puts the panel below the plan, where it has room', scenario: 'now',
  async check(page) {
    await page.setViewportSize({ width: 884, height: 752 });
    await page.waitForFunction(() => window.testCard().card.matches('.medium:not(.stacked)'), undefined, { timeout: 3000 });
    await largerText(page, 1.5);
    await has(page, 'stacked', 'narrow');
  },
}, {
  name: 'the times below a room’s day are clear of each other and of “now”, on a 12-hour clock too', scenario: 'phone-climate',
  async check(page) {
    const profile = async (language: string, time_format: string) => {
      await page.evaluate((locale) => {
        const { card } = window.testCard();
        card.hass = { ...card.hass, locale };
      }, { language, time_format });
      // Not by AM: a browser that knows Icelandic writes f.h.
      await page.locator('.day-x > :first-child', { hasText: time_format === '12' ? /^5:00./ : /^05:00$/ }).first().waitFor({ timeout: 3000 });
    };
    const show = async (width: number, height: number) => {
      await page.setViewportSize({ width, height });
      await page.waitForFunction((phone) => window.testCard().card.classList.contains('isport') === phone, width < 600, { timeout: 3000 });
    };
    await page.setViewportSize(UNFOLDED);
    await has(page, 'stacked');
    assert.deepEqual((await timesShown(page)).map(({ text }) => text), ['05:00', '11:00', '17:00', '23:00', 'now'], 'with room, all of them show');
    for (const scale of [1, 1.5]) {
      if (scale > 1) await largerText(page, scale);
      for (const [width, height] of [[1280, 800], [390, 844], [326, 836]] as const) {
        await show(width, height);
        for (const language of ['en', 'is']) for (const clock of ['24', '12']) {
          await profile(language, clock);
          const times = await timesShown(page);
          const where = `${width} × ${height}, text × ${scale}, ${language}, ${clock} hours: ${times.map(({ text }) => text).join(' ')}`;
          assert.ok(times.length > 1 && times.every(({ left }, i) => !i || left - times[i - 1]!.right >= 4), where);
        }
      }
    }
  },
}];

/** The times below the day of the open room that show, and "now", from left to right. */
const timesShown = (page: Page) => page.locator('.day-x').first().evaluate((row) => Array.from(row.children, (el) => {
  const words = document.createRange();
  words.selectNodeContents(el);
  const { left, right, top } = words.getBoundingClientRect();
  return { text: el.textContent, left, right, shows: right > left && top < row.getBoundingClientRect().bottom - 1 };
}).filter(({ shows }) => shows));

/** Text that is wider than the element it is in, or than the screen. */
const tooWide = (page: Page, selector: string) => page.locator(selector).evaluateAll((all) => all.filter((el) => {
  const { left, right } = el.getBoundingClientRect();
  return el.scrollWidth > el.clientWidth + 1 || left < 0 || right > innerWidth;
}).map((el) => el.textContent));

export const largerTextOnRobot: Behavior[] = [{
  name: 'with larger text the choices of the robot are whole', scenario: 'settings',
  async check(page) {
    for (const width of [360, UNFOLDED.width]) {
      await page.setViewportSize({ width, height: UNFOLDED.height });
      if (width === 360) await largerText(page, 1.5);
      assert.deepEqual(await tooWide(page, '.setn,.pick button,.btn'), [], String(width));
    }
  },
}];

export const largerTextOnHealth: Behavior[] = [{
  name: 'the filters of Home health fill their rows, with larger text too', scenario: 'health',
  async check(page) {
    const rows = () => page.locator('nav').evaluate((nav) => {
      const end = nav.getBoundingClientRect().right;
      const rights = new Map<number, number>();
      for (const { top, right } of Array.from(nav.children, (button) => button.getBoundingClientRect())) rights.set(top, Math.max(rights.get(top) ?? 0, right));
      return [...rights.values()].map((right) => Math.abs(Math.round(end - right)));
    });
    await page.setViewportSize(UNFOLDED);
    assert.deepEqual(await rows(), [0]);
    await largerText(page, 1.5);
    assert.deepEqual(await rows(), [0]);
    await page.setViewportSize({ width: 360, height: 740 });
    assert.equal(await page.locator('nav button').count(), 2, 'only populated groups');
    assert.deepEqual(await rows(), [0]);
    assert.deepEqual(await tooWide(page, 'nav button'), []);
  },
}];
