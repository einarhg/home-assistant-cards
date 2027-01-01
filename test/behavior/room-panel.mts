import assert from 'node:assert/strict';
import type { Settings } from '../../config/load.mts';
import { roomlessDetectors } from '../fixtures/room-panel.mts';
import { CAST } from '../states.mts';
import { fitsPanel, fitsPhone, inNoTime, leaveHolding, rollingTap, setState, SMOKE } from './common.mts';
import type { Behavior } from './common.mts';

export const roomPanel: Behavior[] = [...['home-now', 'home-busy', 'lights', 'movie', 'movie-shelf', 'movie-shelf-lights', 'music-playing', 'music-stop', 'music-plex', 'townhouse-bedroom', 'bedroom', 'bedroom-busy', 'covers', 'alarm', 'alarm-simple'].map(fitsPanel),
  fitsPhone('home-now'), fitsPhone('bedroom-phone'), fitsPhone('alarm-off'), {
  name: 'media switches between Plex and music without interrupting either', scenario: 'music-playing',
  async check(page) {
    await page.evaluate(async () => {
      await window.changeHome({ films: {
        tv: 'tv', player: 'media_player.demo_plex', module: 'plex', script: 'script.demo_movie', saved: 'scene.demo_movie_before',
        lamps: [{ id: 'tv', name: 'Backlight', lights: ['light.demo_tv_backlight'], film: 30, intermission: 20 }],
      } });
      const { card } = window.testCard();
      const h = card.hass;
      card.hass = { ...h, states: { ...h.states,
        'media_player.demo_plex': {state:'playing', attributes:{media_title:'Example', supported_features:152127}},
        'media_player.demo_main_tv': {state:'playing', attributes:{source:'Plex'}},
      }};
    });
    assert.ok(await page.locator('.pl.page .transport').isVisible());
    await page.locator('[data-source=music]').click();
    assert.ok(await page.locator('.pl.page .pl-vol').isVisible());
    await page.locator('[data-source=film]').click();
    assert.deepEqual(await page.evaluate(() => window.calls), []);
    await page.locator('[data-film=playback]').click();
    assert.deepEqual(await page.evaluate(() => window.calls), ['media_player.media_pause {"entity_id":"media_player.demo_plex"}']);
  },
}, {
  name: 'the posters are all on the screen and large enough for a finger, and make place for the drawing once the lights are set', scenario: 'movie-shelf-lights',
  async check(page) {
    const boxes = (of = '.poster') => page.locator(of).evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
    const buttons = await page.locator('nav.btns .btn').evaluateAll((all) => Math.min(...all.map((el) => el.getBoundingClientRect().left)));
    const all = await boxes(), { width, height } = page.viewportSize()!;
    assert.equal(all.length, 8);
    for (const box of all) assert.ok(box.width >= 48 && box.height >= 72 && box.bottom <= height && box.right <= Math.min(width, buttons), JSON.stringify(box));
    const pictures = await boxes('.pic');
    pictures.forEach((box, i) => assert.ok(pictures.every((other, j) => i === j || box.right <= other.left || other.right <= box.left || box.bottom <= other.top || other.bottom <= box.top), 'none lies on another'));
    assert.equal(await page.locator('.bars').count(), 0);
    await setState(page, 'scene.demo_movie_before', 'unknown');
    await page.locator('.bars').waitFor();
    assert.deepEqual(await boxes(), []);
  },
}, {
  name: 'the music page has the controls of a film on the TV’s Cast player, and they work on that one', scenario: 'music-plex',
  async check(page) {
    await setState(page, 'media_player.demo_plex', 'unavailable');
    await page.evaluate((id) => {
      const { card } = window.testCard(), { hass } = card;
      card.hass = { ...hass, states: { ...hass.states, [id]: { state: 'playing', attributes: { app_name: 'Plex', media_title: 'Paper Orchard', supported_features: 152451 } } } };
    }, CAST);
    await page.getByText('Paper Orchard').waitFor();
    await page.locator('[data-film=playback]').click();
    assert.deepEqual(await page.evaluate(() => window.calls), [`media_player.media_pause {"entity_id":"${CAST}"}`]);
  },
}, {
  name: 'replacing the thermostat cancels queued taps', scenario: 'home-now',
  async check(page) {
    await page.evaluate(() => {
      const { card, root } = window.testCard();
      window.testElement(root, '[data-act=plus]', HTMLButtonElement).click();
      card.setConfig({ room: 'bedroom' });
    });
    await page.waitForTimeout(500);
    assert.deepEqual(await page.evaluate(() => window.calls), []);
  },
}, {
  name: 'a target just tapped is still sent when the panel goes to another page', scenario: 'home-now',
  async check(page) {
    await page.locator('[data-act=plus]').click();
    await page.evaluate(() => window.testCard().card.remove());
    await page.waitForTimeout(500);
    const calls = await page.evaluate(() => window.calls);
    assert.equal(calls.length, 1);
    assert.match(calls[0]!, /^climate\.set_temperature /);
  },
}, {
  name: 'the bulb switches the light, and dragging anywhere else on its tile dims it', scenario: 'home-busy',
  async check(page) {
    await page.locator('.bulb').click();
    const box = (await page.locator('#lsl').boundingBox())!;
    await page.mouse.move(box.x + box.width * .4, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * .75, box.y + 30);
    assert.equal(await page.locator('#lsl .lvb-v').textContent(), '75%');
    await page.mouse.up();
    // the lava lamp can't dim, so the command goes to the bulbs that can
    const calls = await page.evaluate(() => window.calls);
    assert.equal(calls.length, 2);
    assert.equal(calls[0], 'light.turn_off {"entity_id":["light.demo_living_room"]}');
    assert.match(calls[1]!, /^light\.turn_on .*"brightness_pct":75/);
    assert.ok(!calls[1]!.includes('lava'));
  },
}, {
  name: 'a tap counts once, also when the finger rolls, and not when it comes up somewhere else', scenario: 'home-busy', finger: true,
  async check(page) {
    const taps = () => page.evaluate(() => window.calls.splice(0).length);
    for (const pixels of [0, 6, 20, 35]) {
      await rollingTap(page, '[data-act=scene]', pixels);
      assert.equal(await taps(), 1, `${pixels} pixels`);
    }
    await rollingTap(page, '[data-act=scene]', 200);
    assert.equal(await taps(), 0);
  },
}, {
  name: 'a finger that rolls on a button with a second tap doesn’t give both', scenario: 'home-day', finger: true,
  async check(page) {
    // It scrolls under a finger until it has seen that it fills the screen, and a second tap has only three seconds: on a busy computer that isn't much.
    await page.waitForFunction(() => window.testCard().card.classList.contains('whole'));
    await inNoTime(page, async () => {
      for (const [pixels, calls] of [[4, 0], [20, 1]] as const) {
        await rollingTap(page, '.chips [data-act=emptied]', pixels);
        assert.equal(await page.evaluate(() => window.calls.length), calls);
      }
    });
  },
}, {
  name: 'what was tapped shows before Home Assistant says so, and a second tap undoes it', scenario: 'home-busy',
  async check(page) {
    const light = () => page.locator('#lsl .lvb-v').textContent(), before = await light();
    await page.locator('.bulb').click();
    assert.equal(await light(), 'Off');
    await page.locator('.bulb').click();
    assert.equal(await light(), before);
    assert.deepEqual(await page.evaluate(() => window.calls.splice(0).map((call) => call.split(' ')[0])), ['light.turn_off', 'light.turn_on']);
    await page.locator('[data-act=scene]').first().click();
    assert.ok(await page.locator('[data-act=scene].on').isVisible());
    await page.locator('[data-act=scene].on').waitFor({ state: 'detached' });
    await page.locator('[data-mode=off]').click();
    assert.equal(await page.locator('[data-mode=off]').getAttribute('aria-pressed'), 'true');
  },
}, {
  name: 'a light that doesn’t take a new level shows the one it has again', scenario: 'home-busy',
  async check(page) {
    const bar = page.locator('#lsl');
    const shown = () => bar.evaluate((el: HTMLElement) =>
      [el.querySelector('.lvb-v')!.textContent, el.style.getPropertyValue('--lp'), el.querySelector('[role=slider]')!.getAttribute('aria-valuenow')].join(' '));
    const [before, { x, y, width, height }] = [await shown(), (await bar.boundingBox())!];
    await page.mouse.move(x + 0.9 * width, y + 0.2 * height);
    await page.mouse.down();
    await page.mouse.up();
    const [call] = await page.evaluate(() => window.calls);
    const asked = /"brightness_pct":(\d+)/.exec(call!)![1];
    assert.equal(await shown(), `${asked}% ${asked}% ${asked}`);
    await page.waitForFunction((before) => window.testCard().root.querySelector('#lsl .lvb-v')?.textContent === before, before.split(' ')[0]);
    assert.equal(await shown(), before);
  },
}, {
  name: 'each lamp has its own bar and switch, and the way back needs no other dashboard view', scenario: 'lights',
  async check(page) {
    assert.deepEqual(await page.locator('.lgrid .lvb-n').allTextContents(), ['Ceiling', 'Tri', 'Globe', 'Floor lamp', 'TV backlight', 'Lava lamp', 'Hallway', 'Spot']);
    await page.locator('[data-act=lamp][data-k="6"]').click();
    await page.locator('[data-act=lamp][data-k="2"]').click(); // offline
    assert.equal(await page.locator('.toast.on').textContent(), 'Globe is offline');
    await page.locator('.back').click();
    assert.ok(await page.locator('.therm').isVisible());
    assert.deepEqual(await page.evaluate(() => [window.calls, window.events]), [['light.turn_off {"entity_id":["light.demo_hallway"]}'], []]);
  },
}, {
  name: 'a message stays when the home changes under it, and other pages still open', scenario: 'lights',
  async check(page) {
    const toast = page.locator('.toast.on');
    await page.locator('[data-act=lamp][data-k="2"]').click();
    await page.evaluate(() => window.changeHome({ 'rooms.hallway.name': 'Corridor' }));
    assert.equal(await toast.textContent(), 'Globe is offline');
    await page.locator('.lamps').click(); // it started over on Home
    assert.ok(await page.locator('.lights').isVisible());
    await toast.waitFor({ state: 'detached', timeout: 4000 });
  },
}, {
  name: 'All off is for every lamp on the Lights page, also one that is in no group of the room', scenario: 'lights-off',
  async check(page) {
    await page.evaluate(async () => {
      const { plan } = window.settings as Settings;
      const floor = plan!.floors.findIndex(({ rooms }) => rooms.living);
      const { label, lamps = [] } = plan!.floors[floor]!.rooms.living!;
      await window.changeHome({ [`plan.floors.${floor}.rooms.living.lamps`]: [...lamps, { name: 'Extra', lights: ['light.extra'], at: label }] });
      const { card } = window.testCard();
      card.hass = { ...card.hass, states: { ...card.hass.states, 'light.extra': { state: 'on', attributes: {} } } };
    });
    const button = page.locator('.lgrid>.btn');
    assert.equal(await button.textContent(), 'Room off');
    await button.click();
    assert.deepEqual(await page.evaluate(() => window.calls), ['light.turn_off {"entity_id":["light.extra"]}']);
  },
}, {
  name: 'a home without rooms, or without settings, says so, and music needs no room', scenario: 'home-now',
  async check(page) {
    const show = (settings: unknown, options?: Record<string, unknown>) => page.evaluate(({ settings, options }) => {
      const { card } = window.testCard();
      window.settings = settings;
      card.hass = window.makeHass(card.hass.states);
      if (options) card.setConfig(options);
    }, { settings, options });
    const settings = await page.evaluate(() => window.settings);
    const player = { kind: 'player', id: 'speaker', name: 'Speaker', entity: 'media_player.demo_lounge_audio' };
    await show({ version: 2, rooms: {}, devices: [player] });
    await page.getByText('This home has no rooms in its settings').click();
    for (const detector of roomlessDetectors) {
      await show({ version: 2, rooms: {}, devices: [player, detector] });
      await setState(page, SMOKE, 'on');
      await page.locator('.danger[role=alert]').waitFor();
      await show({ version: 2, rooms: { den: { name: 'Den' } }, devices: [player, detector] });
      await show({ version: 2, rooms: {}, devices: [player, detector] });
      await page.locator('.danger').waitFor();
      await setState(page, SMOKE, 'off');
      assert.equal(await page.locator('.danger').count(), 0);
    }
    await show(await page.evaluate(() => window.settings), { page: 'music' });
    await page.locator('.pl.page .pl-t').click();
    await show(undefined);
    await page.locator('.trouble').click(); // whatever goes wrong on the page is a mistake too
    await show(settings, { page: 'home' });
    await page.locator('.therm').waitFor();
  },
}, {
  name: 'one tap moves every curtain of the room, and its page moves one', scenario: 'bedroom',
  async check(page) {
    await page.locator('.cov [data-do=close_cover]').click();
    await page.locator('.cv-h').click();
    assert.deepEqual(await page.locator('.cv-n b').allTextContents(), ['Left curtain', 'Right curtain']);
    await page.locator('[data-do=open_cover][data-k="1"]').click();
    await page.locator('[data-do=stop_cover][data-k="1"]').click();
    assert.deepEqual(await page.evaluate(() => window.calls), [
      'cover.close_cover {"entity_id":["cover.demo_curtain","cover.demo_curtain_2"]}',
      'cover.open_cover {"entity_id":["cover.demo_curtain_2"]}', 'cover.stop_cover {"entity_id":["cover.demo_curtain_2"]}',
    ]);
  },
}, {
  name: 'plain glass blurs nothing on any page of a panel, and only where it is asked for', scenario: 'movie',
  async check(page) {
    /** How much blurs what is behind it, also in the cards within this one. */
    const blurred = () => page.evaluate(() => {
      const within = (root: ShadowRoot): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? within(el.shadowRoot) : [])]);
      return within(window.testCard().root).filter((el) => getComputedStyle(el).backdropFilter.startsWith('blur')).length;
    });
    const colour = () => page.locator('.card').first().evaluate((el) => getComputedStyle(el).backgroundColor);
    const glass = async () => ({ blurred: await blurred(), colour: await colour() });
    await page.evaluate(() => window.testCard().card.setConfig({}));
    await page.locator('.card.light').waitFor();
    const usual = await glass();
    await page.evaluate(() => window.testCard().card.setConfig({ glass: 'plain' }));
    const plain = await glass();
    assert.equal(plain.blurred, 0);
    assert.notEqual(plain.colour, usual.colour, 'nearly solid');
    await page.evaluate(() => window.testCard().card.setConfig({ glass: 'plain', page: 'movie' }));
    await page.locator('movie-night-card').waitFor();
    assert.equal(await blurred(), 0);
    await page.evaluate(() => window.testCard().card.setConfig({ glass: 'milky' }));
    assert.match(await page.locator('.trouble').innerText(), /frosted or plain/);
    await page.evaluate(() => window.testCard().card.setConfig({ glass: 'frosted' }));
    await page.locator('.card.light').waitFor();
    assert.deepEqual(await glass(), usual);
  },
}, {
  name: 'what a panel doesn’t show takes it no work, and what it shows is there at once', scenario: 'home-now',
  async check(page) {
    const worked = await page.evaluate(async () => {
      const { card } = window.testCard(), counted = card as typeof card & { signature(hass: unknown): string };
      const { signature } = counted;
      let times = 0;
      counted.signature = function count(hass) {
        times++;
        return signature.call(this, hass);
      };
      const change = (id: string, state: string) => {
        times = 0;
        card.hass = { ...card.hass, states: { ...card.hass.states, [id]: { ...card.hass.states[id], state } } };
        return times;
      };
      change('sensor.of_another_room', '0'); // one more entity: it might be a speaker or a scene
      const other = [change('sensor.of_another_room', '1'), change('sensor.of_another_room', '2')];
      const light = Object.keys(card.hass.states).filter((id) => id.startsWith('light.')).map((id) => change(id, 'unavailable'));
      const own = card.hass;
      times = 0;
      card.hass = own;
      return { other, light: light.some((n) => n === 1), clock: times };
    });
    assert.deepEqual(worked, { other: [0, 0], light: true, clock: 1 });
  },
}, {
  name: 'bad hide options stay on this panel and recover on correction', scenario: 'home-now',
  async check(page) {
    await page.evaluate(() => window.testCard().card.setConfig({ hide: true }));
    assert.match(await page.locator('.trouble').innerText(), /hide/);
    await page.evaluate(() => window.testCard().card.setConfig({ hide: ['music'] }));
    await page.locator('.card.light').waitFor();
  },
}, {
  name: 'refusing the new time leaves the old alarm off', scenario: 'alarm-off',
  async check(page) {
    await page.evaluate(() => {
      window.testCard().card.hass.callService = async (domain) => {
        window.calls.push(domain);
        throw new Error('Refused');
      };
    });
    await page.locator('[data-k="0"][data-by="60"]').click();
    await page.locator('.al-c').first().locator('.al-on[aria-pressed=false]').waitFor();
    assert.deepEqual(await page.evaluate(() => window.calls), ['input_datetime']);
  },
}, {
  name: 'taps on the alarm add up before Home Assistant answers, go past midnight, and turn it on', scenario: 'alarm-off',
  async check(page) {
    await page.locator('[data-k="0"][data-by="60"]').click();
    await page.locator('[data-k="0"][data-by="60"]').click();
    await page.locator('[data-k="0"][data-by="-5"]').click();
    const weekdays = page.locator('.al-c').first();
    assert.equal(await weekdays.locator('.al-t').textContent(), '12:30 AM');
    assert.equal(await weekdays.locator('.al-on').getAttribute('aria-pressed'), 'true');
    const time = (time: string) => `input_datetime.set_datetime {"entity_id":"input_datetime.demo_wake_up","time":"${time}"}`;
    const on = 'input_boolean.turn_on {"entity_id":"input_boolean.demo_wake_up"}';
    assert.deepEqual(await page.evaluate(() => window.calls), [time('23:35:00'), on, time('00:35:00'), time('00:30:00')]);
    // Somebody sets it elsewhere, once Home Assistant has said what was set here.
    await setState(page, 'input_datetime.demo_wake_up', '00:30:00');
    await setState(page, 'input_boolean.demo_wake_up', 'on');
    await setState(page, 'input_datetime.demo_wake_up', '06:45:00');
    assert.equal(await weekdays.locator('.al-t').textContent(), '6:45 AM');
    await weekdays.locator('.al-on').click();
    assert.equal((await page.evaluate(() => window.calls)).at(-1), 'input_boolean.turn_off {"entity_id":"input_boolean.demo_wake_up"}');
  },
}, {
  name: 'the weekend has its own time and switch, and Home says when the alarm rings next, with its day when that is far off', scenario: 'alarm',
  async check(page) {
    await page.locator('[data-k="1"][data-by="60"]').click();
    assert.deepEqual(await page.locator('.al-t').allTextContents(), ['07:00', '10:30']);
    await page.locator('.al-on[data-k="0"]').click();
    assert.deepEqual(await page.evaluate(() => window.calls), [
      'input_datetime.set_datetime {"entity_id":"input_datetime.demo_wake_up_weekend","time":"10:30:00"}',
      'input_boolean.turn_on {"entity_id":"input_boolean.demo_wake_up_weekend"}', 'input_boolean.turn_off {"entity_id":"input_boolean.demo_wake_up"}',
    ]);
    await page.locator('.back').click();
    assert.equal(await page.locator('.chips [data-path=alarm]').textContent(), 'Sat 10:30'); // it is Thursday
    await setState(page, 'input_boolean.demo_wake_up_weekend', 'on');
    await setState(page, 'input_boolean.demo_wake_up_weekend', 'off');
    assert.equal(await page.locator('.chips [data-path=alarm]').textContent(), 'Alarm off');
  },
}, {
  name: 'what the alarm does is set on its page: the curtains, the lights, how bright and how slowly', scenario: 'alarm',
  async check(page) {
    await page.locator('[data-act=alarm-does][data-k=covers]').click();
    const drag = async (what: string, to: number, shown: string) => {
      const bar = page.locator(`[data-alarm=${what}]`), { x, y, width, height } = (await bar.boundingBox())!;
      await page.mouse.move(x + 0.3 * width, y + height / 2);
      await page.mouse.down();
      await page.mouse.move(x + to * width, y + height / 2);
      assert.equal(await bar.locator('.lvb-v').textContent(), shown);
      await page.mouse.up();
    };
    await drag('brightness', 0.4737, '50%');
    await page.waitForTimeout(800); // a bar is held for a moment after a change
    await drag('minutes', 30 / 59, '31 min'); // center of step 31 on a 1–60 range
    await page.waitForTimeout(800);
    await page.locator('[data-act=alarm-does][data-k=lights]').click();
    assert.deepEqual(await page.evaluate(() => window.calls), [
      'input_boolean.turn_off {"entity_id":"input_boolean.demo_wake_up_curtains"}',
      'input_number.set_value {"entity_id":"input_number.demo_wake_up_brightness","value":50}',
      'input_number.set_value {"entity_id":"input_number.demo_wake_up_minutes","value":31}',
      'input_boolean.turn_off {"entity_id":"input_boolean.demo_wake_up_lights"}',
    ]);
    assert.equal(await page.locator('.al-does .lvb.dis').count(), 2);
  },
}, {
  name: 'what a panel hides is nowhere on it, also on a view of its own', scenario: 'bedroom',
  async check(page) {
    const shows = () => page.locator('[data-path=movie],[data-path=music],[data-pl],.mroot').count();
    assert.equal(await shows(), 0);
    await page.evaluate(() => window.testCard().card.setConfig({ page: 'music', room: 'bedroom', hide: ['films', 'music'] }));
    await page.locator('.therm').waitFor();
    assert.equal(await shows(), 0);
    await page.evaluate(() => window.testCard().card.setConfig({ page: 'home', room: 'bedroom', hide: ['films'] }));
    await page.locator('.pl.strip').waitFor();
    assert.equal(await page.locator('[data-path=movie]').count(), 0);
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
    await scenes.last().click();
    assert.deepEqual(await page.evaluate(() => window.calls), ['scene.turn_on {"entity_id":"scene.demo_living_room_more_3"}']);
  },
}, {
  name: 'a redraw keeps unsaved Movie night levels, and smoke still covers them', scenario: 'movie',
  async check(page) {
    const set = (id: string, state: string, attributes = {}) => page.evaluate(({ id, state, attributes }) => {
      const { card } = window.testCard();
      card.hass = { ...card.hass, states: { ...card.hass.states, [id]: { state, attributes } } };
    }, { id, state, attributes });
    await page.locator('[data-a=edit]').click();
    await page.locator('[data-group=floor]').press('End');
    await page.evaluate(() => window.changeHome({ 'rooms.kitchen.name': 'Galley' }));
    await set('sun.sun', 'above_horizon', { elevation: 30 }); // another sky, so the page is drawn again
    assert.equal(await page.locator('[data-group=floor] .lvb-v').textContent(), '100%');
    await set(SMOKE, 'on');
    assert.ok(await page.locator('.danger').isVisible());
    assert.deepEqual(await page.evaluate(() => window.calls), []);
  },
}, {
  name: 'a dial that leaves the page while it is held sets nothing when it is back', scenario: 'home-now',
  async check(page) {
    await leaveHolding(page, '.hit', 'there');
    await page.waitForTimeout(700); // a target is sent after a moment
    assert.deepEqual(await page.evaluate(() => window.calls), []);
  },
}, {
  name: 'the sky stays while the pages change, and a page that comes back is the one that was there, with what is new', scenario: 'home-busy',
  async check(page) {
    await page.evaluate(() => window.changeHome({ 'home.background_style': 'abstract' }));
    await page.locator('.weather-sky canvas,.weather-sky .gliding').first().waitFor({ state: 'attached' });
    const parts = await page.evaluateHandle(() => {
      const { root } = window.testCard();
      return { sky: root.querySelector('.weather-sky'), picture: root.querySelector('.weather-sky')!.querySelector('canvas,.gliding'), bar: root.querySelector('#lsl') };
    });
    await page.locator('.lamps').click();
    await page.locator('.lgrid').waitFor();
    assert.equal(await page.locator('#lsl').count(), 0);
    await page.evaluate(() => {
      const { card } = window.testCard(), { hass } = card;
      card.hass = { ...hass, states: Object.fromEntries(Object.entries(hass.states).map(([id, state]) => [id, id.startsWith('light.') && state ? { ...state, state: 'off' } : state])) };
    });
    await page.locator('.back').click();
    await page.locator('#lsl').waitFor();
    assert.deepEqual(await parts.evaluate(({ sky, picture, bar }) => {
      const { root } = window.testCard();
      return [sky === root.querySelector('.weather-sky'), !!picture?.isConnected, bar === root.querySelector('#lsl')];
    }), [true, true, true]);
    assert.equal(await page.locator('#lsl .lvb-v').textContent(), 'Off');
  },
}, {
  name: 'a drag cannot suppress a smoke alert', scenario: 'home-phone',
  async check(page) {
    const box = (await page.locator('#lsl').boundingBox())!;
    await page.mouse.move(box.x+30,box.y+10);
    await page.mouse.down();
    assert.equal(await page.locator('#lsl.drag').count(), 1);
    await page.evaluate(() => {
      const {card} = window.testCard();
      const bar = card.shadowRoot!.querySelector('#lsl')!;
      card.remove();
      if (bar.classList.contains('drag')) throw new Error('Disconnected panel retained its slider drag');
      document.body.append(card);
      const h = card.hass;
      card.hass = {...h,states:{...h.states,'binary_sensor.demo_smoke_detector_smoke':{state:'on'}}};
    });
    await page.mouse.up();
    assert.equal(await page.locator('.danger').count(),1);
    assert.deepEqual(await page.evaluate(() => window.calls), []);
  },
}, {
  name: 'a mistake in the settings leaves the panel as it is, and the page says so until it is mended', scenario: 'home-now',
  async check(page) {
    const notice = page.locator('.home-cards-notice');
    await page.evaluate(() => window.changeHome({ 'rooms.office.favorite_scenes': [] }));
    assert.match(await notice.locator('span').textContent() ?? '', /rooms\.office\.favorite_scenes/);
    assert.ok(await page.locator('.card.light').isVisible());
    await page.locator('.lvb-i').first().click();
    assert.equal((await page.evaluate(() => window.calls)).length, 1);
    await notice.locator('button').click();
    assert.equal(await notice.count(), 0);
    await page.evaluate(() => window.changeHome({ 'rooms.office.colour': 'blue' })); // another one
    await notice.waitFor({ state: 'visible' });
    await page.evaluate(() => window.changeHome({ 'rooms.office.favorite_scenes': null, 'rooms.office.colour': null }));
    assert.equal(await notice.count(), 0);
  },
}, {
  name: 'the clock stays clear of the chips, however many there are', scenario: 'townhouse-bedroom',
  async check(page) {
    await setState(page, 'sensor.dryer_plug_power', '900');
    await setState(page, 'binary_sensor.bathroom_leak', 'on');
    await fitsPanel('').check(page);
    assert.ok((await page.locator('.chips > *').count()) >= 5);
  },
}, {
  name: 'lights that are in no group are one light, and each has its bar, also without a floor plan', scenario: 'home-now',
  async check(page) {
    await page.evaluate(async () => {
      const { card } = window.testCard();
      const lamp = (state: string, name: string) => ({ state, attributes: { friendly_name: name, supported_color_modes: ['brightness'], brightness: 100 } });
      card.hass = { ...card.hass, states: { ...card.hass.states, 'light.one': lamp('off', 'Living room island'), 'light.two': lamp('on', 'Living room shelf') } };
      const front = (window.settings as { devices: { opening?: string }[] }).devices.findIndex(({ opening }) => opening);
      await window.changeHome({ plan: null, [`devices.${front}.opening`]: null, 'rooms.living.light': 'light.one', 'rooms.living.more_lights': ['light.two'] });
    });
    assert.equal((await page.locator('#lsl .lvb-v').textContent()), '39%');
    await page.locator('#lsl .lvb-i').click();
    await page.locator('[data-path=lights]').click();
    assert.deepEqual(await page.locator('.lgrid .lvb-n').allTextContents(), ['Island', 'Shelf']);
    assert.deepEqual(await page.evaluate(() => window.calls), ['light.turn_off {"entity_id":["light.two"]}']);
  },
}, {
  name: 'a low screen keeps its buttons large enough for a finger, and has the rest on a page of its own', scenario: 'bedroom-busy',
  async check(page) {
    const small = () => page.locator('.root button:not(.lvb-i)').evaluateAll((all) => all.map((el) => {
      const { width, height } = el.getBoundingClientRect();
      return { name: el.getAttribute('aria-label') ?? el.textContent!.trim(), side: Math.round(Math.min(width, height)) };
    }).filter(({ side }) => side < 44));
    const more = page.locator('[data-path=rest]');
    assert.deepEqual([await small(), await more.count()], [[], 0], 'there is room for everything');
    const names = await page.locator('.root .act button').evaluateAll((all) => all.map((el) => el.querySelector('span')!.textContent));
    await page.setViewportSize({ width: 667, height: 319 });
    await more.waitFor();
    assert.deepEqual(await small(), []);
    // The place around a small button that takes a tap too is nothing that somebody sees.
    const cut = () => page.locator('.root button').evaluateAll((all) => {
      const only = document.createElement('style');
      only.textContent = 'button::before{content:none!important}';
      (all[0]!.getRootNode() as ShadowRoot).append(only);
      const found = all.filter((el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent!.trim());
      only.remove();
      return found;
    });
    assert.deepEqual(await cut(), [], 'what is in a button fits in it');
    assert.equal(await page.locator('.root').evaluate((el) => el.scrollHeight > el.clientHeight + 1), false, 'nothing is cut off');
    const kept = await page.locator('.root .act button').evaluateAll((all) => all.map((el) => el.querySelector('span')!.textContent));
    await more.click();
    const rest = await page.locator('.rest .act button').evaluateAll((all) => all.map((el) => el.querySelector('span')!.textContent));
    assert.deepEqual([...kept.slice(0, -1), ...rest], names, 'each button is on one of the two pages');
    assert.ok(await page.locator('.rest .low .pl').isVisible(), 'the player too');
    await page.locator('.back').click();
    assert.ok(await page.locator('.root').isVisible());
    // On a very small one everything gets smaller at last, but nothing much more than the rest.
    for (const [width, height] of [[600, 340], [480, 272]] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(200);
      const over = await page.locator('.ctl').evaluate((row) => {
        const boxes = [...row.querySelectorAll('button')].map((el) => el.getBoundingClientRect());
        const { left, right } = row.getBoundingClientRect();
        return boxes.some((a, i) => a.left < left - 1 || a.right > right + 1
          || boxes.slice(i + 1).some((b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
      });
      assert.equal(over, false, `at ${width} × ${height} the thermostat's buttons are in their row and beside each other`);
    }
    const sides = await page.locator('.root button:not(.lvb-i)').evaluateAll((all) => all.map((el) => Math.min((el as HTMLElement).offsetWidth, (el as HTMLElement).offsetHeight)));
    assert.ok(Math.min(...sides) >= 38, `the smallest button is ${Math.min(...sides)} pixels`);
    assert.deepEqual(await cut(), []);
    await page.setViewportSize({ width: 667, height: 319 });
    // Home Assistant's header went away while the page was open.
    await more.click();
    await page.setViewportSize({ width: 667, height: 375 });
    await page.locator('.root').waitFor();
    assert.equal(await more.count(), 0);
  },
}, {
  name: 'a room that the home doesn’t have is named, and no other room shows in its place', scenario: 'home-now',
  async check(page) {
    const text = await page.evaluate(() => {
      const { card, root } = window.testCard();
      card.setConfig({ page: 'home', room: 'livng' });
      return root.textContent;
    });
    assert.match(text ?? '', /This home has no room “livng”.*The home has: living, /);
    assert.equal(await page.locator('.card').count(), 0);
  },
}, {
  name: 'a page opened while Home Assistant is silent, or its settings have a mistake, has the home from before, private modules too', scenario: 'home-now',
  async check(page) {
    const user = { id: 'resident', is_admin: false };
    const states = await page.evaluate(async (user) => {
      const { card } = window.testCard();
      card.hass = { ...card.hass, user };
      await window.changeHome({ modules: { own: 'export default () => ({});' } });
      return window.testCard().card.hass.states;
    }, user);
    const settings = await page.evaluate(() => window.settings) as Settings;
    const buttons = await page.locator('button').count();
    assert.ok(buttons > 5);
    const slip = structuredClone(settings);
    slip.rooms.living!.light = 'kitchen';
    for (const answer of [null, slip]) {
      await page.goto(page.url());
      await page.evaluate(({ states, answer, user }) => {
        window.settings = answer;
        const hass = window.makeHass(states, { user });
        const card = document.createElement('room-panel-card') as ReturnType<typeof window.testCard>['card'];
        card.hass = answer ? hass : { ...hass, callWS: () => Promise.reject(new Error('timeout')) };
        card.setConfig({ page: 'home' });
        document.body.append(card);
      }, { states, answer, user });
      await page.waitForFunction((count) => document.body.firstElementChild?.shadowRoot?.querySelectorAll('button').length === count, buttons, { timeout: 5000 });
      const notice = page.locator('.home-cards-notice span');
      assert.match(await notice.textContent() ?? '', answer ? /mistake/ : /last working settings/);
    }
  },
}, {
  name: 'a panel has the buttons for its room, and a tap runs the one that is on it', scenario: 'home-now',
  async check(page) {
    await page.evaluate(() => window.changeHome({ actions: [
      { name: 'Goodnight', run: 'script.demo_goodnight', rooms: ['bedroom'], confirm: true },
      { name: 'Good evening', run: 'script.demo_goodnight', rooms: ['living'] },
      { name: 'Out', run: 'script.demo_out' },
    ] }));
    const buttons = page.locator('[data-act=action]');
    assert.deepEqual(await buttons.allInnerTexts(), ['Good evening', 'Out']);
    await buttons.first().click();
    const once = ['script.turn_on {"entity_id":"script.demo_goodnight"}'];
    assert.deepEqual(await page.evaluate(() => window.calls), once, 'only the button in the bedroom needs a second tap');
    await page.evaluate(() => window.testCard().card.setConfig({ room: 'bedroom' }));
    assert.deepEqual(await buttons.allInnerTexts(), ['Goodnight', 'Out']);
    await buttons.first().click();
    assert.deepEqual(await page.evaluate(() => window.calls), once);
    assert.deepEqual(await buttons.allInnerTexts(), ['Tap again', 'Out']);
  },
}, {
  name: 'a dashboard that has the card by its old name shows the same, and nobody is offered that name', scenario: 'home-now',
  async check(page) {
    const offered = await page.evaluate(() => {
      const { card } = window.testCard();
      const before = document.createElement('living-room-panel-card') as typeof card;
      before.setConfig({ page: 'home' });
      before.hass = card.hass;
      document.body.append(before);
      return (window as unknown as { customCards: { type: string }[] }).customCards.map(({ type }) => type);
    });
    // The line of the humidity comes a moment later.
    await page.waitForFunction(() => {
      const [now, old] = Array.from(document.body.children, (el) => el.shadowRoot?.innerHTML);
      return now && now.length > 1000 && now === old;
    });
    assert.ok(offered.includes('room-panel-card') && !offered.includes('living-room-panel-card'), offered.join());
  },
}];
