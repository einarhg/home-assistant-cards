// Assertions against built cards in the local harness. No HA credentials or live services.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { States } from './harness.ts';

export interface Behavior {
  scenario: string;
  name: string;
  check(page: Page): Promise<void>;
}

function singleTap(selector: string, label: string, expected: string): Behavior {
  return {
    name: `one tap on ${label} sends exactly one command`,
    scenario: 'morning-busy',
    async check(page) {
      const button = page.locator(selector);
      assert.equal(await button.count(), 1);
      assert.ok((await button.textContent())?.includes(label));
      await button.click({ timeout: 3000 });
      assert.deepEqual(await page.evaluate(() => window.calls), [expected]);
    },
  };
}

/** The wall panel's rule: at its size nothing scrolls or leaves the screen, and all you tap is big enough for a finger. */
function fitsPanel(scenario: string): Behavior {
  return {
    name: `${scenario} fits the wall panel, with buttons big enough to tap`, scenario,
    async check(page) {
      const problems = await page.evaluate(() => {
        const found: string[] = [];
        const look = (root: ParentNode) => root.querySelectorAll('*').forEach((el) => {
          if (el.shadowRoot && el.localName !== 'ha-icon') look(el.shadowRoot);
          const box = el.getBoundingClientRect();
          const name = `${el.localName}.${el.getAttribute('class')} ${el.textContent?.trim().slice(0, 20)}`;
          if (['auto', 'scroll'].includes(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1) found.push('scrolls: ' + name);
          if (!box.width || !el.matches('button,[data-act],[data-lamp],#lsl,#warm')) return;
          if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) found.push('off screen: ' + name);
          if (Math.min(box.width, box.height) < 43.9) found.push(`small (${Math.round(box.width)} × ${Math.round(box.height)}): ${name}`);
        });
        look(window.testCard().root);
        return found;
      });
      assert.deepEqual(problems, []);
    },
  };
}

/** Changes one entity's state; `key` is the card setting that names it. */
const setState = (page: Page, key: string, state: string) => page.evaluate(({ key, state }) => {
  const { card, config } = window.testCard();
  const h = card.hass;
  const id = String(config[key]);
  card.hass = { ...h, states: { ...h.states, [id]: { ...h.states[id], state } } };
}, { key, state });

