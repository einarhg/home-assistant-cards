// The weather behind the plan of the Home Map, and what the home throws on what is around it. How it looks is in pictures, so these
// checks look at what is painted, when, and how it moves.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { Behavior } from './common.mts';

/** Changes entities: a state, and attributes beside the ones they have. */
const change = (page: Page, changes: Record<string, [state: string, attributes?: Record<string, unknown>]>) => page.evaluate(async (changes) => {
  const { card } = window.testCard();
  const states = { ...card.hass.states };
  const now = new Date().toISOString();
  for (const [id, [state, attributes]] of Object.entries(changes)) {
    states[id] = { ...states[id], state, attributes: { ...states[id]?.attributes, ...attributes }, last_changed: now, last_updated: now };
  }
  card.hass = { ...card.hass, states };
  await new Promise((done) => { setTimeout(done, 60); });
}, changes);
const WEATHER = 'weather.demo_forecast_home';

/** What falls, from the furthest layer: how fast in pixels a second, how far from straight down in degrees, and whether anything is painted. */
const falling = (page: Page) => page.evaluate(() => {
  const { root } = window.testCard();
  return Array.from(root.querySelectorAll<HTMLCanvasElement>('.layer-fall canvas'), (canvas) => {
    const [animation] = canvas.getAnimations().filter((one) => one instanceof CSSAnimation);
    const { duration } = animation!.effect!.getComputedTiming();
    const place = (which: string) => new DOMMatrix(canvas.style.getPropertyValue(which));
    const [from, to] = [place('--from'), place('--to')];
    const [right, down] = [to.e - from.e, to.f - from.f];
    const painted = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, Math.min(600, canvas.height)).data.some((v, i) => i % 4 === 3 && v > 40);
    return { pace: Math.hypot(right, down) / (Number(duration) / 1000), aside: (Math.atan2(right, down) * 180) / Math.PI, painted };
  });
});

/** The elements that are painted now. Those that fade out don't count. */
const layers = () => {
  const { root } = window.testCard();
  return ['sky', 'stars', 'clouds', 'ahead', 'fall', 'flash'].map((name) => root.querySelector(`.layer-${name}`)!.firstElementChild);
};
declare global { interface Window { kept: ReturnType<typeof layers> } }

/** The same choices work on a page without a plan, including when the weather changes while it is open. */
export const pageWeather = (scenario: string): Behavior => ({
  name: 'abstract and subtle weather respond to rain, and switching to ribbons releases the weather even without a weather entity',
  scenario,
  async check(page) {
    await page.evaluate(() => window.changeHome({ 'home.background_style': 'abstract' }));
    const sky = page.locator('.weather-sky');
    await sky.locator('.layer-sky div').first().waitFor({ state: 'attached' });
    await change(page, { [WEATHER]: ['rainy'] });
    const rain = sky.locator('.layer-fall canvas:not(.leaving)');
    assert.equal(await rain.count(), 2);
    const light = sky.locator('.layer-sky div').first();
    const before = await light.getAttribute('style');
    await page.evaluate(() => window.changeHome({ 'home.background_style': 'subtle' }));
    assert.notEqual(await light.getAttribute('style'), before);
    assert.match(await light.getAttribute('style') ?? '', /radial-gradient/);
    assert.equal(await sky.locator('.layer-clouds canvas.gliding').count(), 1);
    assert.equal(await rain.count(), 2);
    const old = await rain.first().elementHandle();
    await page.evaluate(() => window.changeHome({ 'home.background_style': 'ribbons', 'home.weather': null }));
    assert.equal(await sky.count(), 0);
    assert.equal(await page.locator('svg.ribbons[aria-hidden=true]').count(), 1);
    await page.waitForFunction((canvas) => !(canvas as HTMLCanvasElement).width, old);
    await page.evaluate(() => window.changeHome({ 'home.background_style': 'abstract' }));
    assert.equal(await sky.locator('.layer-fall canvas,.layer-clouds canvas').count(), 0);
    assert.equal(await sky.locator('.layer-sky div').count(), 1);
    await page.evaluate(() => window.changeHome({ 'home.background_style': null }));
    assert.equal(await page.locator('.weather-sky,svg.ribbons').count(), 0);
    assert.equal(await page.locator('.bg').count(), 1);
  },
});

