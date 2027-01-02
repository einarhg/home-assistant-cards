import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { SYMBOLS } from '../../src/features/floorplan/furniture/index.ts';
import { fitsPhone, largerText, layoutBox, overPhone, setState, swipe } from './common.mts';
import type { Behavior } from './common.mts';

export const floorplanPanel: Behavior[] = [
  fitsPhone('phone', '.low [data-tab]'),
  {
    name: 'on a large screen the side panel has room for its text, and the names of the rooms grow with the plan', scenario: 'now',
    async check(page) {
      const look = async (width: number, height: number) => {
        await page.setViewportSize({ width, height });
        await page.waitForFunction((width) => {
          const { root } = window.testCard();
          const [plan, stage] = [root.getElementById('plan')!, root.getElementById('stage')!];
          return root.getElementById('root')!.clientWidth === width && (Math.abs(plan.offsetWidth - stage.clientWidth) < 2 || Math.abs(plan.offsetHeight - stage.clientHeight) < 2);
        }, width);
        return page.evaluate(() => {
          const { root } = window.testCard();
          const side = root.querySelector<HTMLElement>('.side')!;
          const end = side.getBoundingClientRect().right + 1;
          const cut = Array.from(side.querySelectorAll<HTMLElement>('#rc-wx *')).filter((el) => el.getBoundingClientRect().right > end || (el.clientWidth && el.scrollWidth > el.clientWidth + 1));
          return { panel: side.offsetWidth, name: parseFloat(getComputedStyle(root.querySelector('.rchip .n')!).fontSize), cut: cut.map((el) => el.textContent) };
        });
      };
      const usual = await look(1920, 1080);
      assert.deepEqual(usual, { panel: 410, name: 16, cut: [] });
      for (const [width, height] of [[2560, 1300], [3840, 2020]] as const) {
        const large = await look(width, height);
        assert.deepEqual(large.cut, [], `${width} × ${height}`);
        assert.ok(large.panel > usual.panel && large.name > usual.name, `${width} × ${height}: ${JSON.stringify(large)}`);
      }
    },
  },
  {
    name: 'a lamp can hide its bulbs, and still lights the floor and has its button', scenario: 'lights',
    async check(page) {
      const seen = (id: string) => page.evaluate((id) => getComputedStyle(window.testCard().root.getElementById(id)!).visibility, id);
      // The three globes in the living room, and the spotlights beside them.
      assert.deepEqual([await seen('sh1-2'), await seen('st1-2'), await seen('st1-1')], ['hidden', 'hidden', 'visible']);
      assert.ok(await page.locator('#fx1-2').isVisible());
      const light = () => page.locator('.lm[opacity="1"]').getAttribute('href');
      const before = await light();
      for (const n of [1, 2, 3]) await setState(page, `light.demo_hue_filament_bulb_${n}`, 'off');
      await page.waitForFunction((before) => window.testCard().root.querySelector('.lm[opacity="1"]')?.getAttribute('href') !== before, before);
    },
  },
  {
    name: 'a light strip is switched where it hangs, only in Lights', scenario: 'lights',
    async check(page) {
      // A finger lands beside the thin line, which is upright here.
      const tapStrip = async (delay = 0) => {
        const at = await page.locator('.bulbs.strip').evaluate((strip: SVGPathElement) => {
          const { x, y } = strip.getPointAtLength(strip.getTotalLength() * 0.95).matrixTransform(strip.getScreenCTM()!);
          return { x, y };
        });
        await page.mouse.click(at.x + 10, at.y, { delay });
      };
      const switched = () => page.evaluate(() => JSON.stringify(window.calls).includes('light.demo_hue_lightstrip_plus_1'));
      await page.locator('[data-tab=home]').first().click();
      await tapStrip();
      assert.equal(await switched(), false, 'on Home a tap there opens the room');
      await page.locator('[data-tab=lights]').first().click();
      await tapStrip();
      assert.equal(await switched(), true);
      await tapStrip(700);
      assert.ok(await page.locator('.adjust').isVisible(), 'holding it opens its warmth and colour');
    },
  },
  {
    name: 'a popup as high as the phone keeps its button to close clear of the camera', scenario: 'phone',
    async check(page) {
      await page.locator('.low [data-tab=chores]').click();
      await page.locator('.cl [data-cl=settings]').click();
      await page.locator('#wpop dashboard-robot-panel').evaluate((panel: HTMLElement) => { panel.style.height = '2000px'; });
      await overPhone(page, '#wpop .wcol');
    },
  },
  {
    name: 'local vacuum positions immediately move the marker, turn the arrow and update the room', scenario: 'day-busy',
    async check(page) {
      const result = await page.evaluate(() => {
        const { root, card } = window.testCard();
        const h = card.hass;
        const dot = window.testElement(root, '#vdot-robot', HTMLElement);
        const plan = window.testElement(root, '#plan', HTMLElement).getBoundingClientRect();
        const update = (x: number, y: number, yaw: number, seconds: number) => {
          const pos = { state: JSON.stringify({ position: { x, y, yaw } }), last_updated: new Date(Date.now() - seconds * 1000).toISOString() };
          card.hass = { ...h, states: { ...h.states, 'sensor.demo_robot_vacuum_position': pos } };
          const box = dot.getBoundingClientRect();
          return {
            x: Math.round((box.x + box.width / 2 - plan.x) * 1280 / plan.width),
            y: Math.round((box.y + box.height / 2 - plan.y) * 960 / plan.height),
            heading: dot.style.getPropertyValue('--h'), room: root.querySelector('.floor.vac')?.id,
            label: root.querySelector('#sum1')?.textContent,
            on: dot.classList.contains('on'), icon: root.querySelector('#bd-robot ha-icon')?.getAttribute('icon'),
          };
        };
        const first = update(-1000, 1500, 0, 4);
        const second = update(-1100, 1500, 1571, 2);
        const trail = root.querySelector('#vtrail-robot')?.getAttribute('d');
        const docked = update(613, 15, 0, 0);
        return { first, second, trail, docked, calls: window.calls };
      });
      assert.deepEqual([result.first.x, result.first.y, result.first.heading], [200, 400, '0deg']);
      assert.deepEqual([result.second.x, result.second.y, result.second.heading], [200, 410, '270deg']);
      assert.equal(result.second.label, 'Vacuum is cleaning the kitchen.');
      assert.equal(result.second.room, 'fl-0');
      assert.equal(result.second.icon, 'mdi:home-lightning-bolt-outline');
      assert.match(result.trail ?? '', /M200 400L200 410$/);
      assert.equal(result.docked.on, false);
      assert.equal(result.docked.heading, '');
      assert.equal(result.docked.icon, 'mdi:robot-vacuum');
      assert.deepEqual(result.calls, []);
    },
  },
  {
    name: 'a stalled feed stops claiming a room and a fresh fix restores tracking in portrait', scenario: 'phone',
    async check(page) {
      const now = await page.evaluate(() => Date.now());
      await page.clock.setFixedTime(new Date(now + 35_000));
      await page.evaluate(() => {
        const { card } = window.testCard();
        card.hass = card.hass;
      });
      assert.equal(await page.locator('#vdot-robot.on.delayed:not(.hd)').count(), 1);
      assert.equal(await page.locator('.floor.vac').count(), 0);
      assert.equal(await page.locator('#sum1').textContent(), 'Vacuum is cleaning.');
      await page.evaluate(() => {
        const { card } = window.testCard();
        const h = card.hass;
        const state = JSON.stringify({ position: { x: -2000, y: -1500, yaw: 0 } });
        card.hass = { ...h, states: { ...h.states, 'sensor.demo_robot_vacuum_position': { state, last_updated: new Date().toISOString() } } };
      });
      const marker = page.locator('#vdot-robot.on.hd:not(.delayed)');
      assert.equal(await marker.evaluate(el => getComputedStyle(el).getPropertyValue('--h')), '-90deg');
      assert.ok((await marker.boundingBox())!.width >= 22);
      assert.equal(await page.locator('.floor.vac').count(), 1);
    },
  },
  {
    name: 'phone presence dots clear the room text', scenario: 'now',
    async check(page) {
      for (const width of [360, 390, 480]) {
        await page.setViewportSize({ width, height: 844 });
        await page.locator('.compact.isport').first().waitFor();
        const spacing = await page.evaluate(() => {
          const { root } = window.testCard();
          const box = (sel: string) => window.testElement(root, sel, HTMLElement).getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(root.querySelector('.rchip.occ .n')!.lastChild!);
          return { gap: range.getBoundingClientRect().left - box('.rchip.occ .dot').right };
        });
        assert.ok(spacing.gap >= 3, JSON.stringify(spacing));
      }
    },
  },
  {
    name: 'Climate colours the plan and opens a room beside it, and Home shows the light again', scenario: 'now',
    async check(page) {
      const value = page.locator('#rv0');
      const tint = () => page.locator('#fl-0').evaluate(el => getComputedStyle(el).getPropertyValue('--reading'));
      const calls = () => page.evaluate(() => window.calls.splice(0));
      const room = page.locator('#climate-room');
      assert.equal(await value.textContent(), '23.5° · 33%');
      await page.locator('.head [data-tab=climate]').click();
      assert.equal(await value.textContent(), '23.5°C');
      const warm = await tint();
      assert.ok(warm);
      assert.equal(await room.locator('.cr-name').textContent(), 'Living room', 'the main room first');
      await page.evaluate(() => {
        for (let tap = 0; tap < 2; tap++) window.testElement(window.testCard().root, '[data-climate=raise]', HTMLButtonElement).click();
      });
      assert.equal(await room.locator('.cr-target b').textContent(), '23.0°');
      await page.waitForFunction(() => window.calls.length); // both taps go as one
      assert.deepEqual(await calls(), ['climate.set_temperature {"entity_id":"climate.demo_living_room_thermostat","temperature":23}']);
      await room.locator('[data-climate=mode]', { hasText: 'Off' }).click();
      assert.deepEqual(await calls(), ['climate.set_hvac_mode {"entity_id":"climate.demo_living_room_thermostat","hvac_mode":"off"}']);
      await page.evaluate(() => {
        const { card } = window.testCard();
        const h = card.hass;
        card.hass = { ...h, states: { ...h.states,
          'sensor.demo_kitchen_air_temperature': { state: '0' },
          'sensor.demo_living_room_air_temperature': { state: 'unavailable' },
        } };
      });
      assert.equal(await value.textContent(), '0.0°C');
      assert.notEqual(await tint(), warm);
      assert.equal(await page.locator('#rv1').textContent(), '22.4°C'); // thermostat fallback
      await page.locator('[data-climate=metric]', { hasText: 'Humidity' }).click();
      assert.equal(await value.textContent(), '33%');
      assert.match(await tint(), /^hsl/);
      await page.locator('#rc0').click();
      assert.equal(await page.locator('#sheet.open').count(), 0);
      assert.equal(await room.locator('.cr-name').textContent(), 'Kitchen');
      assert.equal(await room.locator('.cr-target').count(), 0, 'a room with only sensors has no target');
      await page.locator('#rc7').click();
      assert.match(await page.locator('.toast.on').textContent() ?? '', /No sensor in the laundry/);
      await page.evaluate(() => window.changeHome({ 'plan.floors.0.rooms.hallway.colours_from': 'living' }));
      await page.locator('#rc2').click();
      assert.equal(await room.locator('.cr-name').textContent(), 'Living room');
      await room.locator('.cr-name').click();
      assert.deepEqual(await page.evaluate(() => window.events.splice(0)), ['more-info climate.demo_living_room_thermostat']);
      await page.locator('.head [data-tab=home]').click();
      assert.equal(await value.textContent(), '0.0° · 33%');
      assert.equal(await tint(), '');
      assert.ok(await page.locator('.glow').isVisible());
      assert.equal(await room.isVisible(), false);
      assert.deepEqual(await calls(), []);
    },
  },
  {
    name: 'All rooms in Climate lays every room’s day over the plan, and there the valves too', scenario: 'climate-rooms',
    async check(page) {
      await page.locator('#overlay.open:not(.moving)').waitFor(); // until then it keeps what it has
      const tiles = page.locator('#overlay .rd');
      const names = () => tiles.locator('.rd-n').allTextContents();
      const choice = (name: string) => page.locator('#climate-metric button', { hasText: name });
      assert.deepEqual((await names()).sort(), ['Balcony', 'Bathroom', 'Bedroom', 'Kitchen', 'Living room', 'Office']);
      assert.equal(await tiles.locator('.cr-day').count(), 2, 'the others have no history here');
      assert.equal(await page.locator('#climate-view button').count(), 0, 'one choice of what to see, not two');
      assert.match(await tiles.filter({ hasText: 'Bedroom' }).textContent() ?? '', /^Bedroom\s*Target 21\.0°\s*Heated for 14 h\s*19\.5°/);
      const kitchen = page.locator('#rv0');
      const warm = await kitchen.textContent();
      await choice('Valve').click();
      assert.deepEqual((await names()).sort(), ['Bedroom', 'Living room'], 'only rooms with a radiator that says so');
      assert.equal(await tiles.filter({ hasText: 'Bedroom' }).locator('.rd-v').textContent(), '9%');
      assert.equal(await kitchen.textContent(), warm, 'the plan has no colours for them');
      await page.keyboard.press('Escape');
      await tiles.first().waitFor({ state: 'detached' });
      assert.equal(await page.locator('#climate-view [aria-pressed=true]').textContent(), 'Temperature');
      assert.deepEqual(await page.evaluate(() => [window.calls, window.events]), [[], []]);
    },
  },
  {
    name: 'the charts of the climate go back a week or a month, and all rooms with them', scenario: 'climate-week',
    async check(page) {
      const room = page.locator('#climate-room'), button = page.locator('#climate-all [data-overlay]');
      const picked = (where: string) => page.locator(`${where} [data-climate=period][aria-pressed=true]`).allTextContents();
      assert.deepEqual(await picked('#climate-room'), ['Week']);
      assert.deepEqual((await room.locator('.day-t').allTextContents()).slice(0, 5), ['Fri', 'Sat', 'Sun', 'Mon', 'Tue']);
      assert.match(await button.textContent() ?? '', /Last 7 days/);
      assert.match(await room.locator('.cr-key').textContent() ?? '', /^TargetHeated for 37 h$/);
      await room.locator('.day-in').hover();
      assert.match(await room.locator('.read').textContent() ?? '', /^18\.\d° Mon 0[12]:00Target 18\.0°$/);
      await button.click();
      const tile = page.locator('#overlay .rd', { hasText: 'Bedroom' });
      await tile.waitFor();
      assert.match(await tile.textContent() ?? '', /^Bedroom\s*Target 21\.0°\s*Heated for 37 h/);
      assert.deepEqual([await picked('#overlay'), await room.locator('[data-climate=period]').count()], [['Week'], 0], 'one choice of how far, not two');
      await page.locator('#climate-period', { hasText: 'Month' }).locator('[data-v=month]').click();
      assert.match(await button.textContent() ?? '', /Last 30 days/);
      await tile.locator('.day-t', { hasText: 'Mon 23' }).waitFor({ state: 'attached' }); // the list may still be opening
      await page.keyboard.press('Escape');
      await tile.waitFor({ state: 'detached' });
      assert.deepEqual(await picked('#climate-room'), ['Month']);
      await room.locator('[data-v=day]').click();
      assert.match(await button.textContent() ?? '', /Last 24 hours/);
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  {
    name: 'a finger that moves over a chart reads it, and a tap on it opens the room', scenario: 'climate-rooms', finger: true,
    async check(page) {
      const living = '#overlay .rd[data-v=living]';
      const read = page.locator(`${living} .read`);
      await page.locator(`#overlay:not(.moving) .rd[data-v=living] .day-in`).waitFor(); // one that is on its way is elsewhere a moment later
      await swipe(page, `${living} .day-in`, [.2, .5], [.9, .5], async () => {
        await page.mouse.move(5, 5); // a browser says this of a mouse that rests, when something on the page moves
        assert.match(await read.textContent() ?? '', /^22\.\d° \d\d:\d\d$/, 'nobody knows its target then');
      });
      assert.equal(await read.count(), 1, 'it stays for a moment, to be read');
      assert.equal(await page.locator('#overlay .one').count(), 0, 'that picks no room');
      await read.waitFor({ state: 'detached', timeout: 4000 });
      await page.locator(living).click();
      assert.ok(await page.locator('#overlay .one[data-tile=living]').count());
    },
  },
  {
    name: 'returning to Home fades in the glow without flashing an opaque floor', scenario: 'now',
    async check(page) {
      await page.locator('.head [data-tab=climate]').click();
      const result = await page.evaluate(() => {
        const { root } = window.testCard();
        const floor = window.testElement(root, '#fl-0', SVGElement);
        const glow = window.testElement(root, '.glow', SVGElement);
        const ctx = document.createElement('canvas').getContext('2d')!;
        const alpha = () => {
          ctx.clearRect(0, 0, 1, 1);
          ctx.fillStyle = getComputedStyle(floor).fill;
          ctx.fillRect(0, 0, 1, 1);
          return ctx.getImageData(0, 0, 1, 1).data[3]! / 255 * Number(getComputedStyle(floor).fillOpacity);
        };
        const animations = () => [...floor.getAnimations(), ...glow.getAnimations()];
        animations().forEach(a => a.finish());
        const start = alpha();
        window.testElement(root, '.head [data-tab=home]', HTMLButtonElement).click();
        const frames = [0, 100, 250, 500, 650].map(ms => {
          animations().forEach(a => { a.pause(); a.currentTime = ms; });
          return { alpha: alpha(), glow: Number(getComputedStyle(glow).opacity) };
        });
        return { start, frames };
      });
      assert.ok(result.start > .3 && result.start < .4);
      assert.ok(result.frames.every(f => f.alpha <= result.start + .01));
      assert.equal(result.frames[0]!.glow, 0);
      assert.ok(result.frames[2]!.glow > 0 && result.frames[2]!.glow < 1);
      assert.equal(result.frames.at(-1)!.glow, 1);
    },
  },
  {
    name: 'a room shows somebody is there when any of its sensors says so', scenario: 'now',
    async check(page) {
      const dots = () => page.locator('.rchip.occ .n').allTextContents();
      assert.deepEqual(await dots(), ['Living room']);
      for (const [state, rooms] of [['unknown', []], ['on', ['Entry']]] as const) {
        await page.evaluate((state) => {
          const { card } = window.testCard();
          const h = card.hass;
          card.hass = { ...h, states: { ...h.states,
            'binary_sensor.demo_living_room_presence_occupancy': { state: 'unavailable' },
            'binary_sensor.demo_entry_presence_occupancy': { state: 'unavailable' },
            'binary_sensor.demo_ikea_motion_sensor_occupancy': { state },
          } };
        }, state);
        assert.deepEqual(await dots(), rooms);
      }
    },
  },
  {
    name: 'the on/off mirror has a toggle instead of a bar', scenario: 'lights',
    async check(page) {
      await page.locator('#rc4').click();
      assert.equal(await page.locator('#lights-room [data-light=bar][data-n="1"]').count(), 0);
      await page.locator('#lights-room .plain .btn').click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['light.turn_on {"entity_id":["light.demo_hue_smart_plug_1"]}']);
    },
  },
  {
    name: 'the entry offers to lock an open lock and only details otherwise', scenario: 'room-entry',
    async check(page) {
      const result = await page.evaluate(async () => {
        const { card, root } = window.testCard();
        const lock = 'lock.demo_front';
        const buttons = [];
        for (const state of ['unlocked', 'locked', 'jammed', 'locking', 'unlocking', 'unknown', 'unavailable']) {
          const h = card.hass;
          card.hass = { ...h, states: { ...h.states, [lock]: { state } } };
          buttons.push(Array.from(root.querySelectorAll('#sh-body [data-e="' + lock + '"]'), el => el.textContent));
        }
        await Promise.resolve();
        return { buttons, calls: window.calls };
      });
      assert.deepEqual(result, { buttons: [['Lock', 'More'], ...Array(6).fill(['More'])], calls: [] });
      assert.equal(await page.locator('.head [data-more],.head .lk').count(), 0); // no lock button in the top bar
    },
  },
  {
    name: 'the tabs open on the room picked last, and Back leads to Home from any of them', scenario: 'now',
    async check(page) {
      const tab = (name: string) => page.locator(`.head [data-tab=${name}]`).click();
      await page.locator('#rc4').click(); // the bathroom's sheet
      await tab('lights');
      assert.equal(await page.evaluate(() => location.hash), '#lights');
      assert.equal(await page.locator('#lights-room .rt b').textContent(), 'Bathroom');
      await page.locator('#rc5').click(); // the office
      assert.equal(await page.locator('#lights-room .rt b').textContent(), 'Office');
      assert.equal(await page.locator('#sheet.open').count(), 0);
      await tab('climate');
      assert.equal(await page.locator('#climate-room .cr-name').textContent(), 'Office');
      await tab('chores');
      await page.evaluate(() => history.back()); // one step from any tab to Home
      await page.waitForFunction(() => !window.testCard().card.classList.contains('chores'));
      assert.ok(await page.locator('#rc-wx').isVisible());
      assert.deepEqual(await page.evaluate(() => [window.calls, window.events]), [[], []]);
    },
  },
  {
    name: 'only Lights has the lamps on the plan, and says how bright each room is', scenario: 'now',
    async check(page) {
      const lamps = page.locator('#over .fx:visible');
      for (const tab of ['climate', 'chores', 'home']) {
        assert.equal(await lamps.count(), 0);
        await page.locator(`.head [data-tab=${tab}]`).click();
      }
      assert.equal(await lamps.count(), 0);
      await page.locator('.head [data-tab=lights]').click();
      assert.equal(await lamps.count(), 21);
      assert.deepEqual(await Promise.all(['#rv0', '#rv3', '#rv7'].map((name) => page.locator(name).textContent())), ['50%', 'Off', '']);
      assert.equal(await page.locator('#fl-3.dark').count(), 1);
      assert.equal(await page.locator('#over :is(.bd,.spk):visible').count(), 0);
      await page.locator('#fx0-0').click();
      assert.match((await page.evaluate(() => window.calls))[0]!, /^light\.turn_off .*kitchen_ceiling_1/);
      // A folded phone has no room for them, an unfolded one does.
      for (const [width, height, shown] of [[390, 844, 0], [884, 752, 21], [752, 884, 21]] as const) {
        await page.setViewportSize({ width, height });
        await page.waitForFunction((phone) => window.testCard().card.classList.contains('compact') === phone, !shown);
        assert.equal(await lamps.count(), shown, `${width} pixels`);
      }
    },
  },
  {
    name: 'All rooms turns the plan into a list that works, and every way back leads to the plan', scenario: 'now',
    async check(page) {
      const calls = () => page.evaluate(() => window.calls.splice(0));
      const bars = page.locator('#overlay .lvb');
      const button = page.locator('[data-overlay=lights]');
      const landed = () => page.waitForFunction(() => !window.testCard().root.querySelector('.moving'));
      await page.locator('.head [data-tab=lights]').click();
      await button.click();
      await landed();
      assert.equal(await button.getAttribute('aria-expanded'), 'true');
      assert.equal(await page.locator('#overlay > [aria-hidden]').count(), 0, 'nothing that flew stays');
      const places = await page.evaluate(() => Array.from(window.testCard().root.querySelectorAll('#overlay .lvb'), (bar) => {
        const { x, y } = bar.getBoundingClientRect();
        return [bar.querySelector('.lvb-n')!.textContent, x, y] as const;
      }));
      const at = (name: string) => places.find(([n]) => n === name)!;
      assert.ok(at('Kitchen')[1] < at('Bedroom')[1] && at('Entry')[2] < at('Kitchen')[2], 'they lie as on the plan');
      await page.locator('#overlay [title=Table]').click();
      assert.match((await calls()).join(), /^light\.turn_off .*hue_color_lamp_1/);
      await bars.filter({ hasText: 'Office' }).click({ position: { x: 300, y: 12 } });
      assert.equal(await page.locator('#lights-room .rt b').textContent(), 'Office');
      await page.locator('#overlay [data-rooms=dim]').click();
      assert.match((await calls()).join(), /"brightness_pct":30/);
      const ways: [string, () => Promise<unknown>][] = [
        ['its button', () => button.click()], ['the ✕', () => page.locator('#overlay .x').click()], ['Escape', () => page.keyboard.press('Escape')],
        ['a tap beside it', () => page.locator('#overlay .tiles').click({ position: { x: 4, y: 0 }, force: true })],
        ['another tab', () => page.locator('.head [data-tab=climate]').click()],
      ];
      for (const [way, leave] of ways) {
        if (await bars.count() === 0) await button.click();
        await landed();
        await leave();
        await bars.first().waitFor({ state: 'detached' });
        assert.equal(await page.locator('.covered,.landing,.moving,#overlay > *').count(), 0, way);
      }
      assert.deepEqual(await calls(), []);
    },
  },
  {
    name: 'a finger dims a room on the plan and in the list, and the plan shows it before the lamps do', scenario: 'now', finger: true,
    async check(page) {
      const calls = () => page.evaluate(() => window.calls.splice(0));
      const kitchen = page.locator('#rv0');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('.compact.isport').first().waitFor();
      await page.locator('.low [data-tab=lights]').click();
      assert.equal(await kitchen.textContent(), '50%');
      const wide = (await page.locator('#fl-0').boundingBox())!.width;
      // 47 of the 234 pixels from dark to full: 20 %
      await swipe(page, '#fl-0', [.2, .5], [.2 + 47 / wide, .5], async () => {
        assert.equal(await kitchen.textContent(), '70%');
        assert.match(await page.locator('#lights-all .mix i').first().getAttribute('style') ?? '', /--h:70%/);
      });
      assert.match((await calls()).join(), /^light\.turn_on .*"brightness_pct":70}$/);
      assert.equal(await page.locator('#lights-room .rt b').textContent(), 'Kitchen');
      await page.waitForFunction(() => window.testCard().root.querySelector('#rv0')!.textContent === '50%'); // these lamps never answer
      await page.locator('[data-overlay=lights]').click();
      await page.waitForFunction(() => !window.testCard().root.querySelector('.moving'));
      let shown: string | null = '';
      // Wrapped lamp controls can put this room below the visible rows.
      await page.locator('#overlay [data-i="0"] .lvb-i').scrollIntoViewIfNeeded();
      await swipe(page, '#overlay [data-i="0"] .lvb-i', [.5, .5], [2.5, .5], async () => { // from its switch on
        assert.equal(await page.locator('.peek').count(), 1, 'the plan shows through');
        shown = await kitchen.textContent();
      });
      const [dim, ...rest] = await calls();
      assert.match(dim ?? '', new RegExp(`^light\\.turn_on .*"brightness_pct":${parseInt(shown)}}$`));
      assert.deepEqual(rest, []);
      await page.locator('.peek').waitFor({ state: 'detached' });
      await swipe(page, '#fl-0', [.5, .5], [.5, .1]); // up and down is for scrolling
      assert.deepEqual(await calls(), []);
    },
  },
  {
    name: 'while a bar is dragged all the light on the plan stays, whatever Home Assistant says meanwhile', scenario: 'lights',
    async check(page) {
      const bar = (await page.locator('#lights-room .lvb').first().boundingBox())!;
      const to = (part: number) => page.mouse.move(bar.x + bar.width * part, bar.y + bar.height / 2);
      await to(.3);
      await page.mouse.down();
      // Lets the last fade end: from here on one picture shows all of the light, and never one that isn't loaded.
      await page.waitForTimeout(100);
      const watched = await page.evaluateHandle(() => {
        const { root } = window.testCard();
        const pictures = ['lm0', 'lm1'].map((id) => window.testElement(root, `#${id}`, SVGImageElement));
        const found = { wrong: [] as string[], shown: 0 }, loaded = new Set(pictures);
        const seen = new MutationObserver((changes) => changes.forEach(({ target, attributeName }) => {
          const picture = target as SVGImageElement;
          if (attributeName === 'href') loaded.delete(picture);
          else if (picture.getAttribute('opacity') === '1' && ++found.shown && !loaded.has(picture)) found.wrong.push('shown before it was loaded');
        }));
        for (const picture of pictures) {
          picture.addEventListener('load', () => loaded.add(picture), { capture: true });
          seen.observe(picture, { attributes: true, attributeFilter: ['href', 'opacity'] });
        }
        const look = () => {
          const light = pictures.map((picture) => Number(getComputedStyle(picture).opacity));
          if (Math.max(...light) < 1) found.wrong.push(`half faded: ${light.join(' and ')}`);
          if (root.querySelector('#lights-room .lvb.drag')) requestAnimationFrame(look);
        };
        look();
        return found;
      });
      for (let k = 1; k <= 8; k++) {
        await to(.3 + k * .05);
        await page.waitForTimeout(35);
      }
      const level = () => page.evaluate(() => window.testCard().root.querySelector('.rchip.sel')!.textContent!.match(/\d+%/)?.[0]);
      const held = await level();
      assert.equal(held, await page.locator('#lights-room .lvb .lvb-v').first().textContent());
      await page.evaluate(() => {
        const { card } = window.testCard();
        const lamp = card.hass.states['light.demo_hue_lightstrip_plus_1']!;
        card.hass = { ...card.hass, states: { ...card.hass.states, 'light.demo_hue_lightstrip_plus_1': { ...lamp, state: 'off' } } };
      });
      const after = await level();
      await page.mouse.up();
      const { wrong, shown } = await watched.jsonValue();
      assert.deepEqual(wrong, []);
      assert.ok(shown > 3, `the light follows: ${shown} pictures`);
      assert.equal(after, held, 'another lamp that changes leaves the level under the finger');
    },
  },
  {
    name: 'who asks for less movement gets the list at once', scenario: 'now', still: true,
    async check(page) {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.locator('.head [data-tab=lights]').click();
      await page.locator('[data-overlay=lights]').click();
      assert.equal(await page.locator('.moving').count(), 0);
      assert.equal(await page.locator('#overlay .lvb').count(), 8);
      await page.locator('[data-overlay=lights]').click();
      assert.equal(await page.locator('.covered,.landing,#overlay > *').count(), 0, 'and the plan too');
    },
  },
  {
    name: 'a room’s label opens into its tile: its name and number go along inside it, and keep their shape', scenario: 'now',
    async check(page) {
      for (const [tab, copies] of [['lights', 16], ['climate', 12]] as const) {
        await page.locator(`.head [data-tab=${tab}]`).click();
        for (const out of [false, true]) {
          const seen = await page.evaluate(({ tab, out }) => {
            const { root } = window.testCard();
            window.testElement(root, `[data-overlay=${tab}]`, HTMLButtonElement).click();
            const moves = root.getAnimations().filter(({ effect }) => effect!.getComputedTiming().iterations === 1);
            const at = (part: number) => moves.forEach((move) => { move.pause(); move.currentTime = part * Number(move.effect!.getComputedTiming().endTime); });
            const words = (el: Element) => {
              const range = document.createRange();
              range.selectNodeContents([...el.childNodes].filter((node) => !(node instanceof Comment)).at(-1)!);
              return range.getBoundingClientRect();
            };
            const labels = [...root.querySelectorAll('.rchip')];
            const tiles = [...root.querySelectorAll('#overlay .tiles > *')];
            const copies = Array.from(root.querySelectorAll<HTMLElement>('#overlay > [aria-hidden]'), (copy) => {
              const [tile, kind] = [tiles[Number(copy.style.zIndex)]!, copy.className.slice(-1)];
              const real = tile.querySelector(`[class$="-${kind}"]:not(button)`)!;
              const name = tile.querySelector('[class$="-n"]')!.textContent!;
              return { copy, tile, real, label: labels.find((label) => label.textContent!.includes(name))!.querySelector(`.${kind}`)!, about: `${name} ${kind}` };
            });
            const wrong = new Set<string>();
            for (let part = 0; part <= 1; part += 0.05) {
              at(part);
              for (const { copy, tile, about } of copies) {
                const [text, frame, { a, d }] = [words(copy), tile.getBoundingClientRect(), new DOMMatrix(getComputedStyle(copy).transform)];
                if (Math.abs(a - d) > 0.001) wrong.add(`${about} is stretched`);
                if (text.left < frame.left - 1 || text.top < frame.top - 1 || text.right > frame.right + 1 || text.bottom > frame.bottom + 1) wrong.add(`${about} is outside its tile`);
              }
            }
            const same = (a: DOMRect, b: DOMRect) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.height - b.height) < 1;
            at(out ? 1 : 0);
            for (const { copy, label, about } of copies) if (!same(words(copy), words(label))) wrong.add(`${about} isn’t where the label has it`);
            at(out ? 0 : 1);
            for (const { copy, real, about } of copies) if (!same(words(copy), words(real))) wrong.add(`${about} isn’t where the tile has it`);
            for (const { copy, real, about } of copies) if (getComputedStyle(copy).color !== getComputedStyle(real).color) wrong.add(`${about} has another colour`);
            moves.forEach((move) => move.finish());
            return { copies: copies.length, wrong: [...wrong] };
          }, { tab, out });
          assert.deepEqual(seen, { copies, wrong: [] }, `${tab}, ${out ? 'on the way back' : 'on the way in'}`);
          await page.waitForFunction(() => !window.testCard().root.querySelector('.moving,#overlay > [aria-hidden]'));
        }
      }
    },
  },
  {
    name: 'a list that is closed while it opens goes back the way it came', scenario: 'now',
    async check(page) {
      await page.locator('.head [data-tab=lights]').click();
      for (const reached of [0, 220]) {
        const [before, after] = await page.evaluate((reached) => {
          const { root } = window.testCard();
          const button = () => window.testElement(root, '[data-overlay=lights]', HTMLButtonElement).click();
          button();
          const moves = root.getAnimations().filter(({ effect }) => effect!.getComputedTiming().iterations === 1);
          if (reached) moves.forEach((move) => { move.pause(); move.currentTime = reached; });
          const place = () => Array.from(root.querySelectorAll('#overlay .lvb'), (bar) => Math.round(bar.getBoundingClientRect().y));
          const before = place();
          button();
          const after = place();
          if (reached) moves.forEach((move) => move.play());
          return [before, after] as const;
        }, reached);
        assert.equal(before.length, 8);
        assert.deepEqual(after, before, `after ${reached} ms`);
        await page.waitForFunction(() => !window.testCard().root.querySelector('.covered,.landing,.moving,#overlay > *'));
        assert.equal(await page.locator('#over').evaluate((labels) => getComputedStyle(labels).opacity), '1');
      }
    },
  },
  {
    name: 'what is new while the list opens shows once it is there, and disturbs nothing on the way', scenario: 'now',
    async check(page) {
      await page.locator('.head [data-tab=lights]').click();
      const same = await page.evaluate(() => {
        const { card, root } = window.testCard();
        window.testElement(root, '[data-overlay=lights]', HTMLButtonElement).click();
        const moves = root.getAnimations().filter(({ effect }) => effect!.getComputedTiming().iterations === 1);
        const bar = root.querySelector('#overlay .lvb');
        const states = Object.fromEntries(Object.entries(card.hass.states).map(([id, state]) => [id, id.startsWith('light.') ? { ...state!, state: 'off' } : state]));
        card.hass = { ...card.hass, states };
        const same = bar === root.querySelector('#overlay .lvb');
        moves.forEach((move) => move.finish());
        return same;
      });
      assert.ok(same);
      await page.waitForFunction(() => !window.testCard().root.querySelector('.moving'));
      assert.equal(await page.locator('#lights-on').textContent(), 'All dark');
      assert.equal(await page.locator('#overlay .lvb.on').count(), 0);
    },
  },
  {
    name: 'another floor closes the list of the rooms, and its button works again', scenario: 'townhouse',
    async check(page) {
      const button = page.locator('[data-overlay=lights]');
      await page.locator('.head [data-tab=lights]').click();
      for (const floor of await page.locator('.floors [aria-pressed=false]').all()) {
        await button.click();
        await floor.click();
        assert.equal(await button.getAttribute('aria-expanded'), 'false');
        assert.equal(await page.locator('.covered,.moving,#overlay > *').count(), 0);
      }
      await button.click();
      assert.ok(await page.locator('#overlay .lvb').count() > 1);
    },
  },
  {
    name: 'at rest Home offers what was played lately, and the picked cover plays', scenario: 'music-rest',
    async check(page) {
      const covers = page.locator('#rc-mu .rest-cover');
      assert.deepEqual(await covers.evaluateAll((all) => all.map((el) => el.getAttribute('title'))), ['Evening', 'Example Band - Example Album', 'Morning']);
      assert.deepEqual(await page.locator('#rc-mu .rest-tile').allTextContents(), ['All music', 'Movie night']);
      await covers.nth(1).click();
      assert.deepEqual(await page.evaluate(() => window.calls), [
        'media_player.play_media {"entity_id":"media_player.demo_lounge_audio","media_content_id":"library://album/7","media_content_type":"music","enqueue":"replace"}',
      ]);
      assert.equal(await page.locator('.toast.on').textContent(), 'Playing Example Band - Example Album');
      const asked = await page.evaluate(async () => {
        const { card } = window.testCard();
        const { callWS } = card.hass;
        let asked = 0;
        card.hass = { ...card.hass, callWS: (msg) => { if (msg.service === 'get_library') asked++; return callWS(msg); } };
        const id = 'media_player.demo_lounge_audio';
        const say = async (state: string) => {
          card.hass = { ...card.hass, states: { ...card.hass.states, [id]: { ...card.hass.states[id]!, state } } };
          await new Promise((resolve) => setTimeout(resolve, 20));
          return asked;
        };
        return [await say('playing'), await say('idle'), await say('idle')];
      });
      assert.deepEqual(asked, [0, 2, 2], 'the covers are asked for again once something has played, playlists and albums');
    },
  },
  {
    name: 'recent covers and media shortcuts fit with larger text on folded and unfolded phones', scenario: 'music-rest',
    async check(page) {
      await largerText(page, 2);
      for (const [width, height, layout] of [[360, 800, 'isport'], [560, 680, 'stacked']] as const) {
        await page.setViewportSize({ width, height });
        await page.locator(`floorplan-panel-card.${layout}`).waitFor();
        const shortcuts = page.locator('#rc-mu .rest-tile');
        assert.equal(await shortcuts.count(), 2);
        const problems = await shortcuts.evaluateAll((buttons) => buttons.flatMap((button) => {
          const { top, right, bottom, left } = button.getBoundingClientRect();
          const icon = button.querySelector('ha-icon')!.getBoundingClientRect();
          const label = [...button.querySelector('span')!.childNodes].find((node) => node.nodeType === Node.TEXT_NODE)!;
          const range = document.createRange();
          const contains = (rect: DOMRect) => rect.top >= top && rect.bottom <= bottom && rect.left >= left && rect.right <= right;
          return [...label.textContent!.matchAll(/\S+/g)].flatMap(({ 0: word, index }) => {
            range.setStart(label, index);
            range.setEnd(label, index + word.length);
            const lines = range.getClientRects();
            return contains(icon) && lines.length === 1 && contains(lines[0]!) ? [] : [word];
          });
        }));
        assert.deepEqual(problems, [], layout);
        assert.equal(await page.locator('#rc-mu .rest-cover').count(), 3);
      }
    },
  },
  {
    name: 'the library lies over the plan: a cover plays and the plan comes back, a name shows the songs, a song can be queued', scenario: 'library',
    async check(page) {
      const library = page.locator('home-music-library');
      const calls = () => page.evaluate(() => window.calls.splice(0));
      const names = () => library.locator('.tname').allTextContents();
      const play = (id: string, enqueue: string) => `media_player.play_media ${JSON.stringify({ entity_id: 'media_player.demo_lounge_audio', media_content_id: id, media_content_type: 'music', enqueue })}`;
      assert.equal(await library.locator('.bar [aria-pressed=true]').textContent(), 'Recent');
      assert.deepEqual(await library.locator('.bar nav button').allTextContents(), ['Recent', 'Playlists', 'Albums', 'Artists'], 'no Radio without stations');
      assert.deepEqual(await names(), ['Evening', 'Example Album', 'Morning']);
      assert.equal(await library.locator('.tby').textContent(), 'Example Band');
      const [box, stage] = await Promise.all(['home-music-library', '#stage'].map((part) => page.locator(part).boundingBox()));
      assert.ok(box!.width > stage!.width - 2 && box!.height > stage!.height - 2, 'it has the place of the plan');
      await library.locator('.tt').first().click();
      assert.deepEqual(await library.locator('.row b').allTextContents(), ['First Song', 'Second Song']);
      await library.locator('[data-a=queue]').click();
      await library.locator('.row').nth(1).click();
      assert.deepEqual(await calls(), [play('library://track/12', 'add')]);
      assert.ok(await library.isVisible(), 'it stays for the next song to queue');
      await library.locator('[data-a=back]').click();
      await library.locator('[data-t=search]').click();
      await library.locator('#q').fill('example');
      await library.locator('.row').waitFor();
      assert.deepEqual(await library.locator('.gh').allTextContents(), ['Artists', 'Songs']);
      await library.locator('[aria-label="Close search"]').click();
      assert.deepEqual(await names(), ['Evening', 'Example Album', 'Morning']);
      // Its cover flies on when the library is gone.
      await library.locator('.th').first().evaluate((cover: HTMLElement) => {
        cover.click();
        window.testElement(window.testCard().root, '.record', HTMLElement).getAnimations().forEach((flight) => flight.pause());
      });
      assert.deepEqual(await calls(), [play('library://playlist/2', 'replace')]);
      assert.equal(await page.locator('#toast.on').textContent(), 'Playing Evening'); // read at once: it is gone after two seconds
      await library.waitFor({ state: 'detached' });
      await page.locator('.record').evaluate((record) => record.getAnimations().forEach((flight) => flight.play()));
      assert.ok(await page.locator('#rc-mu').isVisible(), 'Home has its panel again');
      await page.locator('.record').waitFor({ state: 'detached' }); // it has flown to the speaker
    },
  },
  {
    name: 'what was picked in the library plays and is reported, also when the library is gone before Home Assistant answers', scenario: 'library',
    async check(page) {
      const library = page.locator('home-music-library');
      await library.evaluate((el) => {
        const { card } = window.testCard(), { callService } = card.hass;
        Object.assign(el, { hass: { ...card.hass, callService: async (...call: Parameters<typeof callService>) => {
          await callService(...call);
          await new Promise((answer) => window.addEventListener('answer', answer, { once: true }));
        } } });
      });
      await library.locator('.th').first().click();
      await library.waitFor({ state: 'detached' });
      assert.equal(await page.locator('#toast.on').count(), 0, 'Home Assistant has not answered yet');
      await page.evaluate(() => window.dispatchEvent(new Event('answer')));
      await page.locator('#toast.on', { hasText: 'Playing Evening' }).waitFor();
    },
  },
  {
    name: 'what was picked in the library plays for somebody who wants less movement', scenario: 'library', still: true,
    async check(page) {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.locator('home-music-library .th').first().click();
      await page.locator('#toast.on', { hasText: 'Playing Evening' }).waitFor();
      assert.equal(await page.evaluate(() => window.calls.filter((call) => call.startsWith('media_player.play_media')).length), 1);
    },
  },
  {
    name: 'a cover in the library that doesn’t load leaves its icon, now and later, and a folder that opens starts at its top', scenario: 'library',
    async check(page) {
      await page.evaluate(() => {
        const { hass } = window.testCard().card;
        const { callWS } = hass;
        const covers = Array.from({ length: 30 }, (_, i) => ({
          title: `List ${i}`, media_class: 'playlist', media_content_id: 'library://playlist/2', media_content_type: 'music', can_play: true, can_expand: true,
          thumbnail: `/api/media_player_proxy/${i}`,
        }));
        hass.callWS = (msg) => (msg.media_content_id === 'playlists' ? Promise.resolve({ children: covers }) : callWS(msg));
      });
      const library = page.locator('home-music-library');
      const tab = (name: string) => library.locator('.bar nav button', { hasText: name }).click();
      const covers = () => library.locator('.tile').evaluateAll((tiles) => tiles.slice(0, 3).map((tile) => !!tile.querySelector('img')));
      await tab('Playlists');
      await library.locator('.tile img').nth(1).evaluate((cover) => cover.dispatchEvent(new Event('error')));
      assert.deepEqual(await covers(), [true, false, true]);
      await tab('Albums');
      await tab('Playlists');
      assert.deepEqual(await covers(), [true, false, true]);
      const list = library.locator('.list');
      const down = () => list.evaluate((el) => el.scrollTop);
      await list.evaluate((el) => { el.scrollTop = 60; });
      assert.equal(await down(), 60);
      await library.locator('.tt').nth(4).evaluate((name: HTMLElement) => name.click());
      await library.locator('.row').first().waitFor();
      assert.equal(await down(), 0);
    },
  },
  {
    name: 'the library starts with the playlists when Music Assistant has no recent music', scenario: 'music-rest',
    async check(page) {
      await page.evaluate(() => {
        const { card } = window.testCard();
        const { callWS } = card.hass;
        const copy = document.createElement('floorplan-panel-card') as typeof card;
        copy.setConfig({});
        copy.hass = { ...card.hass, callWS: (msg) => msg.type === 'call_service' ? Promise.reject(new Error('Unknown action')) : callWS(msg) };
        card.replaceWith(copy);
      });
      assert.equal(await page.locator('#rc-mu .rest-cover').count(), 0);
      await page.locator('#rc-mu .rest-tile', { hasText: 'All music' }).click();
      const library = page.locator('home-music-library');
      await library.locator('.tile').first().waitFor();
      assert.deepEqual(await library.locator('.bar nav button').allTextContents(), ['Playlists', 'Albums', 'Artists']);
      assert.equal(await library.locator('.bar [aria-pressed=true]').textContent(), 'Playlists');
      assert.equal(await library.locator('.tile').count(), 3);
    },
  },
  {
    name: 'beside the library a speaker takes over the music, and the record stays in place through updates', scenario: 'library',
    async check(page) {
      const picked = () => page.locator('.speakers [aria-pressed=true]').textContent();
      assert.deepEqual(await page.locator('.speakers button').allTextContents(), ['Lounge', 'Move to Study', 'Move to TV'], 'the playing queue can move');
      assert.equal(await picked(), 'Lounge');
      const kept = await page.evaluate(() => {
        const { card, root } = window.testCard();
        const id = 'media_player.demo_lounge_audio';
        const state = card.hass.states[id]!;
        const record = root.querySelector('.dk-disc');
        card.hass = { ...card.hass, states: { ...card.hass.states, [id]: { ...state, attributes: { ...state.attributes, volume_level: 0.7, media_title: 'Next Song' } } } };
        return [record === root.querySelector('.dk-disc'), window.testElement(root, '.deck .pl-n', HTMLElement).textContent, window.testElement(root, '.deck .pl-t', HTMLElement).textContent];
      });
      assert.deepEqual(kept, [true, '70%', 'Next Song']);
      await page.locator('.speakers button', { hasText: 'Study' }).click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['music_assistant.transfer_queue {"entity_id":"media_player.demo_speaker_2","source_player":"media_player.demo_lounge_audio","auto_play":true}']);
      await page.evaluate(() => {
        const { card } = window.testCard();
        const { states } = card.hass;
        const from = 'media_player.demo_lounge_audio';
        const to = 'media_player.demo_speaker_2';
        card.hass = { ...card.hass, states: { ...states, [from]: { ...states[from]!, state: 'idle' }, [to]: { ...states[to]!, state: 'playing' } } };
      });
      assert.equal(await picked(), 'Study');
    },
  },
  {
    name: 'a link to a tab opens it, and the plan has its size when Home shows', scenario: 'now',
    async check(page) {
      await page.evaluate(() => {
        const { card } = window.testCard();
        history.replaceState(null, '', '#lights');
        const copy = document.createElement('floorplan-panel-card') as typeof card;
        copy.setConfig({});
        copy.hass = card.hass;
        card.replaceWith(copy);
      });
      assert.equal(await page.locator('.head [aria-current=page]').textContent(), 'Lights');
      assert.ok(await page.locator('#lights-room').isVisible());
      assert.equal(await page.locator('#rv0').textContent(), '50%');
      assert.match(await page.locator('#sum1').textContent() ?? '', /./);
      await page.locator('.head [data-tab=home]').click();
      await page.waitForFunction(() => window.testElement(window.testCard().root, '#plan', HTMLElement).clientWidth > 300);
      assert.equal(await page.locator('.rchip').count(), 9);
    },
  },
  {
    name: 'an update in the middle of a press does not lose the tap on a room’s power button', scenario: 'room-living',
    async check(page) {
      await page.locator('#sheet .sh-head [data-light=switch]').hover(); // once the sheet has stopped sliding in
      await page.mouse.down();
      await page.evaluate(() => {
        const { card } = window.testCard();
        const h = card.hass;
        card.hass = { ...h, states: { ...h.states, 'sun.sun': { state: 'above_horizon', attributes: { elevation: 30, azimuth: 180 } } } };
      });
      await page.mouse.up();
      assert.equal(await page.evaluate(() => window.calls.length), 1);
    },
  },
  {
    name: 'the room replaces the rail with one-tap cleaning, preferred scenes and more', scenario: 'now',
    async check(page) {
      const idle = page.locator('#rc-mu:visible,#rc-wx:visible,#rc-act:visible');
      assert.equal(await idle.count(), 3);
      await page.locator('#rc1').click();
      assert.equal(await idle.count(), 0);
      const scenes = page.locator('#sheet [data-light=scene]:visible');
      assert.deepEqual(await scenes.allTextContents(), ['Chill', 'Energize', 'Concentrate']);
      const parts = (selector: string) => page.locator('#sh-body > *').evaluateAll((all, selector) => all.map((part) => !!part.querySelector(selector)), selector);
      assert.equal((await parts('.lamps+.scn')).indexOf(true), 0, 'right below the light');
      assert.equal((await parts('[data-act=cleanroom]')).at(-1), true, 'the robot is last');
      await page.locator('#sheet [data-act=cleanroom]').click();
      await scenes.first().click();
      assert.deepEqual(await page.evaluate(() => window.calls), [
        'xiaomi_miot.call_action {"entity_id":"vacuum.demo_robot_robot_cleaner","siid":2,"aiid":16,"params":["12"]}',
        'scene.turn_on {"entity_id":"scene.demo_living_room_chill_2"}',
      ]);
      await page.locator('.scn summary').click();
      assert.equal(await scenes.count(), 8);
      await page.locator('.head [data-tab=home]').click();
      assert.equal(await idle.count(), 3);
      assert.equal(await page.locator('#sheet.open').count(), 0);
    },
  },
  {
    name: 'a room on Home has one bar for its light, and the way to each of its lamps on the Lights tab', scenario: 'now',
    async check(page) {
      await page.locator('#rc6').click();
      assert.equal(await page.locator('#sheet .lvb').count(), 1);
      const link = page.getByRole('button', { name: 'Open Lights' });
      const { height } = await link.evaluate((el) => {
        const { top, bottom } = getComputedStyle(el, '::before');
        return { height: el.getBoundingClientRect().height - parseFloat(top) - parseFloat(bottom) };
      });
      assert.ok(height >= 32, `${height} pixels to tap`);
      await link.click();
      assert.equal(await page.locator('#sheet.open').count(), 0);
      assert.equal(await page.locator('#lights-room .rt b').textContent(), 'Bedroom');
      assert.ok(await page.locator('#lights-room .lvb').count() > 2, 'each lamp has a bar there');
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  {
    name: 'a room on Home keeps the bar of its only lamp while another one hides, because it is offline', scenario: 'room-balcony',
    async check(page) {
      assert.deepEqual(await page.locator('#sheet .lvb .lvb-n').allTextContents(), ['String lights']);
    },
  },
  {
    name: 'a room on Home says when none of its lamps answers', scenario: 'room-office-offline',
    async check(page) {
      assert.deepEqual(await page.locator('#sheet .lvb[inert]').evaluateAll((all) => all.map((bar) => bar.querySelector('.lvb-v')!.textContent)), ['Offline']);
    },
  },
  {
    name: 'a home without the Lights tab has each lamp in the room’s sheet, and no way to a tab that isn’t there', scenario: 'security',
    async check(page) {
      await page.locator('#rc6').dispatchEvent('click');
      assert.ok(await page.locator('#sheet .lvb').count() > 2);
      assert.equal(await page.locator('#sheet [data-shortcut]').count(), 0);
    },
  },
  {
    name: 'between any two functions of a room is the same line, and none above the first', scenario: 'now',
    async check(page) {
      const seen = new Set<string>();
      for (let i = 0; i < await page.locator('.rchip').count(); i++) {
        await page.locator(`#rc${i}`).dispatchEvent('click');
        const lines = await page.locator('#sh-body > *').evaluateAll((parts) => parts.map((part) => {
          const { borderTopWidth, borderTopColor, marginTop, paddingTop } = getComputedStyle(part);
          return [borderTopWidth, borderTopColor, marginTop, paddingTop].join(' ');
        }));
        if (!lines.length) continue;
        assert.match(lines[0]!, /^0px .* 0px 0px$/, `room ${i}`);
        for (const line of lines.slice(1)) seen.add(line);
      }
      assert.equal(seen.size, 1, [...seen].join('\n'));
      assert.match([...seen][0]!, /^1px/);
    },
  },
  {
    name: 'where kiosk mode hides the only button of Home Assistant’s menu, the map has one, and only there', scenario: 'phone',
    async check(page) {
      const menu = page.locator('.menu');
      const set = (values: Record<string, string>) => page.evaluate((values) => {
        for (const [name, value] of Object.entries(values)) document.documentElement.style.setProperty(name, value);
      }, values);
      const shows = (is: boolean) => menu.waitFor({ state: is ? 'visible' : 'hidden' });
      const size = page.viewportSize()!;
      try {
        // The map has to have made room for the bar: added and gone before that, it would never have been there. The tests'
        // clock runs animation frames by itself, whether something was drawn or not, so they say nothing.
        const room = await page.evaluate(() => window.testCard().card.style.getPropertyValue('--stH'));
        await set({ '--header-height': '56px' });
        await page.waitForFunction((room) => window.testCard().card.style.getPropertyValue('--stH') !== room, room);
        assert.ok(await menu.isHidden(), 'the top bar has it');
        await set({ '--kiosk-header-height': '0px' }); // kiosk mode may come after the card
        await shows(true);
        const box = await layoutBox(menu);
        assert.ok(box.width >= 44 && box.height >= 44 && box.x >= 0 && box.y >= 0, JSON.stringify(box));
        for (const other of ['.clock', '.sum', '.chips']) {
          const next = await layoutBox(page.locator(`.head ${other}`));
          assert.ok(next.x >= box.right - 8 && next.right <= size.width, `${other} has its place: ${JSON.stringify(next)}`);
        }
        await menu.click();
        assert.deepEqual(await page.evaluate(() => [window.events, window.calls]), [['menu'], []]);
        await page.setViewportSize({ width: 750, height: 800 });
        await shows(true);
        await page.setViewportSize({ width: 1024, height: 768 }); // Home Assistant shows its menu beside the page
        await shows(false);
        await page.setViewportSize(size);
        await shows(true);
        await set({ '--kiosk-sidebar-width': '0px' });
        await page.setViewportSize({ width: size.width, height: size.height - 1 });
        await shows(false); // the menu is hidden on purpose
      } finally {
        await set({ '--header-height': '', '--kiosk-header-height': '', '--kiosk-sidebar-width': '' });
        await page.setViewportSize(size);
      }
    },
  },
  {
    name: 'on a phone what is behind the sheet and the top bar is blurred, or not seen at all', scenario: 'phone-room',
    async check(page) {
      for (const part of ['#sheet.open', '.head']) {
        const { blur, color, image } = await page.locator(part).evaluate((el) => {
          const { backdropFilter, backgroundColor, backgroundImage } = getComputedStyle(el);
          return { blur: backdropFilter, color: backgroundColor, image: backgroundImage };
        });
        // The top bar has the sky of the page instead of a colour.
        assert.ok(blur.startsWith('blur') || color.startsWith('rgb(') || image.includes('linear-gradient'), `${part}: ${blur}, ${color}, ${image}`);
      }
    },
  },
  {
    name: 'the rest of the scenes come into view when they open, and an update moves nothing', scenario: 'phone',
    async check(page) {
      await page.locator('#rc1').dispatchEvent('click');
      const body = page.locator('#sh-body');
      const last = page.locator('#sheet .scn details [data-light=scene]').last();
      await page.locator('.scn summary').click();
      await page.waitForFunction(() => {
        const { root } = window.testCard();
        const box = window.testElement(root, '#sh-body', HTMLElement).getBoundingClientRect();
        const scene = [...root.querySelectorAll('#sheet .scn details [data-light=scene]')].at(-1)!.getBoundingClientRect();
        return scene.height > 0 && scene.bottom <= box.bottom + 1;
      });
      await body.evaluate((el) => { el.scrollTop = 0; });
      const lamps = await body.locator('.lamps').last().elementHandle();
      await setState(page, 'climate.demo_living_room_thermostat', 'off'); // draws the open sheet again
      await body.locator('[data-m=off][aria-pressed=true]').waitFor();
      assert.ok(await lamps!.evaluate((el) => el.isConnected), 'what is the same stays as it is');
      await page.waitForTimeout(300); // a scroll would have begun
      assert.equal(await body.evaluate((el) => el.scrollTop), 0);
      assert.ok(await last.isVisible(), 'they stay open');
    },
  },
  {
    name: 'on a phone the plan makes room for the sheet, so the room picked stays in view', scenario: 'now',
    async check(page) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('.compact.isport').first().waitFor();
      for (const room of [0, 6, 1]) {
        await page.locator('#rc' + room).dispatchEvent('click');
        // Until the sheet and the plan have moved, however busy the computer is.
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await page.waitForFunction(() => ['#sheet', '.main'].every((part) => !window.testCard().root.querySelector(part)!.getAnimations().length), undefined, { timeout: 5000 });
        const [name, sheet, head] = await Promise.all(['#rc' + room, '#sheet', '.head'].map((part) => page.locator(part).boundingBox()));
        assert.ok(name!.y > head!.y + head!.height - 1 && name!.y + name!.height < sheet!.y, `${room}: ${JSON.stringify([name, sheet])}`);
        assert.ok(sheet!.height <= 844 * .67);
      }
      await page.locator('#sheet .x').click();
      assert.equal(await page.evaluate(() => window.testCard().card.style.getPropertyValue('--lift')), '0px');
    },
  },
  {
    name: 'holding a lamp on the plan opens its panel, with the controls of the room', scenario: 'now',
    async check(page) {
      await page.locator('.head [data-tab=lights]').click();
      const lamp = (await page.locator('#fx1-0').boundingBox())!;
      await page.mouse.move(lamp.x + lamp.width / 2, lamp.y + lamp.height / 2);
      await page.mouse.down();
      await page.locator('.adjust').waitFor();
      await page.mouse.up();
      const panel = (await page.locator('.adjust').boundingBox())!, plan = (await page.locator('#plan').boundingBox())!;
      assert.ok(panel.x >= plan.x + plan.width, 'it lies beside the plan, where the light is seen to change');
      await page.setViewportSize({ width: 768, height: 1024 });
      await page.waitForFunction(() => window.testCard().root.querySelector('.adjust')!.getBoundingClientRect().bottom === innerHeight - 8, null);
      await page.setViewportSize({ width: 1400, height: 900 });
      await page.locator('.adjust [data-light=details]').click();
      assert.equal(await page.locator('.adjust').count(), 0);
      const [event] = await page.evaluate(() => window.events);
      assert.match(event ?? '', /^more-info light\./);
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  {
    name: 'a curtain’s name never breaks inside a word, however narrow the panel, and the bars beside it stay together', scenario: 'room-bedroom',
    async check(page) {
      await page.locator('.each summary').click();
      const wrong = () => {
        const rows = Array.from(window.testCard().root.querySelectorAll('.how-open'));
        const lines = (boxes: Iterable<DOMRect>) => new Set(Array.from(boxes, ({ top }) => Math.round(top))).size;
        const problems = rows.flatMap((row) => {
          const [name, bars] = Array.from(row.children) as [Element, Element];
          const text = document.createRange();
          text.selectNodeContents(name);
          const words = name.textContent!.trim().split(/\s+/).length;
          const buttons = row.closest('.kv')!.querySelector('.btns')!.getBoundingClientRect();
          return [
            ...(lines(text.getClientRects()) > words ? [`"${name.textContent}" has ${lines(text.getClientRects())} lines`] : []),
            ...(lines(Array.from(bars.children, (bar) => bar.getBoundingClientRect())) > 1 ? ['its bars are apart'] : []),
            ...(bars.lastElementChild!.getBoundingClientRect().right > buttons.left ? ['its bars are under the buttons'] : []),
          ];
        });
        return rows.length === 3 ? problems : [`${rows.length} rows`];
      };
      for (const [width, height, text] of [[1400, 900, 1], [1024, 768, 1], [390, 844, 1], [360, 740, 1.5]] as const) {
        await page.setViewportSize({ width, height });
        if (text > 1) await largerText(page, text);
        await page.waitForFunction(`!(${wrong})().length`).catch(() => {}); // the panel has settled
        assert.deepEqual(await page.evaluate(wrong), [], `${width} × ${height}, text × ${text}`);
      }
    },
  },
  {
    name: 'a curtain shows on the plan and beside its buttons, in linen and in the blue of what is on', scenario: 'room-bedroom',
    async check(page) {
      const looks = await page.evaluate(() => {
        const { root } = window.testCard();
        const channels = (colour: string) => (/^(none|rgba\(0, 0, 0, 0\))$/.test(colour) ? null : colour.match(/[\d.]+/g)!.slice(0, 3).map(Number));
        const [cloth, bar] = [root.querySelector('.curt .cloth')!, root.querySelector('.mini i')!].map((el) => getComputedStyle(el));
        return { cloth: channels(cloth!.stroke), bar: channels(bar!.backgroundColor) };
      });
      const [cloth, bar] = [looks.cloth ?? [], looks.bar ?? []] as [number[], number[]];
      assert.ok(cloth[0]! > cloth[1]! && cloth[1]! > cloth[2]!, `the cloth is ${cloth}`);
      assert.ok(bar[2]! > bar[1]! && bar[1]! > bar[0]!, `the bar is ${bar}`);
    },
  },
  {
    name: 'one row moves both curtains, and each has its own a tap away', scenario: 'room-bedroom',
    async check(page) {
      const open = page.locator('#sheet [data-s="cover.open_cover"]:visible');
      assert.equal(await open.count(), 1);
      await open.click();
      await page.locator('.each summary').click();
      assert.equal(await open.count(), 3);
      await open.nth(2).click();
      assert.deepEqual(await page.evaluate(() => window.calls), [
        'cover.open_cover {"entity_id":["cover.demo_curtain","cover.demo_curtain_2"]}', 'cover.open_cover {"entity_id":"cover.demo_curtain_2"}',
      ]);
    },
  },
  {
    name: 'chores picks rooms on the map and cleans them with one command, then follows the robot', scenario: 'now',
    async check(page) {
      const robot = (state: string, status: string) => page.evaluate(({ state, status }) => {
        const { card } = window.testCard();
        const h = card.hass;
        card.hass = { ...h, states: { ...h.states, 'vacuum.demo_robot_robot_cleaner': { state, attributes: {} }, 'sensor.demo_robot_status': { state: status } } };
      }, { state, status });
      const go = page.locator('[data-cl=go]');
      await page.locator('#rc4').click(); // the bathroom's sheet: it is the first pick
      await page.locator('.head [data-tab=chores]').click();
      assert.equal(await page.evaluate(() => location.hash), '#chores');
      assert.equal(await page.locator('#sheet.open').count(), 0);
      assert.equal(await go.textContent(), 'Clean bathroom');
      await page.locator('#fl-5').dispatchEvent('click');
      assert.equal(await go.textContent(), 'Clean 2 rooms');
      assert.equal(await page.locator('.cl-what > span').textContent(), 'Bathroom and office');
      assert.deepEqual(await page.locator('.rchip.chosen .n').allTextContents(), ['Bathroom', 'Office']);
      await page.locator('#rc8').dispatchEvent('click'); // the balcony
      assert.match(await page.locator('.toast.on').textContent() ?? '', /doesn’t clean the balcony/);
      await go.click();
      const calls = await page.evaluate(() => window.calls);
      assert.equal(calls.length, 1);
      assert.match(calls[0]!, /"aiid":16,"params":\["\d+,\d+"\]/);
      await robot('cleaning', 'sweeping');
      assert.deepEqual(await page.locator('.cl-go button').allTextContents(), ['Pause', 'Send home']);
      await page.locator('#rc0').click();
      assert.equal(await page.locator('.rchip.chosen').count(), 2, 'no new picks while it cleans');
      await robot('docked', 'gochargebuildingmap'); // the vacuum says so before it is there
      assert.deepEqual(await page.locator('.cl-go button').allTextContents(), ['On its way home']);
      assert.ok(!(await page.locator('.cl-top').textContent())!.includes('On the dock'));
      await robot('returning', 'charging'); // and later than the status
      assert.equal(await go.textContent(), 'Clean everywhere');
      await page.evaluate(() => { window.calls = []; });
      await go.click();
      await go.click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['vacuum.start {"entity_id":"vacuum.demo_robot_robot_cleaner"}']);
      await page.evaluate(() => history.back());
      await page.waitForFunction(() => !window.testCard().card.classList.contains('chores'));
      assert.equal(await page.locator('.head [aria-current=page]').textContent(), 'Home');
      assert.equal(await page.locator('.rchip.chosen,.rchip[aria-pressed]').count(), 0);
      assert.ok(await page.locator('#rc-mu').isVisible());
    },
  },
  {
    name: 'chores picks two map rooms the robot knows as one together, and waits for the dock', scenario: 'now',
    async check(page) {
      await page.evaluate(() => window.changeHome({ 'devices.0.rooms.hallway': 12 })); // the living room's number
      await page.locator('#bd-robot').click(); // the dock on the map opens Chores
      await page.locator('#rc2').click(); // the hallway
      assert.equal(await page.locator('.cl-what > span').textContent(), 'Living room and hallway');
      assert.equal(await page.locator('[data-cl=go]').textContent(), 'Clean living room and hallway');
      await page.locator('[data-cl=go]').click();
      await page.evaluate(() => {
        const { card } = window.testCard();
        const h = card.hass;
        card.hass = { ...h, states: { ...h.states, 'sensor.demo_robot_status': { state: 'stationworking' } } };
      });
      assert.match(await page.locator('.cl-sub').textContent() ?? '', /Getting ready to clean/);
      assert.deepEqual(await page.locator('.cl-go button').allTextContents(), ['Send home']);
      await page.locator('.cl [data-cl=settings]').click();
      assert.ok(await page.locator('#wpop dashboard-robot-panel .set').first().isVisible());
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#wpop.open').count(), 0);
    },
  },
  {
    name: 'compact controls fit through folding and rotation', scenario: 'offline',
    async check(page) {
      await page.locator('.head [data-tab=climate]').click();
      await page.locator('[data-climate=metric][data-v=humidity]').click();
      for (const [width,height] of [[360,740],[480,620],[680,420],[844,390],[360,740]] as const) {
        await page.setViewportSize({width,height});
        await page.waitForFunction(() => {
          const { card } = window.testCard();
          // To tap something in Firefox, Playwright scrolls the card sideways, to where its closed sheet waits.
          return !card.scrollLeft && card.classList.contains('compact') &&
            card.classList.contains('isport') === (innerHeight > innerWidth * 1.15) &&
            card.classList.contains('narrow') === (innerWidth < 600);
        });
        assert.ok(await page.locator('#time').isVisible());
        const bar = width < 600 ? '.low' : '.head';
        for (const selector of [bar + ' [data-tab=home]', bar + ' [data-tab=chores]', '#alc', '[data-climate=raise]', '[data-climate=metric][data-v=humidity]']) {
          const box = await layoutBox(page.locator(selector));
          assert.ok(box.height >= 44 && box.x >= 0 && box.right <= width, selector + ' at ' + width + ' ' + JSON.stringify(box));
        }
        assert.equal(await page.locator('#rv0').textContent(), 'Unknown');
        assert.equal(await page.locator('#plan.sensors').count(), 1);
      }
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  {
    name: 'the panel is beside the plan, or slides over it while the plan keeps its place on every tab', scenario: 'now', finger: true,
    async check(page) {
      const box = async (part: string) => (await page.locator(part).boundingBox())!;
      const place = async (part: string) => { const { x, y, width, height } = await box(part); return [x, y, width, height].map(Math.round); };
      for (const [width, height] of [[360, 740], [884, 752], [752, 884], [690, 830], [660, 600], [830, 690], [390, 844]] as const) {
        await page.setViewportSize({ width, height });
        const phone = width < 600;
        const below = phone || width < 750 || height > width;
        await page.waitForFunction(({ below, phone, width }) => {
          const { card, root } = window.testCard();
          const [stage, plan] = ['#stage', '#plan'].map((part) => root.querySelector(part)!);
          return card.clientWidth === width && card.classList.contains(phone ? 'isport' : 'medium') && card.classList.contains('stacked') === (below && !phone)
            // The plan has been fitted to the new size: it touches two sides of its place.
            && Math.abs(Math.min(stage!.clientWidth - plan!.clientWidth, stage!.clientHeight - plan!.clientHeight)) <= 1;
        }, { below, phone, width });
        await page.locator('#root').evaluate((el) => { el.scrollTop = 0; });
        const [plan, rail] = [await box('#plan'), await box('#rail')];
        assert.ok(below ? rail.y >= plan.y + plan.height - 1 : rail.x >= plan.x + plan.width - 1 && plan.y >= 0, `${width} × ${height}`);
        assert.equal((await box('#rc-mu .pl')).width, (await box('#rc-act')).width);
        const home = await place('#plan');
        for (const tab of ['lights', 'climate', 'chores', 'home']) {
          await page.locator(`[data-tab=${tab}]:visible`).click();
          assert.deepEqual(await place('#plan'), home, `${tab} at ${width} × ${height}`);
        }
        if (!below) continue;
        await swipe(page, '#rail', [.5, 20 / rail.height], [.5, -80 / rail.height]); // up, from the panel's edge over the plan
        await page.waitForFunction(() => window.testCard().root.querySelector('#root')!.scrollTop > 20);
        assert.deepEqual(await place('#plan'), home, 'pinned');
        assert.ok((await box('#rail')).y < rail.y - 20, 'the panel has slid over it');
        assert.ok((await box('#time')).y >= 0);
      }
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  {
    name: 'a map reconfigured and reattached still routes a nested alert tap exactly once',
    scenario: 'alerts',
    async check(page) {
      await page.evaluate(() => {
        const { card, root } = window.testCard();
        card.remove();
        card.setConfig({});
        document.body.appendChild(card);
        window.events.length = 0;
        window.testElement(root, '#alc ha-icon', HTMLElement).click();
      });
      const rows = page.locator('dialog[open] .warning-list button');
      assert.equal(await rows.count(), 9);
      assert.equal(await rows.getByText(/jammed/).count(), 1);
      assert.equal(await rows.first().innerText(), 'Smoke detected · Hallway');
      assert.equal(await rows.last().innerText(), 'Laundry waiting');
      assert.deepEqual(await page.evaluate(() => window.events), []);
      await rows.first().click();
      assert.equal(await page.locator('dialog[open]').count(), 0);
      assert.deepEqual(await page.evaluate(() => window.events), ['more-info binary_sensor.demo_smoke_detector_smoke']);
    },
  },
  {
    name: 'warnings refresh in place and Escape dismisses the list',
    scenario: 'alerts',
    async check(page) {
      await page.locator('#alc').click();
      await page.evaluate(() => {
        const { card } = window.testCard();
        const h = card.hass;
        card.hass = { ...h, states: { ...h.states, 'binary_sensor.demo_smoke_detector_smoke': { state: 'off' } } };
      });
      const rows = page.locator('dialog[open] .warning-list button');
      assert.equal(await rows.count(), 8);
      assert.equal(await rows.getByText('Smoke detected').count(), 0);
      await page.keyboard.press('Escape');
      await page.locator('dialog[open]').waitFor({ state: 'detached' });
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  {
    name: 'warnings open the selected room or laundry without toggling devices',
    scenario: 'alerts',
    async check(page) {
      const pill = page.locator('#alc');
      await pill.click();
      await page.locator('[data-warningroom]').first().click();
      assert.equal(await page.locator('#sheet.open').count(), 1);
      await pill.click();
      await page.locator('dialog [data-wash]').click();
      assert.equal(await page.locator('.head [aria-current=page]').textContent(), 'Chores');
      assert.equal(await page.locator('#sheet.open').count(), 0);
      assert.ok(await page.locator('#chore-wash [data-machine=washer]').isVisible());
      await pill.click();
      await page.locator('dialog button').filter({ hasText: 'Vacuum’s map has changed' }).click();
      await page.locator('dialog[open] home-settings-card').waitFor(); // the settings say more, over the map
      assert.deepEqual(await page.evaluate(() => [window.events, window.calls]), [[], []]);
    },
  },
  {
    name: 'empty map background closes a sheet while a room tap switches rooms',
    scenario: 'room-living',
    async check(page) {
      await page.locator('#rc2').dispatchEvent('click');
      assert.equal(await page.locator('#sheet.open').count(), 1);
      await page.locator('svg.map').dispatchEvent('click');
      assert.equal(await page.locator('#sheet.open').count(), 0);
      assert.equal(await page.locator('#sheet [data-light=bar]').count(), 0);
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  },
  // Firefox paints a whole SVG again, on the processor, for each frame in which something in it moves.
  ...Object.entries({ 'weather-snowing-wind': ['ripple', 'warm'], townhouse: ['twinkle'] }).map(([scenario, expected]) => ({
    name: `${scenario}: what moves on its own on the plan is in no drawing that also holds what is still`, scenario,
    async check(page: Page) {
      const moving = await page.evaluate(() => {
        const { root } = window.testCard();
        return root.querySelector('#plan')!.getAnimations({ subtree: true }).flatMap((animation) => {
          const { effect } = animation;
          if (!(animation instanceof CSSAnimation) || !(effect instanceof KeyframeEffect) || effect.getTiming().iterations !== Infinity) return [];
          return [{ name: animation.animationName, still: !!effect.target?.closest('.plan>:is(.map,.furniture,.walls)') }];
        });
      });
      assert.deepEqual(moving.filter(({ still }) => still), []);
      for (const name of expected) assert.ok(moving.some((one) => one.name === name), `${name} is missing: ${[...new Set(moving.map((one) => one.name))].join(', ')}`);
    },
  })),
  {
    name: 'the light and the colour of the room show through every piece of furniture, and a tap reaches the floor below', scenario: 'now',
    async check(page) {
      // All of them on one spot. Only a Christmas tree hides the floor.
      const furniture = Object.keys(SYMBOLS).filter((symbol) => symbol !== 'christmas-tree').map((symbol) => ({ symbol, at: [470, 690] }));
      await page.evaluate((furniture) => window.changeHome({ 'plan.floors.0.furniture': furniture }), furniture);
      const { covered, soft, hit } = await page.evaluate(() => {
        const { root } = window.testCard();
        const looks = Array.from(root.querySelectorAll('.furniture .f'), (el) => getComputedStyle(el).fill);
        const map = window.testElement(root, '.map>g', SVGGElement);
        const at = new DOMPoint(430, 705).matrixTransform(map.getScreenCTM()!);
        return {
          covered: looks.filter((fill) => fill.startsWith('rgb')).map((fill) => Number(/^rgba.*, ([\d.]+)\)$/.exec(fill)?.[1] ?? 1)),
          soft: looks.some((fill) => fill.includes('#furniture-soft'))
            && Array.from(root.querySelectorAll('#furniture-soft stop'), (stop) => Number(getComputedStyle(stop).stopOpacity)),
          hit: root.elementFromPoint(at.x, at.y)?.classList.contains('floor'),
        };
      });
      assert.ok(covered.length > 100 && Math.max(...covered) < 0.4, `one covers ${Math.max(...covered)}`);
      assert.ok(soft && soft.length === 2 && Math.max(...soft) < 0.3);
      assert.equal(hit, true);
    },
  },
  {
    name: 'a tap reaches the floor through the tub, the snow and the walls’ drawing, and a curtain takes its own', scenario: 'weather-snowing-wind',
    async check(page) {
      const hit = await page.evaluate(() => {
        const { root } = window.testCard();
        const at = (el: SVGGraphicsElement, x: number, y: number) => {
          const place = new DOMPoint(x, y).matrixTransform(el.getScreenCTM()!);
          const found = root.elementFromPoint(place.x, place.y);
          return found?.closest('[data-cover]')?.getAttribute('data-cover') ?? found?.getAttribute('class');
        };
        const curtain = window.testElement(root, '.curt .fold', SVGPathElement);
        const middle = curtain.getPointAtLength(curtain.getTotalLength() / 2);
        const tub = window.testElement(root, '#tub', SVGCircleElement);
        const [x, y, r] = ['cx', 'cy', 'r'].map((name) => Number(tub.getAttribute(name))) as [number, number, number];
        return [at(tub, x, y + 0.9 * r), at(curtain, middle.x, middle.y) === curtain.closest('.curt')?.getAttribute('data-cover')];
      });
      assert.deepEqual(hit, ['floor', true]);
    },
  },
  {
    name: 'a curtain that only says when it starts and stops moves in between, for as long as it takes, and ends where it says', scenario: 'now',
    async check(page) {
      const seen = await page.evaluate(async () => {
        const { card, root } = window.testCard();
        const fold = window.testElement(root, '#ct-curtain-1 .fold', SVGPathElement);
        /** How far the cloth reaches now, of its 105. */
        const reach = () => Math.round(fold.getBBox().width);
        const says = (state: string, position: number, ago = 0) => {
          const h = card.hass, at = new Date(Date.now() - ago * 1e3).toISOString();
          const attributes = { device_class: 'curtain', current_position: position };
          card.hass = { ...h, states: { ...h.states, 'cover.demo_curtain': { state, attributes, last_changed: at, last_updated: at } } };
        };
        const moves = () => fold.getAnimations().map((animation) => [animation.effect!.getTiming().duration, animation.effect!.getTiming().easing] as const);
        const go = (ms: number) => { for (const animation of root.querySelector('#ct-curtain-1')!.getAnimations({ subtree: true })) animation.currentTime = ms; };
        const open = reach();
        says('closing', 100);
        const closing = moves();
        go(5000);
        const half = reach();
        says('closed', 0);
        const arrived = moves();
        go(10_000);
        const closed = reach();
        says('opening', 0);
        go(3000);
        says('open', 30); // stopped on the way
        const stopped = moves();
        go(800);
        const rest = reach();
        // A plan that is drawn while it is on its way: it goes on from where it is by now.
        for (const part of root.querySelectorAll('#ct-curtain-1 :is(.cloth,.fold)')) part.setAttribute('d', '');
        fold.getBBox();
        says('opening', 0, 4);
        const late = [Math.round(Number(moves()[0]?.[0]) / 1e3), reach()];
        if (!CSS.supports('d', 'path("M0 0")')) return { fallback: true, open, closed, rest, closing };
        return { open, closing, half, arrived, closed, stopped, rest, late };
      });
      if ('fallback' in seen) return assert.deepEqual(seen, { fallback: true, open: 23, closed: 105, rest: 80, closing: [] });
      assert.deepEqual(seen, {
        open: 23, closing: [[10_000, 'linear']], half: 64, arrived: [[10_000, 'linear']], closed: 105, stopped: [[800, 'ease']], rest: 80, late: [6, 72],
      });
    },
  },
  {
    name: 'a curtain that Lights hides takes no tap there', scenario: 'lights',
    async check(page) {
      const curtains = () => page.locator('.curt').evaluateAll((all) => all.map((el) => getComputedStyle(el).pointerEvents));
      assert.deepEqual(await curtains(), ['none', 'none']);
      await page.locator('[data-tab=home]').first().click();
      assert.deepEqual(await curtains(), ['auto', 'auto'], 'on Home a tap moves it');
    },
  },
  {
    name: 'washer animates only the clothes and stops on pause',
    scenario: 'day-busy',
    async check(page) {
      const animations = await page.evaluate(() => {
        const { card, root } = window.testCard();
        const badge = window.testElement(root, '#bd-washer', HTMLElement);
        const moving = badge.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation && a.animationName === 'spin');
        const targets = moving.map((a) => a.effect instanceof KeyframeEffect && a.effect.target?.matches('.drum'));
        const id = 'sensor.demo_washing_machine_operation_state';
        const h = card.hass;
        card.hass = { ...h, states: { ...h.states, [id]: { state: 'pause' } } };
        return [targets, !!badge.querySelector('.drum')];
      });
      assert.deepEqual(animations, [[true], false]);
    },
  },
  {
    name: 'every way to the washer leads to Chores, with all its controls in view', scenario: 'day-busy',
    async check(page) {
      const washer = page.locator('#chore-wash [data-machine=washer]');
      const inView = () => page.waitForFunction(() => {
        const { root } = window.testCard();
        const box = root.querySelector('dashboard-laundry-panel')?.shadowRoot?.querySelector('[data-machine=washer]')?.getBoundingClientRect();
        const low = root.querySelector('.low')!.getBoundingClientRect();
        return box && box.top >= 0 && box.bottom <= (low.height ? low.top : innerHeight);
      });
      for (const [width, height] of [[1400, 900], [884, 752], [390, 844]] as const) {
        await page.setViewportSize({ width, height });
        await page.waitForFunction((narrow) => window.testCard().card.classList.contains('narrow') === narrow, width < 600);
        for (const way of ['#bd-washer', '#rc7']) {
          await page.locator('[data-tab=home]:visible').click();
          assert.equal(await washer.isVisible(), false);
          await page.locator(way).click();
          assert.equal(await page.locator('[aria-current=page]:visible').textContent(), 'Chores');
          await inView(); // it scrolls there
          assert.equal(await washer.evaluate((el) => el.scrollWidth - el.clientWidth), 0);
        }
      }
      assert.equal(await washer.locator('[data-a=wpower],[data-a=wstart]').count(), 0);
      assert.ok(await washer.locator('[data-a=wpause]').isVisible());
    },
  },
  {
    name: 'a home with appliances and no robot has Chores for them', scenario: 'now',
    async check(page) {
      await page.evaluate(() => {
        const settings = structuredClone(window.settings) as { devices: { kind: string }[] };
        settings.devices = settings.devices.filter(({ kind }) => kind !== 'vacuum');
        return window.changeHome({ devices: settings.devices });
      });
      const tab = page.locator('.head [data-tab=chores]');
      assert.equal(await tab.locator('ha-icon').getAttribute('icon'), 'mdi:washing-machine');
      await tab.click();
      assert.ok(await page.locator('#chore-wash [data-machine=washer]').isVisible());
      assert.equal(await page.locator('#chore-vac').isVisible(), false);
      await page.locator('#rc0').click(); // no robot to pick it for
      assert.equal(await page.locator('.toast.on').count(), 0);
      await page.evaluate(() => window.changeHome({ devices: null }));
      assert.equal(await page.locator('.head [data-tab=chores]').count(), 0);
    },
  },
  {
    name: 'Security is only there for a home that lists it, and its rooms open as on Home', scenario: 'security',
    async check(page) {
      const tab = page.locator('.head [data-tab=security]');
      assert.equal(await tab.getAttribute('aria-current'), 'page');
      assert.deepEqual(await page.locator('#rail>:visible').evaluateAll((cards) => cards.map(({ id }) => id)), ['device-tab']);
      await page.locator('#rc0').click();
      assert.equal(await page.locator('#sheet.open').count(), 1);
      await page.locator('.head [data-tab=home]').click();
      assert.equal(await page.locator('#device-tab').isVisible(), false);
      await page.evaluate(() => window.changeHome({ 'home.tabs': null }));
      assert.equal(await tab.count(), 0);
      assert.equal(await page.locator('.head [data-tab=chores]').count(), 1);
    },
  },
  {
    name: 'a home that leaves Chores out shows the details of its washer and robot instead, also from the washer’s room', scenario: 'now',
    async check(page) {
      await page.evaluate(() => window.changeHome({ 'home.tabs': ['home', 'lights'] }));
      for (const marker of ['#bd-washer', '#rc7', '#sheet [data-wash]', '#sheet [data-act=close]', '#bd-robot']) await page.locator(marker).click();
      assert.equal(await page.locator('.head [aria-current=page]').textContent(), 'Home');
      assert.deepEqual(await page.evaluate(() => window.events), [
        'more-info sensor.demo_washing_machine_operation_state', 'more-info sensor.demo_washing_machine_operation_state', 'more-info vacuum.demo_robot_robot_cleaner',
      ]);
    },
  },
  {
    name: 'the player follows each changed attribute, and its cover or a held speaker opens the library',
    scenario: 'day-busy',
    async check(page) {
      const result = await page.evaluate(() => {
        const { card, root } = window.testCard();
        const id = 'media_player.demo_lounge_audio';
        const change = (patch: Record<string, unknown>) => {
          const h = card.hass;
          const s = h.states[id];
          if (!s) throw new Error('Missing fake speaker state');
          card.hass = { ...h, states: { ...h.states, [id]: { ...s, attributes: { ...s.attributes, ...patch } } } };
        };
        const text = (selector: string) => window.testElement(root, '#rc-mu ' + selector, HTMLElement).textContent ?? '';
        const before = text('.pl-dur');
        change({ media_duration: 600 });
        const durationChanged = text('.pl-dur') !== before;
        change({ media_artist: 'Test Artist' });
        const artist = text('.pl-s');
        const shuffle = () => window.testElement(root, '#rc-mu [data-pl=shuf]', HTMLButtonElement);
        shuffle().click();
        change({ shuffle: true });
        return { durationChanged, artist, active: shuffle().classList.contains('on') };
      });
      assert.match(result.artist, /Test Artist/);
      assert.ok(result.durationChanged);
      assert.ok(result.active);
      assert.deepEqual(await page.evaluate(() => window.calls), ['media_player.shuffle_set {"entity_id":"media_player.demo_lounge_audio","shuffle":true}']);
      const library = page.locator('home-music-library');
      await page.locator('#rc-mu .pl-art').click();
      assert.ok(await library.isVisible());
      assert.ok(await page.locator('#media-deck').isVisible());
      assert.equal(await page.locator('#rc-mu:visible,#rc-wx:visible').count(), 0, 'the player has the panel');
      await page.keyboard.press('Escape');
      await library.waitFor({ state: 'detached' });
      const speaker = (await page.locator('#spk-lounge-speaker').boundingBox())!;
      await page.mouse.move(speaker.x + speaker.width / 2, speaker.y + speaker.height / 2);
      await page.mouse.down();
      await library.waitFor();
      await page.mouse.up();
      await page.locator('.head [data-tab=home]').click();
      await library.waitFor({ state: 'detached' });
      await page.evaluate(() => window.changeHome({ [`devices.${(window.settings as { devices: { id: string }[] }).devices.findIndex(({ id }) => id === 'lounge-speaker')}.module`]: null }));
      await page.locator('#rc-mu .pl-art').click();
      assert.deepEqual(await page.evaluate(() => window.events.filter((e) => e.startsWith('more'))), ['more-info media_player.demo_lounge_audio'], 'a player without a library');
    },
  },
  {
    name: 'Home has no button for the robot, and in Chores a whole clean needs a second tap, sending it home does not', scenario: 'now',
    async check(page) {
      assert.equal(await page.locator('#rail button:visible', { hasText: /vacuum|robot/i }).count(), 0);
      await page.locator('.head [data-tab=chores]').click();
      const button = page.locator('[data-cl=go]');
      await button.click();
      assert.match(await button.textContent() ?? '', /Tap again/);
      assert.deepEqual(await page.evaluate(() => window.calls), []);
      await button.click();
      await page.evaluate(() => {
        const { card } = window.testCard();
        const h = card.hass, id = 'vacuum.demo_robot_robot_cleaner';
        card.hass = { ...h, states: { ...h.states, [id]: { ...h.states[id]!, state: 'cleaning' } } };
      });
      assert.equal(await page.locator('#bd-robot .lbl').textContent(), 'Cleaning');
      await page.locator('[data-cl=home]').click();
      assert.deepEqual(await page.evaluate(() => window.calls), [
        'vacuum.start {"entity_id":"vacuum.demo_robot_robot_cleaner"}', 'vacuum.return_to_base {"entity_id":"vacuum.demo_robot_robot_cleaner"}',
      ]);
    },
  },
  {
    name: 'the headline is for news: a hot tub that heats goes to the second line', scenario: 'day-busy',
    async check(page) {
      const now = await page.evaluate(() => Date.now());
      const lines: string[] = [];
      for (let turn = 0; turn < 8; turn++) {
        await page.clock.setFixedTime(new Date(now + turn * 8000)); // the second line changes every 8 seconds
        lines.push(...await page.evaluate((turn) => {
          const { card, root } = window.testCard();
          const h = card.hass;
          const quiet = Object.fromEntries(Object.entries(h.states).filter(([id]) => !/washing_machine|robot/.test(id)));
          card.hass = { ...h, states: { ...quiet, 'sun.sun': { state: 'above_horizon', attributes: { elevation: 3, azimuth: 180 + turn } } } };
          return ['#sum1', '#sum2'].map((line) => window.testElement(root, line, HTMLElement).textContent ?? '');
        }, turn));
      }
      assert.ok(!lines.some((line) => /heating\.$/.test(line)), lines.join());
      assert.ok(lines.includes('Hot tub is heating'), lines.join());
    },
  },
  {
    name: 'the second line says that guest mode is on, and nothing about it when it is off', scenario: 'now',
    async check(page) {
      const now = await page.evaluate(() => Date.now());
      const linesWith = async (state: string) => {
        const lines: string[] = [];
        for (let turn = 0; turn < 6; turn++) {
          await page.clock.setFixedTime(new Date(now + turn * 8000)); // the second line changes every 8 seconds
          lines.push(await page.evaluate(({ state, turn }) => {
            const { card, root } = window.testCard();
            const h = card.hass, id = 'input_boolean.demo_guest_mode';
            card.hass = { ...h, states: { ...h.states, [id]: { state, attributes: { turn } } } };
            return window.testElement(root, '#sum2', HTMLElement).textContent ?? '';
          }, { state, turn }));
        }
        return lines;
      };
      const on = await linesWith('on');
      assert.ok(on.includes('Guest mode on') && on.some((line) => line !== 'Guest mode on'), on.join());
      for (const state of ['off', 'unavailable']) {
        const lines = await linesWith(state);
        assert.ok(!lines.some((line) => /guest/i.test(line)), lines.join());
      }
    },
  },
  {
    name: 'the heart says how many things need attention, without the ones the home ignores', scenario: 'now',
    async check(page) {
      const chip = page.locator('#alc');
      const batteries = (ids: string[]) => page.evaluate((ids) => {
        const { card } = window.testCard();
        const more = Object.fromEntries(ids.map((id) => [id, { state: '5', attributes: { device_class: 'battery', friendly_name: id } }]));
        card.hass = { ...card.hass, states: { 'sun.sun': card.hass.states['sun.sun']!, ...more } };
      }, ids);
      await batteries(['sensor.one', 'sensor.two']);
      await page.evaluate(() => window.changeHome({ devices: [], 'home.outside': null })); // no other warnings
      await batteries(['sensor.one', 'sensor.two']);
      assert.equal(await chip.textContent(), '2');
      assert.equal(await chip.getAttribute('aria-label'), 'Home health: 2 need attention');
      await page.evaluate(() => window.changeHome({ 'home.ignored_findings': ['sensor.one'] }));
      assert.equal(await chip.textContent(), '1');
    },
  },
  {
    name: 'each floor has its own rooms and devices, and a warning leads to the right one', scenario: 'townhouse',
    async check(page) {
      const names = () => page.locator('.rchip .n').allTextContents();
      assert.deepEqual(await names(), ['Hall', 'Kitchen', 'Living room', 'Garage', 'Garden']);
      assert.equal(await page.locator('#bd-robot-down').count(), 1);
      assert.equal(await page.locator('#time').textContent().then((t) => t?.replace(/\s/g, ' ')), '10:20 AM');
      await page.locator('[data-floor=upper]').click();
      assert.deepEqual(await names(), ['Bathroom', 'Study', 'Landing', 'Bedroom', 'Kids’ room']);
      assert.equal(await page.locator('#bd-robot-down').count(), 0);
      assert.match(await page.locator('#bd-robot-up .lbl').textContent() ?? '', /Cleaning/);
      assert.match(await page.locator('#rv3').textContent() ?? '', /66\.4°/);
      await page.locator('[data-floor=ground]').click();
      await page.locator('#alc').click();
      assert.deepEqual(await page.locator('.warning-list button').allTextContents(), ['Smoke detector offline · Landing', 'Cat feeder · Bowl is empty']);
      await page.keyboard.press('Escape');
      await page.evaluate(() => {
        const { card } = window.testCard();
        card.hass = { ...card.hass, states: { ...card.hass.states, 'climate.upstairs': { state: 'unavailable' } } };
      });
      await page.locator('#alc').click();
      await page.locator('.warning-list button', { hasText: 'Bedroom thermostat offline' }).click();
      assert.equal(await page.locator('#sheet.open .ttl').textContent().then((t) => t?.startsWith('Bedroom')), true);
      assert.equal(await page.locator('.floors [aria-pressed=true]').getAttribute('title'), 'Upstairs');
    },
  },
  {
    name: 'a device of no kind is commanded from its room, on the second tap', scenario: 'townhouse-kitchen',
    async check(page) {
      const feed = page.locator('#sh-body [data-act=press]');
      assert.deepEqual(await feed.allTextContents(), ['Feed now']);
      await feed.click();
      assert.equal(await feed.textContent(), 'Tap again');
      assert.deepEqual(await page.evaluate(() => window.calls), []);
      await feed.click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['script.turn_on {"entity_id":"script.feed_the_cat"}']);
      assert.equal(await page.locator('.toast.on').textContent(), 'Cat feeder · Feed now');
      assert.equal(await feed.textContent(), 'Feed now');
    },
  },
  {
    name: 'a button that needs a second tap waits for it', scenario: 'townhouse',
    async check(page) {
      const garage = page.locator('[data-action="script.garage_door"]');
      await garage.click();
      assert.equal(await garage.textContent(), 'Tap again');
      assert.deepEqual(await page.evaluate(() => window.calls), []);
      await garage.click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['script.turn_on {"entity_id":"script.garage_door"}']);
      assert.equal(await page.locator('.toast.on').textContent(), 'The garage door moves');
    },
  },
  {
    name: 'a robot without a module cleans Home Assistant’s areas, and the other one is a tap away', scenario: 'townhouse-chores',
    async check(page) {
      assert.equal(await page.locator('[data-cl=go]').textContent(), 'Clean kitchen');
      assert.equal(await page.locator('.rchip.no').count(), 1, 'only the garden is left out downstairs');
      await page.locator('[data-cl=go]').click();
      assert.deepEqual(await page.evaluate(() => window.calls.splice(0)), ['vacuum.clean_area {"entity_id":"vacuum.downstairs","cleaning_area_id":["kitchen"]}']);
      await page.locator('[data-cl=robot]', { hasText: 'Sweeps' }).click();
      assert.deepEqual(await page.locator('.cl-go button').allTextContents(), ['Pause', 'Send home']);
      await page.locator('[data-cl=home]').click();
      assert.deepEqual(await page.evaluate(() => window.calls), ['vacuum.return_to_base {"entity_id":"vacuum.upstairs"}']);
    },
  },
];