export const behaviors: Readonly<Record<string, Behavior[] | undefined>> = {
  'vacuum-panel': [{
    name: 'late vacuum pictures cannot replace a newer image or restore a missing map', scenario: 'cleaning',
    async check(page) {
      const result = await page.evaluate(() => {
        const { card, root, config } = window.testCard();
        const h = card.hass;
        const loads: HTMLImageElement[] = [];
        const Original = window.Image;
        // Control only the preloads. The displayed image uses the normal fixture route.
        window.Image = class extends Original {
          override set src(url: string) {
            this.dataset.url = url;
            loads.push(this);
          }
        };
        const change = (name?: string) => {
          const attributes = name ? { entity_picture: '/api/image_proxy/' + name } : {};
          card.hass = { ...h, states: { ...h.states, [String(config.map)]: { state: 'idle', attributes } } };
        };
        const image = () => root.querySelector<HTMLImageElement>('.map img')?.src.split('/').pop();
        try {
          change('first');
          change('second');
          loads[1]!.dispatchEvent(new Event('load'));
          loads[0]!.dispatchEvent(new Event('load'));
          const newest = image();
          change('third');
          change();
          loads[2]!.dispatchEvent(new Event('load'));
          return [newest, image() ?? null, root.querySelector('.map')?.textContent];
        } finally { window.Image = Original; }
      });
      assert.deepEqual(result, ['second', null, 'Map not available']);
    },
  }, {
    name: 'attribute-only dock progress updates', scenario: 'dock-busy',
    async check(page) {
      await page.evaluate(() => {
        const {card, config} = window.testCard();
        const h = card.hass, id = String(config.vacuum), robot = h.states[id]!;
        card.hass = {...h, states:{...h.states,[id]:{...robot,attributes:{...robot.attributes,
          'base_station_working_status-2-18': JSON.stringify({progress:87})}}}};
      });
      assert.match(await page.locator('.side .st').first().textContent({timeout:1500}) ?? '', /87%/);
    },
  }, {
    name: 'the enlarged map stays open through updates and shows the latest picture until it is tapped', scenario: 'cleaning',
    async check(page) {
      await page.locator('.map').click({ timeout: 2000 });
      await page.evaluate(() => {
        const { card, config } = window.testCard();
        const h = card.hass;
        card.hass = { ...h, states: { ...h.states, [String(config.area)]: { state: '1900' },
          [String(config.map)]: { state: 'idle', attributes: { entity_picture: '/api/image_proxy/newer' } } } };
      });
      assert.match(await page.locator('.side .sub').first().textContent() ?? '', /19\.0 m²/);
      assert.match(await page.locator('.zoom img').getAttribute('src', { timeout: 2000 }) ?? '', /newer$/);
      await page.locator('.zoom').click({ timeout: 2000 });
      await setState(page, 'area', '1950');
      assert.equal(await page.locator('.zoom').count(), 0);
    },
  }, {
    name: 'a message stays when what it reports redraws the page', scenario: 'docked',
    async check(page) {
      await page.locator('[data-a=locate]').click({ timeout: 2000 });
      await page.locator('.toast.on').waitFor({ timeout: 1000 });
      await setState(page, 'battery', '97');
      assert.match(await page.locator('.bat text').first().textContent() ?? '', /97/);
      assert.equal(await page.locator('.toast.on').textContent(), 'Robot is saying hello');
      await page.locator('.toast.on').waitFor({ state: 'detached', timeout: 4000 });
      await page.evaluate(() => { window.testCard().card.hass.callService = () => Promise.reject(new Error('refused')); });
      await page.locator('[data-a=opt]:not(.on)').first().click({ timeout: 2000 });
      await page.waitForFunction(() => window.testCard().root.querySelector('.toast.on')?.textContent === 'Command failed', undefined, { timeout: 1000 });
    },
  }],
  'fancy-cards': [{
    name: 'a target just tapped is still sent when the card leaves the page', scenario: 'heating',
    async check(page) {
      await page.locator('[data-a=target][data-step="1"]').click({ timeout: 2000 });
      await page.evaluate(() => window.testCard().card.remove());
      await page.waitForTimeout(500);
      const calls = await page.evaluate(() => window.calls);
      assert.equal(calls.length, 1);
      assert.match(calls[0]!, /^climate\.set_temperature /);
    },
  }, {
    name: 'the hour picked on the heating chart survives updates, also while the slider is held', scenario: 'heating',
    async check(page) {
      const slider = page.locator('.chart input');
      const label = page.locator('.reading span');
      const update = (current: number) => page.evaluate((current) => {
        const { card, config } = window.testCard();
        const id = (config.rooms as { climate: string }[])[0]!.climate;
        const h = card.hass;
        card.hass = { ...h, states: { ...h.states, [id]: { ...h.states[id]!, attributes: { ...h.states[id]!.attributes, current_temperature: current, temperature: current } } } };
      }, current);
      const box = (await slider.boundingBox())!;
      await page.mouse.move(box.x + box.width * .25, box.y + box.height / 2);
      await page.mouse.down();
      const element = await slider.elementHandle();
      await update(19);
      assert.ok(await element!.evaluate((el) => el.isConnected), 'the slider is not replaced under the finger');
      await page.mouse.move(box.x + box.width * .5, box.y + box.height / 2);
      const [hour, text] = [await slider.inputValue(), await label.textContent()];
      assert.match(text ?? '', /Hourly average/);
      await page.mouse.up();
      await page.locator('.target', { hasText: '19°' }).waitFor({ timeout: 1000 }); // the update that waited
      await update(18);
      await page.locator('.target', { hasText: '18°' }).waitFor({ timeout: 1000 });
      assert.deepEqual([await slider.inputValue(), await label.textContent()], [hour, text]);
      await slider.press('End');
      assert.equal(await label.textContent(), 'Temperature now');
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  }],
  'living-room-panel': [...['home-now', 'home-busy', 'lights', 'movie', 'music-playing', 'music-stop', 'music-plex'].map(fitsPanel), {
    name: 'media switches between Plex and music without interrupting either', scenario: 'music-playing',
    async check(page) {
      await page.evaluate(() => {
        const { card, config } = window.testCard();
        const h = card.hass;
        card.setConfig({ ...config, plex:'media_player.demo_plex', tv:'media_player.demo_tv' });
        card.hass = { ...h, states: { ...h.states,
          'media_player.demo_plex': {state:'playing', attributes:{media_title:'Example'}},
          'media_player.demo_tv': {state:'playing', attributes:{source:'Plex'}},
        }};
      });
      assert.ok(await page.locator('.pl.page .transport').isVisible());
      await page.locator('[data-source=music]').click({timeout:2500});
      assert.ok(await page.locator('.pl.page .pl-vol').isVisible());
      await page.locator('[data-source=plex]').click({timeout:2500});
      assert.deepEqual(await page.evaluate(() => window.calls), []);
      await page.locator('[data-plex=playback]').click({timeout:2500});
      assert.deepEqual(await page.evaluate(() => window.calls), ['media_player.media_pause {"entity_id":"media_player.demo_plex"}']);
    },
  }, {
    name: 'replacing the thermostat cancels queued taps', scenario: 'home-now',
    async check(page) {
      await page.evaluate(() => {
        const { card, root } = window.testCard();
        window.testElement(root, '[data-act=plus]', HTMLButtonElement).click();
        card.setConfig({ climate: 'climate.demo_bedroom_thermostat' });
      });
      await page.waitForTimeout(500);
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  }, {
    name: 'a target just tapped is still sent when the panel goes to another page', scenario: 'home-now',
    async check(page) {
      await page.locator('[data-act=plus]').click({ timeout: 2000 });
      await page.evaluate(() => window.testCard().card.remove());
      await page.waitForTimeout(500);
      const calls = await page.evaluate(() => window.calls);
      assert.equal(calls.length, 1);
      assert.match(calls[0]!, /^climate\.set_temperature /);
    },
  }, {
    name: 'the bulb switches the light, and dragging anywhere else on its tile dims it', scenario: 'home-busy',
    async check(page) {
      await page.locator('.bulb').click({ timeout: 2000 });
      const box = (await page.locator('#lsl').boundingBox())!;
      await page.mouse.move(box.x + box.width * .4, box.y + 10);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * .75, box.y + 30);
      assert.equal(await page.locator('#lsl .lvb-v').textContent(), '75%');
      await page.mouse.up();
      // the lava lamp can't dim, so the command goes to the bulbs that can
      const calls = await page.evaluate(() => window.calls);
      assert.equal(calls.length, 2);
      assert.equal(calls[0], 'light.toggle {"entity_id":"light.demo_living_room"}');
      assert.match(calls[1]!, /^light\.turn_on .*"brightness_pct":75/);
      assert.ok(!calls[1]!.includes('lava'));
    },
  }, {
    name: 'each lamp has its own bar and switch, and the way back needs no other dashboard view', scenario: 'lights',
    async check(page) {
      assert.deepEqual(await page.locator('.lgrid .lvb-n').allTextContents(), ['Ceiling', 'Tri', 'Globe', 'Floor lamp', 'TV backlight', 'Lava lamp', 'Hallway']);
      await page.locator('[data-act=lamp][data-k="6"]').click({ timeout: 2000 });
      await page.locator('[data-act=lamp][data-k="2"]').click({ timeout: 2000 }); // offline
      assert.equal(await page.locator('.toast.on').textContent(), 'Globe is offline');
      await page.locator('.back').click({ timeout: 2000 });
      assert.ok(await page.locator('.therm').isVisible());
      assert.deepEqual(await page.evaluate(() => [window.calls, window.events]), [['light.turn_off {"entity_id":["light.demo_hallway"]}'], []]);
    },
  }, {
    name: 'the Lights page has every scene, also when a room has more than usual', scenario: 'lights',
    async check(page) {
      const scenes = page.locator('.lsc button');
      assert.equal(await scenes.count(), 9);
      await page.evaluate(() => {
        const { card } = window.testCard();
        const more = ['Arctic aurora', 'Savanna sunset', 'Spring blossom', 'Tropical twilight', 'Dimmed', 'Galaxy', 'Starlight'].map((name, i) =>
          [`scene.demo_living_room_more_${i}`, { state: 'unknown', attributes: { friendly_name: `Living room ${name}` } }]);
        card.hass = { ...card.hass, states: { ...card.hass.states, ...Object.fromEntries(more) } };
      });
      assert.equal(await scenes.count(), 16);
      await fitsPanel('lights').check(page);
      await scenes.last().click({ timeout: 2000 });
      assert.deepEqual(await page.evaluate(() => window.calls), ['scene.turn_on {"entity_id":"scene.demo_living_room_more_3"}']);
    },
  }, {
    name: 'a redraw keeps unsaved Movie night levels, and smoke still covers them', scenario: 'movie',
    async check(page) {
      const set = (id: string, state: string, attributes = {}) => page.evaluate(({ id, state, attributes }) => {
        const { card } = window.testCard();
        card.hass = { ...card.hass, states: { ...card.hass.states, [id]: { state, attributes } } };
      }, { id, state, attributes });
      await page.locator('[data-a=edit]').click({ timeout: 2000 });
      await page.locator('[data-group=floor]').press('End');
      await set('sun.sun', 'above_horizon', { elevation: 30 }); // another sky, so the page is drawn again
      assert.equal(await page.locator('[data-group=floor] .lvb-v').textContent(), '100%');
      const { smoke } = await page.evaluate(() => window.testCard().config);
      await set(String(smoke), 'on');
      assert.ok(await page.locator('.smoke').isVisible());
      assert.deepEqual(await page.evaluate(() => window.calls), []);
    },
  }, {
    name: 'a drag cannot suppress a smoke alert', scenario: 'home-phone',
    async check(page) {
      const box = (await page.locator('#lsl').boundingBox())!;
      await page.mouse.move(box.x+30,box.y+10);
      await page.mouse.down();
      await page.evaluate(() => {
        const {card, config} = window.testCard();
        card.remove();
        document.body.append(card);
        const h = card.hass;
        card.hass = {...h,states:{...h.states,[String(config.smoke)]:{state:'on'}}};
      });
      await page.mouse.up();
      assert.equal(await page.locator('.smoke').count(),1);
    },
  }],
  'lights-panel': [
    {
      name: 'picking a room changes no light and survives updates, on a phone with a way back', scenario: 'now',
      async check(page) {
        const room = page.locator('#s-room .rt b');
        assert.equal(await room.textContent(), 'Living room');
        await page.locator('.rows [data-i="0"].lvb').click();
        assert.equal(await room.textContent(), 'Kitchen');
        await page.evaluate(() => {
          const { card } = window.testCard();
          card.hass = { ...card.hass, states: {} };
        });
        assert.equal(await room.textContent(), 'Kitchen');
        assert.equal(await page.locator('.rows .sel').getAttribute('data-i'), '0');
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('#s-list').waitFor({ state: 'hidden', timeout: 3000 });
        await page.locator('[data-a=back]').click();
        assert.ok(await page.locator('#s-list').isVisible());
        await page.locator('#s-room').waitFor({ state: 'hidden', timeout: 3000 });
        assert.deepEqual(await page.evaluate(() => window.calls), []);
      },
    },
    {
      name: 'a row switches its room and lamps, and dims only the lamps that can', scenario: 'now',
      async check(page) {
        const calls = () => page.evaluate(() => window.calls.splice(0));
        await page.locator('[data-a=lamp][title=Mirror]').click();
        await page.evaluate(() => {
          const { card } = window.testCard();
          const h = card.hass;
          const on = (id: string) => ({ ...h.states[id], state: 'on', attributes: { ...h.states[id]?.attributes, brightness: 100 } });
          const ids = ['light.demo_hue_smart_plug_1', 'light.demo_bathroom_ceiling', 'light.demo_color_temperature_light_1_2', 'light.demo_color_temperature_light_2_2'];
          card.hass = { ...h, states: { ...h.states, ...Object.fromEntries(ids.map((id) => [id, on(id)])) } };
        });
        assert.deepEqual(await calls(), ['light.turn_on {"entity_id":"light.demo_hue_smart_plug_1"}']);
        const bar = page.locator('.rows [data-i="4"].lvb');
        const box = (await bar.boundingBox())!;
        await page.mouse.move(box.x + box.width * .6, box.y + 8);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * .8, box.y + 8, { steps: 4 });
        await page.mouse.up();
        assert.equal(await page.locator('#s-room .rt b').textContent(), 'Living room', 'a drag opens no room');
        const [dim, ...rest] = await calls();
        assert.match(dim!, /bathroom_ceiling.*"brightness_pct":80/);
        assert.doesNotMatch(dim!, /smart_plug/);
        assert.deepEqual(rest, []);
        await page.waitForTimeout(900); // the bar keeps the new level until HA has had time to report it
        await bar.locator('[data-a=switch]').click();
        const [off] = await calls();
        assert.match(off!, /turn_off.*smart_plug_1/);
      },
    },
    {
      name: 'a group membership change cancels an adjustment before release', scenario: 'now',
      async check(page) {
        await page.locator('.lt[data-e="light.demo_hallway"] [data-a=sheet]').click({ timeout: 2000 });
        const box = (await page.locator('#s-sheet [data-lv=bri]').boundingBox())!;
        await page.mouse.move(box.x + box.width / 3, box.y + box.height / 2);
        await page.mouse.down();
        assert.equal(await page.locator('#s-sheet [data-lv=bri].drag').count(), 1);
        await page.evaluate(() => {
          const { card } = window.testCard();
          const h = card.hass, id = 'light.demo_hallway';
          const group = h.states[id]!;
          card.hass = { ...h, states: { ...h.states, [id]: {
            ...group, attributes: { ...group.attributes, entity_id: ['light.demo_hue_color_lamp_3'] },
          } } };
        });
        await page.mouse.up();
        assert.deepEqual(await page.evaluate(() => window.calls), []);
        assert.equal(await page.locator('#s-sheet .sheet').count(), 0);
      },
    },
    {
      name: 'cancel and lost capture restore the warmth value and allow further updates', scenario: 'sheet-lamp',
      async check(page) {
        const result = await page.evaluate(() => {
          const { card, root } = window.testCard();
          const bar = () => window.testElement(root, '#s-sheet [data-lv=ctk]', HTMLElement);
          const value = () => bar().querySelector('.lvb-v')?.textContent;
          const values = [value()];
          for (const end of ['pointercancel', 'lostpointercapture']) {
            const slider = bar();
            const fire = (type: string) => slider.dispatchEvent(new PointerEvent(type, {
              bubbles: true, pointerId: 1, isPrimary: true, clientX: slider.getBoundingClientRect().right,
            }));
            fire('pointerdown');
            if (value() === values[0]) throw new Error('Warmth preview did not start');
            fire(end);
            values.push(value());
          }
          const h = card.hass, id = bar().dataset.e!;
          card.hass = { ...h, states: { ...h.states, [id]: {
            state: 'on', attributes: { ...h.states[id]!.attributes, color_temp_kelvin: 3000 },
          } } };
          return [values, value(), window.calls];
        });
        assert.deepEqual(result, [['2028K', '2028K', '2028K'], '3000K', []]);
      },
    },
  ],
  'overview-panel': [
    {
      name: 'the three quick actions sit above room controls even on phones', scenario: 'now',
      async check(page) {
        await page.setViewportSize({width:360,height:740});
        assert.deepEqual(await page.locator('#s-actions button').allTextContents(), ['Goodnight','All off','Open downstairs door']);
        assert.ok((await page.locator('#s-actions').boundingBox())!.y < (await page.locator('#s-rooms').boundingBox())!.y);
      },
    },
    {
      name: 'a newer washer choice cancels the delayed retry', scenario: 'washer-ready',
      async check(page) {
        const temp = page.locator('select[data-sel$=washing_temperature]');
        await temp.selectOption('gc90');
        await temp.selectOption('gc20');
        await page.evaluate(() => {
          const {card} = window.testCard(), h = card.hass;
          const id = Object.keys(h.states).find(id => id.endsWith('washing_temperature'))!;
          card.hass = {...h,states:{...h.states,[id]:{state:'gc20',attributes:{options:['gc20','gc90']}}}};
        });
        const calls = await page.evaluate(() => window.calls.filter(x => x.startsWith('select.')));
        assert.equal(calls.length,1);
        assert.match(calls[0]!, /gc20/);
      },
    },
    {
      name: 'any other button disarms the washer’s Abort', scenario: 'washer-ready',
      async check(page) {
        const abort = page.locator('[data-a=wabort]');
        const start = page.locator('[data-a=wbtn]').first();
        await abort.click({ timeout: 2000 });
        assert.ok(await page.locator('[data-a=wabort].arm').isVisible());
        await start.click({ timeout: 2000 });
        assert.equal(await page.locator('[data-a=wabort].arm').count(), 0);
        await abort.click({ timeout: 2000 });
        await page.locator('select[data-sel$=spin_speed]').selectOption('rpm400');
        await abort.click({ timeout: 2000 });
        const pressed = () => page.evaluate(() => window.calls.filter((call) => call.startsWith('button.press')));
        assert.equal((await pressed()).length, 1, 'only Start');
        await abort.click({ timeout: 2000 });
        assert.equal((await pressed()).length, 2, 'two taps in a row still abort');
      },
    },
    {
      name: 'Escape closes the music library, also from its search box', scenario: 'now',
      async check(page) {
        await page.locator('[data-pl=lib]').first().click({ timeout: 2000 });
        const library = page.locator('lr-music-browser');
        await library.locator('[data-t=search]').click({ timeout: 2000 });
        await library.locator('#q').fill('jazz');
        await page.keyboard.press('Escape');
        await library.waitFor({ state: 'detached', timeout: 1000 });
      },
    },
    {
      name: 'press feedback is immediate, does not stack, and never sends a command on pointerdown',
      scenario: 'morning-busy',
      async check(page) {
        const result = await page.evaluate(() => {
          const { root } = window.testCard();
          const button = window.testElement(root, '.lockb', HTMLButtonElement);
          const press = (el: Element) => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true }));
          const effects = (el: Element) => el.getAnimations().filter((a) =>
            a.effect instanceof KeyframeEffect && a.effect.getKeyframes().some((k) => k.boxShadow));
          const before = getComputedStyle(button).boxShadow;
          press(button);
          press(button);
          const after = getComputedStyle(button).boxShadow;
          const animations = effects(button);
          animations.forEach((a) => a.finish());
          return [before !== after, animations.length, before === getComputedStyle(button).boxShadow, window.calls];
        });
        assert.deepEqual(result, [true, 1, true, []]);
      },
    },
    {
      name: 'a reconfigured Overview updates the lock target without duplicating listeners',
      scenario: 'morning-busy',
      async check(page) {
        await page.evaluate(() => {
          const { card, config } = window.testCard();
          const id = 'lock.replacement';
          const h = card.hass;
          if (typeof config.lock !== 'string') throw new Error('Missing lock config');
          card.hass = { ...h, states: { ...h.states, [id]: { ...h.states[config.lock]!, state: 'unlocked' } } };
          card.setConfig({ lock: id });
          card.remove();
          document.body.appendChild(card);
        });
        await page.locator('.lockb[data-a="lock"]').click({ timeout: 3000 });
        assert.deepEqual(await page.evaluate(() => window.calls), ['lock.lock {"entity_id":"lock.replacement"}']);
      },
    },
    {
      name: 'the weather panel and chart drop stale balcony data and recover on a new report',
      scenario: 'morning-busy',
      async check(page) {
        const [old, fresh] = await page.evaluate(() => {
          const { card, config, root } = window.testCard();
          const id = config.outside_temp;
          const weather = config.weather;
          if (typeof id !== 'string' || typeof weather !== 'string') throw new Error('Missing outside sensor or weather config');
          const h = card.hass;
          const reportedWeather = h.states[weather];
          if (!reportedWeather) throw new Error('Missing fake weather state');
          const report = (age: number) => {
            const states = {
              ...h.states,
              [id]: { ...h.states[id], state: '-2', last_reported: new Date(Date.now() - age).toISOString() },
              [weather]: { ...reportedWeather, attributes: { ...reportedWeather.attributes, temperature: 4 } },
            };
            card.hass = { ...h, states };
            return {
              panel: window.testElement(root, '#s-weather .wnow', HTMLElement).innerText,
              legend: window.testElement(root, `#s-history [data-e="${id}"] b`, HTMLElement).textContent ?? '',
            };
          };
          return [report(7 * 3600000), report(0)];
        });
        assert.match(old.panel, /4(?:\.0)?°[\s\S]*forecast/i);
        assert.equal(old.legend, '–');
        assert.match(fresh.panel, /-2(?:\.0)?°/);
        assert.doesNotMatch(fresh.panel, /forecast/i);
        assert.match(fresh.legend, /-2(?:\.0)?°/);
      },
    },
    {
      name: 'a silent outside sensor goes by its own name, and is not mentioned when there is none', scenario: 'offline',
      async check(page) {
        const title = (config: Record<string, unknown>) => page.evaluate((config) => {
          const { card, root } = window.testCard();
          card.setConfig(config);
          return root.querySelector('#s-weather .ttl')?.textContent;
        }, config);
        assert.equal(await title({ labels: { outside: 'Garden & shed', entry: 'Door' } }), 'Weather · Garden & shed not reporting');
        assert.equal(await title({ outside_temp: '' }), 'Weather');
      },
    },
    {
      name: 'no tap unlocks the door: the lock opens Home Assistant’s own dialog', scenario: 'morning-busy',
      async check(page) {
        await page.locator('.lockb', { hasText: 'Locked' }).click({ timeout: 3000 });
        await page.locator('.chip', { hasText: 'Door locked' }).click({ timeout: 3000 });
        assert.deepEqual(await page.evaluate(() => [window.calls, window.events]), [[], ['more-info lock.demo_front', 'more-info lock.demo_front']]);
      },
    },
    singleTap('[data-e="script.demo_open_downstairs_door"]', 'Open downstairs door', 'script.turn_on {"entity_id":"script.demo_open_downstairs_door"}'),
    singleTap('[data-e="script.demo_lights_out"]', 'All off', 'script.turn_on {"entity_id":"script.demo_lights_out"}'),
    {
      name: 'a pending or rejected script produces no success toast',
      scenario: 'morning-busy',
      async check(page) {
        const result = await page.evaluate(async () => {
          const { card, root } = window.testCard();
          const visible = () => !!root.querySelector('.toast.on');
          let reject: ((reason: Error) => void) | undefined;
          card.hass.callService = () => new Promise<void>((_, fail) => { reject = fail; });
          window.testElement(root, '[data-e="script.demo_lights_out"]', HTMLButtonElement).click();
          await Promise.resolve();
          const pending = visible();
          if (!reject) throw new Error('Service was not called');
          reject(new Error('simulated service failure'));
          await new Promise(requestAnimationFrame);
          return [pending, root.querySelector('.toast.on')?.textContent];
        });
        assert.deepEqual(result, [false, 'Command failed']);
      },
    },
    {
      name: 'missing, unknown and jammed devices never show an all-clear',
      scenario: 'offline',
      async check(page) {
        for (const state of [null, 'unknown', 'unavailable', 'jammed']) {
          const [security, health] = await page.evaluate((state) => {
            const { card, config, root } = window.testCard();
            const states: States = {};
            if (state) {
              for (const id of [config.lock, config.smoke, config.door]) {
                if (typeof id !== 'string') throw new Error('Missing security entity config');
                states[id] = { state: state === 'jammed' && id !== config.lock ? 'unknown' : state, attributes: {} };
              }
            }
            card.hass = window.makeHass(states);
            return ['#s-security', '#s-health'].map((s) => window.testElement(root, s, HTMLElement).innerText);
          }, state);
          assert.ok(security != null && health != null);
          assert.doesNotMatch(security, /Closed|Clear|Unlock…/i);
          assert.match(security, /Offline\s*Front door/i);
          assert.match(security, /Offline\s*Smoke/i);
          assert.doesNotMatch(health, /secured|No smoke detected/i);
          assert.match(health, state === 'jammed' ? /jammed/i : /lock is offline/i);
          assert.match(health, /Smoke detector offline/i);
        }
      },
    },
  ],
  'floorplan-panel': [
    {
      name: 'local vacuum positions immediately move the marker, turn the arrow and update the room', scenario: 'day-busy',
      async check(page) {
        const result = await page.evaluate(() => {
          const { root, card, config } = window.testCard();
          const h = card.hass;
          const dot = window.testElement(root, '#vdot', HTMLElement);
          const plan = window.testElement(root, '#plan', HTMLElement).getBoundingClientRect();
          const update = (x: number, y: number, yaw: number, seconds: number) => {
            const pos = { state: JSON.stringify({ position: { x, y, yaw } }), last_updated: new Date(Date.now() - seconds * 1000).toISOString() };
            card.hass = { ...h, states: { ...h.states, [String(config.vacuum_pos)]: pos } };
            const box = dot.getBoundingClientRect();
            return {
              x: Math.round((box.x + box.width / 2 - plan.x) * 1280 / plan.width),
              y: Math.round((box.y + box.height / 2 - plan.y) * 960 / plan.height),
              heading: dot.style.getPropertyValue('--h'), room: root.querySelector('.floor.vac')?.id,
              label: root.querySelector('#sum1')?.textContent,
              on: dot.classList.contains('on'), icon: root.querySelector('#b-vac ha-icon')?.getAttribute('icon'),
            };
          };
          const first = update(-1000, 1500, 0, 4);
          const second = update(-1100, 1500, 1571, 2);
          const trail = root.querySelector('#vtrail')?.getAttribute('d');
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
        assert.equal(await page.locator('#vdot.on.delayed:not(.hd)').count(), 1);
        assert.equal(await page.locator('.floor.vac').count(), 0);
        assert.equal(await page.locator('#sum1').textContent(), 'Vacuum is cleaning.');
        await page.evaluate(() => {
          const { card, config } = window.testCard();
          const h = card.hass;
          const state = JSON.stringify({ position: { x: -2000, y: -1500, yaw: 0 } });
          card.hass = { ...h, states: { ...h.states, [String(config.vacuum_pos)]: { state, last_updated: new Date().toISOString() } } };
        });
        const marker = page.locator('#vdot.on.hd:not(.delayed)');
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
          await page.locator('.compact.isport').first().waitFor({ timeout: 3000 });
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
      name: 'map views update in place, keep room taps and restore lighting without device commands', scenario: 'now',
      async check(page) {
        const selected = page.locator('.layers [aria-pressed=true]');
        const value = page.locator('#rv0');
        const tint = () => page.locator('#fl-0').evaluate(el => getComputedStyle(el).getPropertyValue('--reading'));
        assert.equal(await selected.textContent(), 'Lighting');
        assert.equal(await value.textContent(), '23.5° · 33%');
        assert.ok(await page.locator('#fx1-0').isVisible());
        await page.getByRole('button', { name: 'Map view' }).click();
        await page.getByRole('button', { name: 'Temperature', exact: true }).click();
        assert.equal(await page.locator('.layers').isVisible(), false);
        assert.equal(await selected.textContent(), 'Temperature');
        assert.equal(await value.textContent(), '23.5°C');
        const warm = await tint();
        assert.ok(warm);
        assert.equal(await page.locator('#fx1-0').evaluate(el => getComputedStyle(el).pointerEvents), 'none');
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
        await page.locator('.layer-toggle').press('Enter');
        await page.locator('[data-view=humidity]').press('Enter');
        assert.equal(await value.textContent(), '33%');
        assert.match(await tint(), /^hsl/);
        await page.locator('#rc0').click();
        assert.ok(await page.locator('#sheet.open').isVisible());
        await page.locator('#sheet [data-act=close]').click();
        await page.locator('.layer-toggle').click();
        await page.locator('[data-view=lighting]').click();
        assert.equal(await value.textContent(), '0.0° · 33%');
        assert.equal(await tint(), '');
        assert.ok(await page.locator('#fx1-0').isVisible());
        assert.ok(await page.locator('.glow').isVisible());
        assert.deepEqual(await page.evaluate(() => window.calls), []);
      },
    },
    {
      name: 'returning to lighting fades in the glow without flashing an opaque floor', scenario: 'now',
      async check(page) {
        await page.locator('.layer-toggle').click();
        await page.locator('[data-view=temperature]').click();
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
          window.testElement(root, '.layer-toggle', HTMLButtonElement).click();
          window.testElement(root, '[data-view=lighting]', HTMLButtonElement).click();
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
      name: 'occupancy distinguishes unmonitored rooms, clear, partial outages and presence', scenario: 'now',
      async check(page) {
        await page.locator('.layer-toggle').click();
        await page.locator('[data-view=occupancy] ha-icon').click();
        assert.equal(await page.locator('#rv0').textContent(), '');
        assert.equal(await page.locator('#rv1').textContent(), 'Occupied');
        assert.equal(await page.locator('#rv3').textContent(), 'Clear');
        const values = await page.evaluate(() => {
          const { card, root, config } = window.testCard();
          const change = (state: string) => {
            const h = card.hass;
            card.hass = { ...h, states: { ...h.states,
              'binary_sensor.demo_entry_presence_occupancy': { state: 'unavailable' },
              'binary_sensor.demo_ikea_motion_sensor_occupancy': { state },
            } };
            return root.querySelector('#rv3')?.textContent;
          };
          const results = ['off', 'unknown', 'on'].map(change);
          card.setConfig(config);
          return results;
        });
        assert.deepEqual(values, ['Unknown', 'Unknown', 'Occupied']);
        assert.equal(await page.locator('.layers .on').textContent(), 'Lighting');
        assert.deepEqual(await page.evaluate(() => window.calls), []);
      },
    },
    {
      name: 'the on/off mirror has a toggle instead of a bar', scenario: 'now',
      async check(page) {
        await page.locator('#rc4').click({ timeout: 2000 });
        assert.equal(await page.locator('#sheet [data-bar="4-1"]').count(), 0);
        await page.locator('#sheet [data-k="4-1"]').click({ timeout: 2000 });
        assert.deepEqual(await page.evaluate(() => window.calls), ['light.turn_on {"entity_id":["light.demo_hue_smart_plug_1"]}']);
      },
    },
    {
      name: 'the entry offers to lock an open lock and only details otherwise', scenario: 'room-entry',
      async check(page) {
        const result = await page.evaluate(async () => {
          const { card, root, config } = window.testCard();
          const buttons = [];
          for (const state of ['unlocked', 'locked', 'jammed', 'locking', 'unlocking', 'unknown', 'unavailable']) {
            const h = card.hass;
            card.hass = { ...h, states: { ...h.states, [String(config.lock)]: { state } } };
            buttons.push(Array.from(root.querySelectorAll('#sh-body [data-e="' + config.lock + '"]'), el => el.textContent));
          }
          await Promise.resolve();
          return { buttons, calls: window.calls };
        });
        assert.deepEqual(result, { buttons: [['Lock', 'More'], ...Array(6).fill(['More'])], calls: [] });
        assert.equal(await page.locator('.head [data-more],.head .lk').count(), 0); // no lock button in the top bar
      },
    },
    {
      name: 'map layers open above the lower-left button', scenario: 'now',
      async check(page) {
        assert.deepEqual(await page.locator('.head [data-tab]').allTextContents(), ['Home', 'Lights', 'Climate', 'Media', 'Chores']);
        assert.equal(await page.locator('.head [aria-current=page]').textContent(), 'Home');
        const stage = (await page.locator('#stage').boundingBox())!;
        const button = (await page.locator('.layer-toggle').boundingBox())!;
        assert.ok(Math.abs(button.x - stage.x) < 1 && button.y >= stage.y + stage.height);
        await page.locator('.layer-toggle').click();
        const menu = (await page.locator('.layers').boundingBox())!;
        assert.ok(menu.y + menu.height <= button.y);
        await page.keyboard.press('Escape');
        assert.deepEqual(await page.evaluate(() => window.calls), []);
      },
    },
    {
      name: 'Lights, Climate and Media replace the plan and open on the room picked last', scenario: 'now',
      async check(page) {
        const tab = (name: string) => page.locator(`.head [data-tab=${name}]`).click();
        await page.locator('#rc4').click(); // the bathroom's sheet
        await tab('lights');
        assert.equal(await page.evaluate(() => location.hash), '#lights');
        assert.ok(!await page.locator('#stage').isVisible());
        assert.equal(await page.locator('lights-panel-card #s-room .rt b').textContent(), 'Bathroom');
        assert.equal(await page.locator('.list .ttl small').textContent(), `${await page.locator('#over .fx.on').count()} on`, 'both count the same lamps');
        await page.locator('lights-panel-card .rows [data-i="5"].lvb').click(); // the office
        await tab('climate');
        assert.equal(await page.locator('heating-history-card .detail h2').textContent(), 'Office');
        await tab('media');
        assert.ok(await page.locator('#screen .deck').isVisible());
        await page.goBack(); // one step from any tab to Home
        await page.waitForFunction(() => !window.testCard().card.classList.contains('away'), undefined, { timeout: 3000 });
        assert.ok(await page.locator('#stage').isVisible());
        assert.equal(await page.locator('#screen > *').count(), 0);
        assert.ok((await page.locator('#plan').boundingBox())!.width > 300);
        assert.deepEqual(await page.evaluate(() => [window.calls, window.events]), [[], []]);
      },
    },
    {
      name: 'the Media tab opens on recent music: a cover plays, a name shows the songs, a song can be queued', scenario: 'media',
      async check(page) {
        const library = page.locator('lr-music-browser');
        const calls = () => page.evaluate(() => window.calls.splice(0));
        const names = () => library.locator('.tname').allTextContents();
        assert.equal(await library.locator('.bar [aria-pressed=true]').textContent(), 'Recent');
        assert.deepEqual(await library.locator('.bar nav button').allTextContents(), ['Recent', 'Playlists', 'Albums', 'Artists'], 'no Radio without stations');
        assert.deepEqual(await names(), ['Evening', 'Example Album', 'Morning']);
        assert.equal(await library.locator('.tby').textContent(), 'Example Band');
        await library.locator('.th').first().click({ timeout: 2000 });
        const play = (id: string, enqueue: string) => `media_player.play_media ${JSON.stringify({ entity_id: 'media_player.demo_lounge_audio', media_content_id: id, media_content_type: 'music', enqueue })}`;
        assert.deepEqual(await calls(), [play('library://playlist/2', 'replace')]);
        await library.locator('.tt').first().click({ timeout: 2000 });
        assert.deepEqual(await library.locator('.row b').allTextContents(), ['First Song', 'Second Song']);
        await library.locator('[data-a=queue]').click({ timeout: 2000 });
        await library.locator('.row').nth(1).click({ timeout: 2000 });
        assert.deepEqual(await calls(), [play('library://track/12', 'add')]);
        await library.locator('[data-a=back]').click({ timeout: 2000 });
        await library.locator('.th').first().click({ timeout: 2000 });
        assert.deepEqual(await calls(), [play('library://playlist/2', 'replace')], 'queueing ends with the list');
        await library.locator('[data-t=search]').click({ timeout: 2000 });
        await library.locator('#q').fill('example');
        await library.locator('.row').waitFor({ timeout: 2000 });
        assert.deepEqual(await library.locator('.gh').allTextContents(), ['Artists', 'Songs']);
        await library.locator('[aria-label="Close search"]').click({ timeout: 2000 });
        assert.deepEqual(await names(), ['Evening', 'Example Album', 'Morning']);
        assert.ok(await library.isVisible(), 'the library stays when something plays');
      },
    },
    {
      name: 'the library starts with the playlists when Music Assistant has no recent music', scenario: 'media-plex',
      async check(page) {
        await page.evaluate(() => {
          const { card } = window.testCard();
          const { callWS } = card.hass;
          card.hass = { ...card.hass, callWS: (msg) => msg.type === 'call_service' ? Promise.reject(new Error('Unknown action')) : callWS(msg) };
        });
        await page.locator('.head [data-tab=lights]').click();
        await page.locator('.head [data-tab=media]').click();
        const library = page.locator('lr-music-browser');
        await library.locator('.tile').first().waitFor({ timeout: 2000 });
        assert.deepEqual(await library.locator('.bar nav button').allTextContents(), ['Playlists', 'Albums', 'Artists']);
        assert.equal(await library.locator('.bar [aria-pressed=true]').textContent(), 'Playlists');
        assert.equal(await library.locator('.tile').count(), 3);
      },
    },
    {
      name: 'a speaker on the Media tab takes over the music, and the record stays in place through updates', scenario: 'media',
      async check(page) {
        const picked = () => page.locator('.speakers .on').textContent();
        assert.deepEqual(await page.locator('.speakers button').allTextContents(), ['Lounge', 'Study', 'TV'], 'the names in the profile');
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
        await page.locator('.speakers button', { hasText: 'Study' }).click({ timeout: 2000 });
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
      name: 'on a narrow screen the library is one row, and Movie night comes first while a film plays', scenario: 'media-plex',
      async check(page) {
        const tops = () => page.evaluate(() => ['.music', '.film'].map((part) => window.testElement(window.testCard().root, part, HTMLElement).getBoundingClientRect().top));
        const [music, film] = await tops();
        assert.ok(Math.abs(music! - film!) < 1, 'side by side');
        await page.setViewportSize({ width: 475, height: 718 });
        await page.locator('lr-music-browser[shelf]').waitFor({ timeout: 2000 });
        const [below, first] = await tops();
        assert.ok(first! < below!);
        await page.evaluate(() => {
          const { card } = window.testCard();
          card.hass = { ...card.hass, states: { ...card.hass.states, 'media_player.demo_plex': { state: 'idle', attributes: {} } } };
        });
        const [top, after] = await tops();
        assert.ok(top! < after!);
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
        assert.ok(await page.locator('lights-panel-card .list').isVisible());
        assert.match(await page.locator('#sum1').textContent() ?? '', /./);
        await page.locator('.head [data-tab=home]').click();
        await page.waitForFunction(() => window.testElement(window.testCard().root, '#plan', HTMLElement).clientWidth > 300, undefined, { timeout: 3000 });
        assert.equal(await page.locator('.rchip').count(), 9);
      },
    },
    {
      name: 'an update in the middle of a press does not lose the tap on a room’s power button', scenario: 'room-living',
      async check(page) {
        await page.locator('.room-power').hover(); // once the sheet has stopped sliding in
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
        const idle = page.locator('#rc-mu:visible,#rc-wx:visible,#rc-vac:visible');
        assert.equal(await idle.count(), 3);
        await page.locator('#rc1').click();
        assert.equal(await idle.count(), 0);
        const scenes = page.locator('#sheet [data-act=scene]:visible');
        assert.deepEqual(await scenes.allTextContents(), ['Chill', 'Energize']);
        await page.locator('#sheet .clean').click();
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
      name: 'chores picks rooms on the map and cleans them with one command, then follows the robot', scenario: 'now',
      async check(page) {
        const robot = (state: string, status: string) => page.evaluate(({ state, status }) => {
          const { card, config } = window.testCard();
          const h = card.hass;
          card.hass = { ...h, states: { ...h.states, [String(config.vacuum)]: { state, attributes: {} }, [String(config.vacuum_status)]: { state: status } } };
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
        assert.deepEqual(await page.locator('.rchip.pick .n').allTextContents(), ['Bathroom', 'Office']);
        await page.locator('#rc8').dispatchEvent('click'); // the balcony
        assert.match(await page.locator('.toast.on').textContent() ?? '', /doesn’t clean the balcony/);
        await go.click();
        const calls = await page.evaluate(() => window.calls);
        assert.equal(calls.length, 1);
        assert.match(calls[0]!, /"aiid":16,"params":\["\d+,\d+"\]/);
        await robot('cleaning', 'sweeping');
        assert.deepEqual(await page.locator('.cl-go button').allTextContents(), ['Pause', 'Send home']);
        await page.locator('#rc0').click();
        assert.equal(await page.locator('.rchip.pick').count(), 2, 'no new picks while it cleans');
        await robot('docked', 'gochargebuildingmap'); // the vacuum says so before it is there
        assert.deepEqual(await page.locator('.cl-go button').allTextContents(), ['On its way home']);
        assert.ok(!(await page.locator('.cl-top').textContent())!.includes('On the dock'));
        await robot('returning', 'charging'); // and later than the status
        assert.equal(await go.textContent(), 'Clean everywhere');
        await page.evaluate(() => { window.calls = []; });
        await go.click();
        assert.deepEqual(await page.evaluate(() => window.calls), ['vacuum.start {"entity_id":"vacuum.demo_robot_robot_cleaner"}']);
        await page.goBack();
        await page.waitForFunction(() => !window.testCard().card.classList.contains('chores'), undefined, { timeout: 3000 });
        assert.equal(await page.locator('.head [aria-current=page]').textContent(), 'Home');
        assert.equal(await page.locator('.rchip.pick,.rchip[aria-pressed]').count(), 0);
        assert.ok(await page.locator('#rc-mu').isVisible());
      },
    },
    {
      name: 'chores picks two map rooms the robot knows as one together, and waits for the dock', scenario: 'now',
      async check(page) {
        await page.evaluate(() => {
          const { card, config } = window.testCard();
          const rooms = config.vac_rooms as Record<string, number>;
          const hass = card.hass;
          card.setConfig({ vac_rooms: { ...rooms, hallway: rooms.living } });
          card.hass = { ...hass };
        });
        await page.locator('#b-vac').click(); // the dock on the map opens Chores
        await page.locator('#rc2').click(); // the hallway
        assert.equal(await page.locator('.cl-what > span').textContent(), 'Living room and hallway');
        assert.equal(await page.locator('[data-cl=go]').textContent(), 'Clean living room and hallway');
        await page.locator('[data-cl=go]').click();
        await page.evaluate(() => {
          const { card, config } = window.testCard();
          const h = card.hass;
          card.hass = { ...h, states: { ...h.states, [String(config.vacuum_status)]: { state: 'stationworking' } } };
        });
        assert.match(await page.locator('.cl-sub').textContent() ?? '', /Getting ready to clean/);
        assert.deepEqual(await page.locator('.cl-go button').allTextContents(), ['Send home']);
        await page.locator('.cl [data-cl=settings]').click();
        assert.ok(await page.locator('#wpop vacuum-panel-card .only').isVisible());
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#wpop.open').count(), 0);
      },
    },
    {
      name: 'compact controls fit through folding and rotation', scenario: 'offline',
      async check(page) {
        await page.locator('.layer-toggle').click();
        await page.locator('[data-view=humidity]').click();
        for (const [width,height] of [[360,740],[480,620],[680,420],[844,390],[360,740]] as const) {
          await page.setViewportSize({width,height});
          await page.waitForFunction(() => {
            const {card, root} = window.testCard();
            return card.classList.contains('compact') &&
              card.classList.contains('isport') === (innerHeight > innerWidth * 1.15) &&
              card.classList.contains('narrow') === (innerWidth < 600);
          }, undefined, {timeout:3000});
          await page.locator('.layer-toggle').click();
          assert.ok(await page.locator('#time').isVisible());
          const bar = width < 600 ? '.low' : '.head';
          for (const selector of [bar + ' [data-tab=home]', bar + ' [data-tab=chores]', '#alc', '.layer-toggle','[data-view=lighting]','[data-view=temperature]','[data-view=humidity]','[data-view=occupancy]']) {
            const box = (await page.locator(selector).boundingBox())!;
            assert.ok(box.height >= 44 && box.x >= 0 && box.x+box.width <= width, selector + ' at ' + width);
          }
          assert.equal(await page.locator('.layers .on').textContent(), 'Humidity');
          assert.equal(await page.locator('#rv0').textContent(), 'Unknown');
          assert.equal(await page.locator('#plan.sensors').count(), 1);
          assert.ok(await page.locator('.layers button').evaluateAll(buttons => buttons.every(b => b.scrollWidth <= b.clientWidth)));
          await page.keyboard.press('Escape');
          assert.equal(await page.locator('.layers').isVisible(), false);
        }
        assert.deepEqual(await page.evaluate(() => window.calls), []);
      },
    },
    {
      name: 'unfolding restores fixtures and portrait scrolls the plan and controls together', scenario: 'now',
      async check(page) {
        const touch = await page.context().newCDPSession(page);
        const swipe = async (x: number, y: number, step = -20) => {
          for (let i = 0; i <= 6; i++) {
            await touch.send('Input.dispatchTouchEvent', {
              type: i === 0 ? 'touchStart' : 'touchMove', touchPoints: [{ x, y: y + i * step }],
            });
            await page.waitForTimeout(20);
          }
          // Release after the finger has stopped so inertia won't affect the next swipe.
          await page.waitForTimeout(120);
          await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        };
        for (const [width, height] of [[360, 740], [884, 752], [752, 884], [690, 830], [660, 600], [830, 690], [360, 740]] as const) {
          await page.setViewportSize({ width, height });
          const stacked = width > 360 && (width < 750 || height > width);
          await page.waitForFunction(({ stacked, width }) => {
            const { card, root } = window.testCard();
            // Two consecutive portrait sizes share the class before ResizeObserver fits the plan.
            if (stacked && Math.abs(root.querySelector('#plan')!.clientWidth - root.querySelector('#stage')!.clientWidth) > 1) return false;
            return card.classList.contains('stacked') === stacked &&
              card.classList.contains('compact') === (width === 360) && card.clientWidth === width;
          }, { stacked, width }, { timeout: 3000 });
          assert.ok(await page.locator('#time').isVisible());
          assert.equal(await page.locator('#fx1-0').isVisible(), width !== 360);
          const player = (await page.locator('#rc-mu .pl').boundingBox())!;
          const actions = (await page.locator('#rc-act').boundingBox())!;
          assert.equal(player.width, actions.width);
          if (width === 360) continue;
          const plan = (await page.locator('#plan').boundingBox())!;
          const rail = (await page.locator('#rail').boundingBox())!;
          if (stacked) {
            assert.ok(rail.y >= plan.y + plan.height - 1 && plan.width > width * .85);
            await page.locator('#root').evaluate(el => { el.scrollTop = 0; });
            await swipe(width / 2, height / 2);
            await page.waitForFunction(() => window.testCard().root.querySelector('#root')!.scrollTop > 0, undefined, { timeout: 2000 });
            assert.ok((await page.locator('#time').boundingBox())!.y >= 0);
            assert.ok(await page.locator('#rail').evaluate(el => getComputedStyle(el).overflowY === 'visible'));
            if (width === 752) {
              const scroll = page.locator('#root');
              await scroll.evaluate(el => { el.scrollTop = 300; });
              const music = (await page.locator('#rc-mu .pl').boundingBox())!;
              await swipe(music.x + music.width / 2, music.y + music.height / 2);
              assert.ok(await scroll.evaluate(el => el.scrollTop > 300), 'swipe on player');
              const before = await scroll.evaluate(el => el.scrollTop);
              await swipe(width / 2, 30, 20);
              assert.ok(await scroll.evaluate((el, start) => el.scrollTop < start, before), 'swipe on header');
            }
          } else {
            assert.ok(rail.x >= plan.x + plan.width - 1 && plan.y >= 0);
          }
        }
        await touch.detach();
        assert.deepEqual(await page.evaluate(() => window.calls), []);
      },
    },
    {
      name: 'a map reconfigured and reattached still routes a nested alert tap exactly once',
      scenario: 'alerts',
      async check(page) {
        await page.evaluate(() => {
          const { card, config, root } = window.testCard();
          card.remove();
          card.setConfig(config);
          document.body.appendChild(card);
          window.events.length = 0;
          window.testElement(root, '[data-alert] ha-icon', HTMLElement).click();
        });
        const rows = page.locator('dialog[open] .warning-list button');
        assert.equal(await rows.count(), 7);
        assert.equal(await rows.first().innerText(), 'Smoke detected');
        assert.equal(await rows.last().innerText(), 'Laundry waiting');
        assert.deepEqual(await page.evaluate(() => window.events), []);
        await rows.first().click({ timeout: 3000 });
        assert.equal(await page.locator('dialog[open]').count(), 0);
        assert.deepEqual(await page.evaluate(() => window.events), ['more-info binary_sensor.demo_smoke_detector_smoke']);
      },
    },
    {
      name: 'warnings refresh in place and Escape dismisses the list',
      scenario: 'alerts',
      async check(page) {
        await page.locator('[data-alert]').click({ timeout: 3000 });
        await page.evaluate(() => {
          const { card, config } = window.testCard();
          if (typeof config.smoke !== 'string') throw new Error('Missing smoke sensor');
          const h = card.hass;
          card.hass = { ...h, states: { ...h.states, [config.smoke]: { state: 'off' } } };
        });
        const rows = page.locator('dialog[open] .warning-list button');
        assert.equal(await rows.count(), 6);
        assert.equal(await rows.getByText('Smoke detected').count(), 0);
        await page.keyboard.press('Escape');
        await page.locator('dialog[open]').waitFor({ state: 'detached', timeout: 3000 });
        assert.deepEqual(await page.evaluate(() => window.calls), []);
      },
    },
    {
      name: 'warnings open the selected room or laundry without toggling devices',
      scenario: 'alerts',
      async check(page) {
        const pill = page.locator('[data-alert]');
        await pill.click({ timeout: 3000 });
        await page.locator('[data-warningroom]').first().click({ timeout: 3000 });
        assert.equal(await page.locator('#sheet.open').count(), 1);
        await pill.click({ timeout: 3000 });
        await page.locator('[data-warningwash]').click({ timeout: 3000 });
        assert.equal(await page.locator('#wpop.open').count(), 1);
        assert.deepEqual(await page.evaluate(() => window.calls), []);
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
        assert.equal(await page.locator('#sheet button[data-act="tg"]').count(), 0);
        assert.deepEqual(await page.evaluate(() => window.calls), []);
      },
    },
    {
      name: 'washer animates only the clothes and stops on pause',
      scenario: 'day-busy',
      async check(page) {
        const animations = await page.evaluate(() => {
          const { card, config, root } = window.testCard();
          const badge = window.testElement(root, '#b-wash', HTMLElement);
          const moving = badge.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation && a.animationName === 'spin');
          const targets = moving.map((a) => a.effect instanceof KeyframeEffect && a.effect.target?.matches('.drum'));
          const id = config.washer;
          if (typeof id !== 'string') throw new Error('Missing washer');
          const h = card.hass;
          card.hass = { ...h, states: { ...h.states, [id]: { state: 'pause' } } };
          return [targets, !!badge.querySelector('.drum')];
        });
        assert.deepEqual(animations, [[true], false]);
      },
    },
    {
      name: 'map laundry runs independently and sends one washer command',
      scenario: 'laundry',
      async check(page) {
        const panel = page.locator('#wbox dashboard-laundry-panel');
        assert.equal(await panel.count(), 1);
        for (const [width, height] of [[1400, 900], [768, 1024], [390, 844]] as const) {
          await page.setViewportSize({ width, height });
          const size = await panel.evaluate((el) => ({
            width: el.clientWidth,
            overflow: el.scrollWidth - el.clientWidth,
          }));
          assert.ok(size.width >= Math.min(480, width * 0.9) && size.width <= Math.min(480, width));
          assert.equal(size.overflow, 0);
        }
        assert.equal(await panel.locator('#s-history, #s-weather').count(), 0);
        await panel.locator('[data-a="wpower"]').click({ timeout: 3000 });
        assert.deepEqual(await page.evaluate(() => window.calls), [
          'switch.toggle {"entity_id":"switch.demo_washing_machine_power"}',
        ]);
        await page.locator('#wpop [data-act="wclose"]').click({ timeout: 3000 });
        assert.equal(await panel.count(), 0);
      },
    },
    {
      name: 'an open player reacts to one changed attribute at a time',
      scenario: 'music',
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
          const popup = (selector: string) => window.testElement(root, '#mpop ' + selector, HTMLElement);
          const before = popup('.pl-dur').textContent;
          change({ media_duration: 600 });
          const durationChanged = popup('.pl-dur').textContent !== before;
          change({ volume_level: 0.43 });
          const volume = window.testElement(root, '#mpop .pl-v', HTMLInputElement).value;
          change({ media_artist: 'Test Artist' });
          const artist = popup('.pl-s').textContent ?? '';
          const shuffle = () => window.testElement(root, '#rc-mu .pl-sh', HTMLButtonElement);
          shuffle().focus();
          shuffle().click();
          change({ shuffle: true });
          return { durationChanged, volume, artist, active: shuffle().classList.contains('on') };
        });
        assert.equal(result.volume, '43');
        assert.match(result.artist, /Test Artist/);
        assert.ok(result.durationChanged);
        assert.ok(result.active);
        assert.deepEqual(await page.evaluate(() => window.calls), ['media_player.shuffle_set {"entity_id":"media_player.demo_lounge_audio","shuffle":true}']);
      },
    },
  ],
};