export const mapSky: Behavior[] = [
  {
    name: 'subtle weather carries thin clouds and snow with the wind and keeps storms free of flashes', scenario: 'weather-snowing-wind',
    moves: true,
    async check(page) {
      await change(page, { [WEATHER]: ['sunny', { cloud_coverage: 0 }] });
      await page.evaluate(() => window.changeHome({ 'home.background_style': 'subtle' }));
      const sky = page.locator('#bg');
      await sky.locator('.layer-sky div').first().waitFor({ state: 'attached' });
      assert.equal(await sky.locator('.layer-clouds canvas,.layer-fall canvas').count(), 0);
      await change(page, { [WEATHER]: ['snowy', { wind_speed: 5, wind_speed_unit: 'm/s', wind_bearing: 270 }] });
      const flakes = await falling(page);
      assert.equal(flakes.length, 3);
      assert.ok(flakes.every(({ painted, aside }) => painted && aside > 0));
      const cloud = sky.locator('.layer-clouds canvas.gliding');
      assert.ok(await cloud.evaluate((el) => {
        const canvas = el as HTMLCanvasElement;
        const at = (key: string) => new DOMMatrix(canvas.style.getPropertyValue(key)).e;
        return at('--to') > at('--from') && canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.some((v) => v > 0);
      }));
      await change(page, { [WEATHER]: ['lightning-rainy'] });
      assert.equal(await sky.locator('.layer-fall canvas:not(.leaving)').count(), 2);
      assert.equal(await sky.locator('.lightning').count(), 0);
    },
  },
  {
    name: 'abstract weather keeps the incoming front, wind and mixed precipitation, and stands still on request', scenario: 'weather-snow-ahead',
    moves: true, still: true,
    async check(page) {
      await page.evaluate(async () => {
        const { card } = window.testCard();
        const { connection } = card.hass;
        await window.changeHome({ 'home.background_style': 'abstract' });
        card.hass = { ...card.hass, connection: { ...connection } }; // one with the forecast, and newer than the last
      });
      await page.locator('.layer-ahead canvas').first().waitFor({ state: 'attached' });
      await change(page, { [WEATHER]: ['snowy-rainy', { wind_speed: 12, wind_speed_unit: 'm/s', wind_bearing: 270 }] });
      const marks = await falling(page);
      assert.equal(marks.length, 5);
      assert.ok(marks.every(({ painted, aside }) => painted && aside > 0));
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.waitForFunction(() => !window.testCard().root.querySelector('#bg')!.getAnimations({ subtree: true }).length);
      assert.equal(await page.locator('.layer-ahead canvas').count(), 0);
      assert.equal(await page.locator('.layer-fall canvas').count(), 5);
    },
  },
  {
    name: 'snow sinks in a calm and races sideways in a storm, as soon as the wind says so', scenario: 'weather-snowing-wind', moves: true,
    async check(page) {
      await change(page, { [WEATHER]: ['snowy', { wind_speed: 1, wind_bearing: 270 }] });
      const calm = (await falling(page)).slice(0, 3);
      await change(page, { [WEATHER]: ['snowy', { wind_speed: 24 }] });
      const storm = (await falling(page)).slice(0, 4); // with a veil of blown snow
      assert.ok([...calm, ...storm].every(({ painted }) => painted), 'all of it is painted');
      assert.ok(calm.every(({ aside }) => Math.abs(aside) < 25), JSON.stringify(calm));
      assert.ok(storm.every(({ aside }) => aside > 70), JSON.stringify(storm));
      assert.ok(Math.min(...storm.map(({ pace }) => pace)) > 3 * Math.max(...calm.map(({ pace }) => pace)), JSON.stringify({ calm, storm }));
    },
  },
  {
    name: 'rain in a storm is faster and steeper too, and stops with the rain', scenario: 'weather-rain', moves: true,
    async check(page) {
      await change(page, { [WEATHER]: ['rainy', { wind_speed: 2, wind_bearing: 90 }] });
      const [calm] = await falling(page);
      await change(page, { [WEATHER]: ['pouring', { wind_speed: 90, wind_speed_unit: 'km/h' }] });
      const storm = (await falling(page))[1]!;
      assert.ok(storm.pace > 1.7 * calm!.pace && storm.aside < -65 && Math.abs(calm!.aside) < 25, JSON.stringify({ calm, storm }));
      // Pictures as large as the page pile up when the browser is left to free them: it took more than a gigabyte
      const old = await page.evaluateHandle(() => window.testElement(window.testCard().root, '.layer-fall canvas', HTMLCanvasElement));
      await change(page, { [WEATHER]: ['cloudy'] });
      await page.waitForFunction(() => !window.testCard().root.querySelector('.layer-fall canvas'));
      await page.waitForFunction((canvas) => !(canvas.width * canvas.height), old); // and its memory is free
    },
  },
  {
    name: 'all of it moves in steps, together, 30 times a second at most', scenario: 'weather-snowing-wind', moves: true,
    async check(page) {
      const found = await page.evaluate(() => {
        const { root } = window.testCard();
        return root.querySelector('#bg')!.getAnimations({ subtree: true }).filter((one) => one instanceof CSSAnimation).map((animation) => {
          const { duration, easing } = animation.effect!.getTiming();
          return { start: animation.startTime, seconds: Number(duration) / 1000 / Number(/^steps\((\d+)/.exec(String(animation.effect!.getComputedTiming().easing ?? easing))?.[1]) };
        });
      });
      const timing = await page.evaluate(() => Array.from(window.testCard().root.querySelectorAll('#bg canvas.gliding'), (canvas) => {
        const { animationTimingFunction: how, animationDuration: long } = getComputedStyle(canvas);
        return parseFloat(long) / Number(/steps\((\d+)/.exec(how)?.[1]);
      }));
      assert.ok(found.length >= 4 && found.every(({ start }) => start === 0), JSON.stringify(found));
      for (const step of timing) assert.ok(Math.abs(step * 30 - Math.round(step * 30)) < 0.01 && step > 0.033, `a step of ${step} s`);
    },
  },
  {
    name: 'nothing is painted again when what it shows is the same', scenario: 'weather-snowing-wind',
    async check(page) {
      await page.evaluate(`window.kept = (${layers})()`);
      const same = () => page.evaluate(`(${layers})().map((one, n) => one === window.kept[n])`);
      await change(page, { [WEATHER]: ['snowy', { temperature: -3, humidity: 60 }], 'sensor.demo_living_room_air_temperature': ['23.1'] });
      assert.deepEqual(await same(), [true, true, true, true, true, true]);
      await change(page, { [WEATHER]: ['snowy', { wind_speed: 15 }] });
      assert.deepEqual(await same(), [true, true, false, true, false, true], 'the wind drives the clouds and the snow');
    },
  },
  {
    name: 'who asks for less movement has the same weather, and it stands still', scenario: 'weather-snowing-wind', still: true,
    async check(page) {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      assert.deepEqual(await page.evaluate(() => {
        const { root } = window.testCard();
        const canvas = root.querySelector('.layer-fall canvas')!;
        return [root.querySelector('#bg')!.getAnimations({ subtree: true }).length, getComputedStyle(canvas).transform !== 'none'];
      }), [0, true]);
    },
  },
  {
    name: 'the weather stays out of the rooms, and a balcony is open to it', scenario: 'weather-snowing-wind',
    async check(page) {
      const { solid, indoors, alpha } = await page.evaluate(() => {
        const { root } = window.testCard();
        const { rooms } = (window.testCard().card as unknown as { floor: { rooms: { outdoor: boolean; outline: number[][] }[] } }).floor;
        const polygons = Array.from(root.querySelectorAll('.map .solid'));
        return {
          solid: polygons.map((one) => one.getAttribute('points')), indoors: rooms.filter(({ outdoor }) => !outdoor).map(({ outline }) => outline.map((p) => p.join(',')).join(' ')),
          alpha: Number(/^rgba.*, ([\d.]+)\)$/.exec(getComputedStyle(polygons[0]!).fill)?.[1] ?? 1),
        };
      });
      assert.deepEqual(solid, indoors);
      assert.ok(indoors.length > 3 && alpha >= 0.9, `the floors are ${alpha}`);
    },
  },
  {
    name: 'the shadow around the home makes no screen scroll sideways', scenario: 'evening',
    async check(page) {
      for (const [width, height, layout] of [
        [1400, 900, ':not(.medium,.compact)'], [326, 836, '.isport'], [860, 411, '.compact:not(.isport)'], [598, 719, '.stacked.narrow'], [411, 860, '.isport'], [800, 700, '.medium:not(.stacked)'],
      ] as const) {
        await page.setViewportSize({ width, height });
        await page.waitForFunction(([width, layout]) => window.testCard().card.clientWidth === width && window.testCard().card.matches(layout), [width, layout] as const, { timeout: 5000 });
        await page.waitForTimeout(150); // the plan may turn, and is painted anew then
        const found = await page.evaluate(() => {
          const { root, card } = window.testCard();
          const picture = root.querySelector('.ground.front')!.getBoundingClientRect(), plan = root.getElementById('plan')!.getBoundingClientRect();
          return {
            aside: root.getElementById('root')!.scrollWidth - root.getElementById('root')!.clientWidth, card: card.className,
            middle: [picture.x + picture.width / 2 - plan.x - plan.width / 2, picture.y + picture.height / 2 - plan.y - plan.height / 2].map((v) => Math.abs(v) < 6),
          };
        });
        assert.deepEqual({ aside: found.aside, middle: found.middle }, { aside: 0, middle: [true, true] }, `${width} × ${height}, ${found.card}`);
      }
    },
  },
  {
    name: 'switching lamps does not paint light on the sky beyond the floor plan', scenario: 'evening',
    async check(page) {
      const ground = () => page.locator('.ground.front').getAttribute('id');
      const lamps = await page.evaluate(() => Object.entries(window.testCard().card.hass.states).filter(([id, state]) => id.startsWith('light.') && state!.state === 'on').map(([id]) => id));
      assert.ok(lamps.length);
      const lit = await ground();
      await change(page, Object.fromEntries(lamps.map((id) => [id, ['off'] as [string]])));
      assert.equal(await ground(), lit);
    },
  },
  {
    name: 'snow of the last days lies on the balcony, and is gone when it was warm since', scenario: 'weather-snow-lies',
    async check(page) {
      const lies = () => page.evaluate(() => !window.testElement(window.testCard().root, '#lying', HTMLCanvasElement).hidden);
      await page.waitForFunction(() => !window.testElement(window.testCard().root, '#lying', HTMLCanvasElement).hidden);
      assert.ok(await page.evaluate(() => {
        const canvas = window.testElement(window.testCard().root, '#lying', HTMLCanvasElement);
        return canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.some((v, i) => i % 4 === 3 && v > 100);
      }));
      await change(page, { [WEATHER]: ['cloudy', { temperature: 9 }] });
      assert.equal(await lies(), true, 'it takes a while to go');
      await page.clock.setFixedTime(new Date('2026-12-18T12:00:00Z'));
      await change(page, { [WEATHER]: ['cloudy', { temperature: 9.5 }] });
      assert.equal(await lies(), false);
    },
  },
  {
    name: 'snow, clouds and glows all move on one beat, and quiet snow half as often as it could', scenario: 'weather-snowing-wind',
    async check(page) {
      await change(page, { [WEATHER]: ['snowy', { wind_speed: 1 }] });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const moves = () => page.evaluate(() => window.testCard().root.getAnimations().filter((one): one is CSSAnimation =>
        one instanceof CSSAnimation && one.effect!.getTiming().iterations === Infinity).map(({ startTime, animationName, effect }) => {
        const count = /steps\((\d+)/.exec(getComputedStyle((effect as KeyframeEffect).target!).animationTimingFunction);
        const beats = ((Number(startTime) / 1000) * 30) / 8;
        return { animationName, off: Math.abs(beats - Math.round(beats)), step: count ? Number(effect!.getTiming().duration) / Number(count[1]) : 0 };
      }));
      // The snow of before fades out meanwhile
      await page.waitForFunction(() => !window.testCard().root.querySelector('.layer-fall .leaving'));
      await page.evaluate(() => window.testCard().root.querySelector('.rchip')!.classList.add('occ'));
      // The card puts it on the beat when it hears that it has begun
      await page.waitForFunction(() => {
        const start = Number(window.testCard().root.querySelector('.rchip .dot')!.getAnimations()[0]?.startTime ?? NaN), beats = ((start / 1000) * 30) / 8;
        return Math.abs(beats - Math.round(beats)) < 0.001;
      });
      const all = await moves();
      assert.ok(all.some(({ animationName }) => animationName === 'breathe') && all.some(({ animationName }) => animationName === 'glide'));
      assert.deepEqual(all.filter(({ off }) => off > 0.01), []);
      const falling = all.filter(({ animationName, step }) => animationName === 'glide' && step < 100);
      assert.ok(falling.length && falling.every(({ step }) => step > 60), falling.map(({ step }) => step.toFixed()).join());
      await page.emulateMedia({ reducedMotion: 'reduce' });
    },
  },
  {
    name: 'rain in the forecast stands on the side the wind comes from, and nothing falls yet', scenario: 'weather-snow-ahead',
    async check(page) {
      /** Where the bank of clouds is thickest: left to right and top to bottom, 0 to 1. */
      const middle = () => page.evaluate(() => {
        const canvas = window.testElement(window.testCard().root, '.layer-ahead canvas', HTMLCanvasElement);
        const { width, height } = canvas;
        const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height);
        let [x, y, all] = [0, 0, 0];
        for (let k = 0; k < width * height; k++) {
          x += (k % width) * data[k * 4 + 3]!;
          y += Math.floor(k / width) * data[k * 4 + 3]!;
          all += data[k * 4 + 3]!;
        }
        return [x / all / width, y / all / height] as const;
      });
      await change(page, { [WEATHER]: ['cloudy', { wind_bearing: 90, wind_speed: 8 }] });
      const [east] = await middle();
      await change(page, { [WEATHER]: ['cloudy', { wind_bearing: 270 }] });
      const [west] = await middle();
      assert.ok(east > 0.6 && west < 0.4, `${east} and ${west}`);
      assert.equal(await page.locator('.layer-fall canvas').count(), 0);
    },
  },
];
