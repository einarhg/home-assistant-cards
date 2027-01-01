import assert from 'node:assert/strict';
import { leaveHolding } from './common.mts';
import type { Behavior } from './common.mts';

export const fancyCards: Behavior[] = [{
  name: 'a card that leaves the page while its volume is held still shows what plays when it is back', scenario: 'music-playing',
  async check(page) {
    await leaveHolding(page, '.pl-v', 'away');
    await page.evaluate(() => {
      const { card } = window.testCard(), { hass } = card;
      card.hass = { ...hass, states: Object.fromEntries(Object.entries(hass.states).map(([id, state]) =>
        [id, id.startsWith('media_player.') && state ? { ...state, attributes: { ...state.attributes, media_title: 'Another Song' } } : state])) };
    });
    await page.locator('.pl-t', { hasText: 'Another Song' }).first().waitFor();
  },
}, {
  name: 'a dial that leaves the page while it is held sets nothing when it is back', scenario: 'climate-now',
  async check(page) {
    await leaveHolding(page, '.hit', 'there');
    await page.waitForTimeout(700); // a target is sent after a moment
    assert.deepEqual(await page.evaluate(() => window.calls), []);
  },
}, {
  name: 'the list of all devices locks a door, asks twice before a switch, and leaves the rest to Home Assistant’s details', scenario: 'devices-townhouse',
  async check(page) {
    const room = (name: string) => page.locator('.dev-room', { has: page.locator('h3', { hasText: name }) });
    const calls = () => page.evaluate(() => window.calls.splice(0));
    await room('Garage').getByRole('button', { name: 'Lock' }).click();
    const power = room('Garage').getByRole('switch');
    await power.click();
    assert.deepEqual(await calls(), ['lock.lock {"entity_id":"lock.garage_side"}']);
    await power.click();
    assert.deepEqual(await calls(), ['switch.turn_off {"entity_id":"switch.car_charger"}']);
    await room('Garage').locator('select').selectOption('fast');
    assert.deepEqual(await calls(), ['select.select_option {"entity_id":"select.car_charger_mode","option":"fast"}']);
    await room('Kitchen').locator('.kv', { hasText: 'Dishwasher' }).getByRole('button', { name: 'More' }).click();
    assert.equal((await page.evaluate(() => window.events)).at(-1), 'more-info sensor.dishwasher_status');
  },
}, {
  name: 'the phone keeps a name on the icon-only vacuum command', scenario: 'vacuum-docked',
  async check(page) {
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.getByRole('button', { name: /Clean everywhere/ }).count(), 1);
  },
}, {
  name: 'reduced motion stops the rain', scenario: 'hero-day-rain', still: true,
  async check(page) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const moving = await page.locator('svg').first().evaluate((el) => el.getAnimations({ subtree: true }).length);
    assert.equal(moving, 0);
  },
}, {
  name: 'missing weather leaves no placeholder', scenario: 'hero-day-rain',
  async check(page) {
    await page.evaluate(() => window.changeHome({ 'home.weather': null, 'home.outside': null }));
    assert.equal(await page.locator('.temp').count(), 0);
  },
}, {
  name: 'a speaker ID cannot start the default vacuum', scenario: 'wrong-device',
  async check(page) {
    assert.match(await page.locator('.trouble').innerText(), /lounge-speaker/);
    assert.equal(await page.locator('[data-act=go]').count(), 0);
    assert.deepEqual(await page.evaluate(() => window.calls), []);
  },
}, {
  name: 'a robot that cleans faces where it drives, and its rows start over without a jump', scenario: 'vacuum-cleaning',
  async check(page) {
    const { wrong, ways, jump } = await page.evaluate(() => {
      const { root } = window.testCard();
      const [robot, ground] = ['.bot .b', '.bot .ground'].map((part) => window.testElement(root, part, SVGElement)) as [SVGElement, SVGElement];
      const animations = [robot, ground].flatMap((el) => el.getAnimations());
      const length = Number(animations[0]!.effect!.getComputedTiming().duration);
      const at = (time: number) => {
        for (const animation of animations) { animation.pause(); animation.currentTime = time; }
        const [{ a, b }, { e: x, f: y }] = [robot, ground].map((el) => new DOMMatrix(getComputedStyle(el).transform)) as [DOMMatrix, DOMMatrix];
        return { front: [b, -a], x, y };
      };
      const [wrong, ways] = [[] as number[], new Set<string>()];
      for (let time = 0; time < length - 50; time += 50) {
        const [now, next] = [at(time), at(time + 50)];
        const drives = [now.x - next.x, now.y - next.y]; // the floor goes the other way
        const far = Math.hypot(...drives);
        if (far < 0.2) continue;
        const [ahead, up] = drives.map((way) => way / far) as [number, number];
        ways.add([ahead, up].map(Math.round).join());
        if (ahead * now.front[0]! + up * now.front[1]! < 0.99) wrong.push(time);
      }
      const [first, last] = [at(0), at(length - 0.01)];
      // The floor's tiles are 16 wide.
      return { wrong, ways: [...ways].sort(), jump: Math.abs((first.x - last.x) % 16) + Math.abs((first.y - last.y) % 16) + Math.abs(first.front[0]! - last.front[0]!) };
    });
    assert.deepEqual(wrong, [], 'it slides sideways then');
    assert.deepEqual(ways, ['0,-1', '0,1', '1,0'], 'up, down, and over to the next row');
    assert.ok(jump < 0.1 || Math.abs(jump - 16) < 0.1, `it jumps by ${jump}`);
  },
}, {
  name: 'the ring of a thermostat dial is whole, inside its tile, and the glow behind the numbers stays faint', scenario: 'climate-mixed',
  async check(page) {
    const { clipped, outside, glow } = await page.evaluate(() => {
      const { root } = window.testCard();
      const cells = Array.from(root.querySelectorAll('.cell'));
      const halo = root.querySelector('.halo')!;
      const [pulse] = halo.getAnimations();
      const length = Number(pulse?.effect?.getComputedTiming().duration ?? 0);
      pulse?.pause();
      return {
        clipped: cells.filter((cell) => getComputedStyle(cell.querySelector('svg')!).overflow !== 'visible').length,
        outside: cells.filter((cell) => {
          const tile = cell.getBoundingClientRect();
          // Not by getBoundingClientRect: Chromium leaves the line's width out there, and Firefox adds four times as much.
          return Array.from(cell.querySelectorAll<SVGGraphicsElement>('svg path:not(.hit), svg .mk')).some((part) => {
            const { x, y, width } = part.getBBox();
            const { a: scale, e: left, f: top } = part.getScreenCTM()!;
            const line = parseFloat(getComputedStyle(part).strokeWidth) / 2;
            return left + scale * (x - line) < tile.left || left + scale * (x + width + line) > tile.right || top + scale * (y - line) < tile.top;
          });
        }).length,
        glow: Array.from({ length: 11 }, (_, i) => {
          if (pulse) pulse.currentTime = length * i / 11;
          return Number(getComputedStyle(halo).opacity);
        }),
      };
    });
    assert.equal(clipped, 0);
    assert.equal(outside, 0);
    assert.ok(Math.max(...glow) <= 0.3, `the glow covers the dial: ${Math.max(...glow)}`);
    assert.ok(new Set(glow).size > 1, 'the glow comes and goes');
  },
}, {
  name: 'a room without a sensor shows what its thermostat reads, and says why it has no history', scenario: 'heating',
  async check(page) {
    await page.evaluate(() => window.changeHome({ chart: null, 'rooms.living.temperature': null, 'rooms.living.humidity': null }));
    const row = page.locator('.room', { hasText: 'Living room' });
    assert.equal(await row.locator('b').textContent(), '22.4°');
    assert.equal(await row.locator('.plot').textContent(), 'No sensor');
    assert.match(await page.locator('.cr-now').textContent() ?? '', /^22\.4° now/);
    assert.match(await page.locator('.detail').textContent() ?? '', /this room has no sensor for it/);
    await page.locator('[data-a=raise]').click();
    assert.match(await row.textContent() ?? '', /Target 22\.5°/);
  },
}, {
  name: 'a target just tapped is still sent when the card leaves the page', scenario: 'heating',
  async check(page) {
    await page.locator('[data-a=raise]').click();
    await page.evaluate(() => window.testCard().card.remove());
    await page.waitForTimeout(500);
    const calls = await page.evaluate(() => window.calls);
    assert.equal(calls.length, 1);
    assert.match(calls[0]!, /^climate\.set_temperature /);
  },
}, {
  name: 'the heating chart draws the target as it was, and one set now at its end', scenario: 'heating',
  async check(page) {
    // Where the target's line is, in percent from the left and from the top.
    const steps = () => page.locator('.detail svg .aim').evaluate((line) => line.getAttribute('d')!.match(/[MHV][^MHV]+/g)!.map((step) => step[0] + step.slice(1).split(' ').map((n) => Math.round(Number(n))).join(' ')));
    const [begin, morning, up, ...rest] = await steps();
    assert.match(begin!, /^M0 /);
    assert.equal(morning, 'H42', 'ten hours of the day at 20°');
    assert.ok(Number(up!.slice(1)) < Number(begin!.split(' ')[1]) - 20, 'then higher');
    assert.ok(rest.every((step) => step.startsWith('H')) && rest.at(-1) === 'H100', rest.join());
    assert.deepEqual(await page.locator('.cr-key span').allTextContents(), ['Target', 'Heated for 7 h']);
    assert.equal(await page.locator('.detail .spell.heating').count(), 2);
    await page.locator('[data-a=lower]').click();
    const after = await steps();
    assert.deepEqual(after.slice(-3).map((step) => step.replace(/^V.*/, 'V')), ['H98', 'V', 'H100']);
    await page.locator('.room').nth(1).click();
    assert.equal((await steps()).filter((step) => step.startsWith('M')).length, 2, 'none while it was off');
    await page.locator('[data-v=humidity]').click();
    assert.equal(await page.locator('.aim,.spell').count(), 0, 'the thermostat has no say in the humidity');
  },
}, {
  name: 'a chart says what it was under the mouse, also when it is drawn again', scenario: 'heating',
  async check(page) {
    const plot = (await page.locator('.detail .day-in').boundingBox())!;
    const says = async (share: number) => {
      await page.mouse.move(plot.x + plot.width * share, plot.y + 40);
      return page.locator('.read').textContent();
    };
    assert.equal(await says(0.252), '20.6° 02:37Target 20.0°');
    assert.equal(await says(0.505), '22.0° 08:37Target 22.0° · Heating');
    await page.evaluate(() => {
      const { card } = window.testCard();
      card.hass = { ...card.hass, states: { ...card.hass.states, 'sensor.demo_heat_living': { state: '22.3' } } };
    });
    assert.match(await page.locator('.cr-now').textContent() ?? '', /^22\.3° now/);
    assert.equal(await page.locator('.read').textContent(), '22.0° 08:37Target 22.0° · Heating');
    const edges = await page.evaluate(() => {
      const { root } = window.testCard();
      const box = (selector: string) => root.querySelector(selector)!.getBoundingClientRect();
      return { chart: box('.detail .day-in'), read: box('.read') };
    });
    assert.ok(edges.read.left >= edges.chart.left && edges.read.right <= edges.chart.right);
    await page.mouse.move(plot.x + 40, plot.y - 60);
    assert.equal(await page.locator('.read,.read-at').count(), 0);
  },
}, {
  name: 'a month of heating goes by days, and says since when it knows the target', scenario: 'heating-month',
  async check(page) {
    assert.deepEqual((await page.locator('.day-x > *').allTextContents()).filter(Boolean), ['Mon 23', 'Mon 30', 'Mon 7', 'Mon 14', 'now']);
    assert.match(await page.locator('footer').textContent() ?? '', /^Averages of 4 h · /);
    assert.match(await page.locator('.detail svg .aim').first().getAttribute('d') ?? '', /^M6[67]/, 'ten of thirty days');
    assert.deepEqual(await page.locator('.cr-key span').allTextContents(), ['Target', 'Heating'], 'nobody knows for how long in all of the month');
    await page.locator('[data-v=day]').click();
    assert.deepEqual(await page.locator('.day-x > *').allTextContents(), ['21:00', '03:00', '09:00', '15:00', 'now']);
    assert.match(await page.locator('footer').textContent() ?? '', /^Averages of 15 min · /);
  },
}, {
  name: 'the heating chart has numbers and times, and a room opens its thermostat', scenario: 'heating',
  async check(page) {
    assert.deepEqual(await page.locator('.day-y span').allTextContents(), ['20°', '21°', '22°']);
    assert.deepEqual(await page.locator('.day-x > *').allTextContents(), ['21:00', '03:00', '09:00', '15:00', 'now']);
    await page.locator('[data-v=humidity]').click();
    assert.equal(await page.locator('.room b').first().textContent(), '39%');
    assert.equal(await page.locator('[data-v=valve]').count(), 0, 'no radiator in this home says how far it is open');
    await page.locator('.room').nth(1).click();
    assert.equal(await page.locator('.cr-name').textContent(), 'Bathroom');
    await page.locator('.cr-name').click();
    assert.deepEqual(await page.evaluate(() => window.events), ['more-info climate.demo_bathroom_thermostat']);
    await page.evaluate(() => window.changeHome({ 'rooms.living.valve': 'sensor.demo_valve' }));
    await page.evaluate(() => {
      const { card } = window.testCard();
      card.hass = { ...card.hass, states: { ...card.hass.states, 'sensor.demo_valve': { state: '35' } } };
    });
    assert.match(await page.locator('.cr-do').textContent() ?? '', /35% open/);
    await page.locator('[data-v=valve]').click();
    assert.equal(await page.locator('.room b').first().textContent(), '35%');
    assert.deepEqual(await page.evaluate(() => window.calls), []);
  },
}];
