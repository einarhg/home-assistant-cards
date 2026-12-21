// Exercise the actual selected bundle, with no network access or household state.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selected, loadHome } from '../config/load.mts';
import { buildHarness } from './harness-bundle.mts';
import type { HassState } from '../src/shared/ha.ts';
import type {} from './harness.ts';

const { plan, home, rooms, devices } = loadHome(selected);
const out = process.argv.includes('--fixture') ? 'test/out/' + selected : 'dist';
const harness = await buildHarness();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/card.js') return route.fulfill({ body: '', contentType: 'text/javascript' });
    if (path === '/harness.html') return route.fulfill({ path: 'test/harness.html' });
    if (path === '/harness.js') return route.fulfill({ contentType: 'text/javascript', body: harness });
    if (/^\/(?:chunks\/)?[\w-]+\.js$/.test(path)) return route.fulfill({ path: out + path, contentType: 'text/javascript' });
    return route.abort();
  });
  await page.goto('http://cards.test/harness.html');
  const scripts = Object.keys(JSON.parse(readFileSync(out + '/versions.json', 'utf8')));
  await page.evaluate((scripts) => Promise.all(scripts.map((file) => import('/' + file))), scripts);
  const states: Record<string, HassState> = {};
  for (const room of Object.values(rooms)) {
    if (room.light) states[room.light] = { state: 'on', attributes: { friendly_name: room.name, brightness: 128 } };
    if (room.temp) states[room.temp] = { state: '20', attributes: {} };
    if (room.climate) states[room.climate] = { state: 'heat', attributes: { current_temperature: 20, temperature: 21 } };
  }
  const tags = ['floorplan-panel', 'overview-panel', 'living-room-panel', 'lights-panel', 'fancy-rooms', 'fancy-hero'];
  if (devices.vacuum) tags.push('vacuum-panel', 'fancy-vacuum');
  if (devices.washer) tags.push('fancy-washer');
  if (devices.player) tags.push('fancy-music');
  if (home.features.climate) tags.push('fancy-climate');
  for (const tag of tags) {
    const result = await page.evaluate(async ({ tag, states }) => {
      if (!customElements.get(tag)) throw new Error('Missing ' + tag);
      await window.mount(tag, {}, states);
      const root = document.body.firstElementChild?.shadowRoot;
      if (!root) throw new Error('Missing shadow root on ' + tag);
      const names = ['laundry', 'vacuum', 'security', 'weather', 'music', 'history', 'climate'];
      return {
        text: root.innerHTML.replace(/<style>[\s\S]*?<\/style>/g, '').trim().length,
        rooms: root.querySelectorAll('polygon.floor').length,
        labels: Array.from(root.querySelectorAll('.rchip .n'), (el) => el.textContent?.trim() ?? ''),
        sections: Object.fromEntries(names.map((k) => [k, !!root.querySelector('#s-' + k + ':not([hidden])')])),
        lights: root.querySelector('.h2')?.textContent,
        calls: window.calls,
      };
    }, { tag: tag + '-card', states });
    if (selected === 'studio' && tag === 'lights-panel') assert.match(result.lights ?? '', /1 of 1 lights on/);
    assert.ok(result.text, tag + ' did not render');
    assert.deepEqual(result.calls, []);
    if (tag === 'floorplan-panel') {
      assert.equal(result.rooms, Object.keys(plan.rooms).length);
      for (const key of Object.keys(plan.rooms)) assert.ok(result.labels.some((name) => name.includes(rooms[key]!.name)), key);
    }
    if (tag === 'overview-panel') {
      for (const [key, visible] of Object.entries(result.sections)) assert.equal(visible, home.features[key], key);
    }
    assert.deepEqual(errors, [], tag + ' ' + errors.join(', '));
  }
  const healthPath = '/test/health';
  await page.evaluate(async ({states,healthPath}) => {
    await window.mount('floorplan-panel-card', {health_path:healthPath}, {...states,
      'sensor.test_battery': {state:'12',attributes:{device_class:'battery',friendly_name:'Study battery'}}});
  }, {states,healthPath});
  await page.locator('#alc').click({timeout:3000});
  const report = page.locator('dialog[open] home-health-card');
  await report.locator('.row').filter({hasText:'Study battery'}).click({timeout:3000});
  assert.ok(await report.locator('.detail').isVisible());
  await report.locator('.link').click({timeout:3000});
  assert.deepEqual(await page.evaluate(() => [window.events,window.calls]), [['navigate /test/health'],[]]);
  await page.evaluate(async () => {
    await window.mount('home-health-card', {}, {
      'automation.test':{state:'off'}, 'sensor.test':{state:'10',attributes:{device_class:'battery'}},
    });
  });
  await page.locator('[data-filter=review]').click({timeout:3000});
  assert.equal(await page.locator('.row').count(),1);
  await page.locator('.row').click();
  await page.locator('[data-entity="automation.test"]').click();
  assert.deepEqual(await page.evaluate(() => [window.events,window.calls]), [['more-info automation.test'],[]]);
  const tv = Object.values(plan.rooms).flatMap(r => r.fixtures ?? []).find(f => f.icon === 'mdi:television-ambient-light');
  const movie_room = Object.keys(plan.rooms).find(id => rooms[id]?.climate);
  const movie = { script: 'script.test_movie', snapshot: 'scene.test_saved',
    lights: { tv: ['light.tv'], globe: ['light.one','light.two'], lava: ['light.lava'], floor: ['light.floor'],
      hallway: ['light.hall'], kitchen: ['light.table', 'light.counter'] } };
  await page.evaluate(async ({states, movie, movie_pos, movie_room}) => {
    const bulbs = Object.fromEntries(Object.values(movie.lights).flat().map(id => [id, { state: 'off' }]));
    const heating = { rooms: [{ name: 'Study', climate: 'climate.study', temp: 'sensor.temp', valve: 'sensor.valve' }] };
    await window.mount('floorplan-panel-card', { heating, player:'media_player.map_music', movie: {...movie, plex:'media_player.map_plex', tv:'media_player.map_tv'}, movie_pos, movie_room },
      { ...states, ...bulbs, [movie.script]: {state:'off'} });
  }, {states, movie, movie_room, movie_pos: tv ? [tv.x, tv.y] : [plan.view.x + 60, plan.view.y + 60]});
  const media = page.locator('#rc-mu');
  const musicSize = await media.evaluate(el => [el.clientWidth, el.clientHeight]);
  for (const [tvState, source, state, active] of [
    ['playing','Plex','playing',true], ['paused','Plex','paused',true],
    ['playing','Plex','idle',false], ['off','Plex','playing',false], ['playing','HDMI','playing',false],
  ] as const) {
    await page.evaluate(({tvState, source, state}) => {
      const {card} = window.testCard();
      card.hass = window.makeHass({...card.hass!.states,
        'media_player.map_tv': {state:tvState, attributes:{source}},
        'media_player.map_plex': {state, attributes:{media_title:'Example', media_duration:120, media_position:45, supported_features:16386}},
      });
    }, {tvState,source,state});
    await media.locator(active ? '.transport' : '[data-pl=pp]').waitFor({state:'attached',timeout:3000});
    assert.equal(await media.locator('.transport').count(), active ? 1 : 0);
    assert.equal(await media.locator('.pl-top [data-pl=lib]').count(), active ? 0 : 1);
    if (active) {
      assert.deepEqual(await media.evaluate(el => [el.clientWidth, el.clientHeight]), musicSize);
      await media.locator('[data-plex=stop]').click({timeout:3000});
      assert.equal(await page.evaluate(() => window.calls.pop()), 'media_player.media_stop {"entity_id":"media_player.map_plex"}');
      await media.locator('[data-plex=playback]').click({timeout:3000});
      const service = state === 'playing' ? 'media_pause' : 'media_play';
      assert.equal(await page.evaluate(() => window.calls.pop()), 'media_player.' + service + ' {"entity_id":"media_player.map_plex"}');
    }
  }
  await page.evaluate(() => {
    const {card} = window.testCard();
    card.hass = window.makeHass({...card.hass!.states,
      'media_player.map_music': {state:'playing', attributes:{supported_features:16384}},
    });
  });
  await media.locator('[data-pl=stop]').click({timeout:3000});
  assert.equal(await page.evaluate(() => window.calls.pop()), 'media_player.media_stop {"entity_id":"media_player.map_music"}');
  assert.ok(await media.evaluate(el => el.scrollWidth <= el.clientWidth));
  const popup = page.locator('#wpop.open movie-night-card');
  const heating = page.locator('#wpop.open heating-history-card');
  for (const [width, height] of [[1200, 800], [320, 740]] as const) {
    await page.setViewportSize({width, height});
    await page.locator(width === 320 ? '.quick-temp' : 'button.sum').click({timeout:3000});
    await heating.locator('[data-metric=valve]').click({timeout:3000});
    assert.ok(await heating.locator('[data-metric=valve][aria-pressed=true]').isVisible());
    await page.locator('#wpop .x').click({timeout:3000});
    await page.locator('.cinema').click({timeout:3000});
    assert.equal(await popup.locator('.levels span').count(), 6);
    assert.ok(await popup.locator('[data-a=film]').isEnabled());
    assert.ok(await popup.evaluate(el => el.clientHeight < innerHeight && el.clientWidth <= 480));
    await page.keyboard.press('Escape');
    assert.equal(await popup.count(), 0);
    if (width === 1200 && tv) assert.ok(await page.locator('[data-backlight]').isVisible());
  }
  assert.deepEqual(await page.evaluate(() => window.events), []);
  if (movie_room) {
    await page.locator('button.rchip .n').click({timeout:3000});
    assert.ok(await popup.isVisible());
    await page.locator('#wpop .x').click({timeout:3000});
    const index = Object.keys(plan.rooms).indexOf(movie_room);
    await page.locator('#fl-' + index).dispatchEvent('click', {bubbles:true});
    await page.locator('.movie-link').click({timeout:3000});
    assert.ok(await popup.isVisible());
    await page.locator('#wpop').click({position:{x:3,y:3},timeout:3000});
    await page.locator('.clim .big').click({timeout:3000});
    assert.ok(await heating.isVisible());
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('.clim .big').isVisible());
    assert.deepEqual(await page.evaluate(() => window.events), []);
  }
  assert.deepEqual(await page.evaluate(() => window.calls), []);
  await page.evaluate(async () => {
    const room = { name: 'Study', climate: 'climate.study', temp: 'sensor.temp', humidity: 'sensor.hum', valve: 'sensor.valve' };
    const history = Object.fromEntries(['sensor.temp', 'sensor.hum', 'sensor.valve'].map(id =>
      [id, [{ s: '20', lu: Date.now() / 1000 - 90000 }]]));
    await window.mount('heating-history-card', { rooms: [room] }, {
      'climate.study': { state: 'heat', attributes: { temperature: 21 } },
      'sensor.temp': { state: '20.4' }, 'sensor.hum': { state: '44' }, 'sensor.valve': { state: '0' },
    }, { ws: { 'history/history_during_period': history } });
  });
  assert.equal(await page.locator('.plot circle').count(), 24);
  await page.locator('.chart input').fill('10');
  assert.equal(await page.locator('.reading strong').textContent(), '20.0°');
  assert.match(await page.locator('.reading span').innerText(), /Hourly average/);
  for (const [metric, label] of [['valve','0%'], ['humidity','44%'], ['temp','20.4°']] as const) {
    await page.locator('[data-metric=' + metric + ']').click();
    assert.equal(await page.locator('.room b').textContent(), label);
    if (metric === 'valve') assert.equal(await page.locator('.plot rect').count(), 24);
  }
  await page.locator('.room').click();
  assert.deepEqual(await page.evaluate(() => [window.events, window.calls]), [['more-info climate.study'], []]);
  await page.evaluate(async config => {
    const bulbs = Object.fromEntries(Object.values(config.lights).flat().map(id => [id, { state: 'off' }]));
    await window.mount('movie-night-card', config, { ...bulbs, [config.script]: { state: 'off' } });
  }, movie);
  assert.ok(await page.locator('[data-a=restore]').isDisabled());
  assert.equal(await page.locator('.levels span').count(), 6);
  await page.locator('[data-a=film]').click();
  await page.evaluate(config => {
    const { card } = window.testCard();
    card.hass = window.makeHass({ ...card.hass!.states, [config.snapshot]: { state: 'unknown' } });
  }, movie);
  await page.locator('[data-a=intermission]').click();
  await page.locator('[data-a=restore]').click();
  assert.deepEqual(await page.evaluate(() => window.calls),
    ['film','intermission','restore'].map(preset => 'script.test_movie ' + JSON.stringify({ preset })));
  await page.evaluate(async config => {
    const plex = 'media_player.test_plex', mode = 'input_select.test_mode';
    const bulbs = Object.fromEntries(Object.values(config.lights).flat().map(id => [id, {state:'off'}]));
    await window.mount('movie-night-card', {...config, plex, mode, tv:'media_player.test_tv'}, {
      'media_player.test_tv': {state:'paused', attributes:{source:'Plex'}},
      ...bulbs, [config.script]: {state:'off'}, [mode]: {state:'Intermission · Plex'},
      [config.snapshot]: {state:'unknown'}, [plex]: {state:'paused', attributes:{
        media_title:'Example episode', media_series_title:'Test show', media_duration:120,
        media_position:5, supported_features:152127,
      }},
    });
  }, movie);
  assert.equal(await page.locator('.follow').getAttribute('aria-checked'), 'true');
  assert.equal(await page.locator('.times').textContent(), '0:05  /  −1:55');
  for (const action of ['playback','back','ahead','toggle']) await page.locator('[data-a='+action+']').click({timeout:3000});
  assert.deepEqual(await page.evaluate(() => window.calls), [
    'media_player.media_play {"entity_id":"media_player.test_plex"}',
    'media_player.media_seek {"entity_id":"media_player.test_plex","seek_position":0}',
    'media_player.media_seek {"entity_id":"media_player.test_plex","seek_position":30}',
    'script.test_movie {"preset":"manual"}',
  ]);
  // The LG turns off and switches inputs while the Plex entity stays playing.
  for (const [state, source, visible] of [['playing','Plex',true], ['off','Plex',false],
    ['on','HDMI 4',false], ['playing','HDMI 4',false], ['playing','Plex',true]] as const) {
    await page.evaluate(({state, source}) => {
      const {card} = window.testCard();
      const states = card.hass!.states;
      card.hass = window.makeHass({...states,
        'media_player.test_plex': {...states['media_player.test_plex'], state:'playing'},
        'media_player.test_tv': {state, attributes:{source}},
      });
    }, {state,source});
    assert.equal(await page.locator('progress').isVisible(), visible);
    assert.equal(await page.locator('.transport').isVisible(), visible);
  }
  const settings = 'input_text.test_levels';
  const levels = Object.fromEntries(Object.keys(movie.lights).map(key => [key, 40]));
  await page.evaluate(async ({movie, settings, levels}) => {
    await window.mount('movie-night-card', {...movie, settings}, {
      [settings]: {state: JSON.stringify({film: levels, intermission: levels})},
    });
  }, {movie, settings, levels});
  const tap = (action: string) => page.locator('[data-a=' + action + ']').click({timeout:3000});
  await tap('edit');
  const slider = page.getByRole('slider', {name:'Kitchen'});
  const bounds = (await slider.boundingBox())!;
  await page.mouse.move(bounds.x + 10, bounds.y + 20);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * .75, bounds.y + 20, {steps:5});
  await page.mouse.up();
  assert.equal(await slider.locator('.lvb-v').textContent(), '75%');
  assert.deepEqual(await page.evaluate(() => window.calls), []);
  await tap('cancel');
  await tap('edit');
  assert.equal(await slider.getAttribute('aria-valuenow'), '40');
  await slider.press('Home');
  await tap('intermission');
  await slider.press('End');
  await tap('film');
  assert.equal(await slider.locator('.lvb-v').textContent(), 'Off');
  assert.deepEqual(await page.evaluate(() => window.calls), []);
  await tap('save');
  const value = JSON.stringify({film: {...levels,kitchen:0}, intermission: {...levels,kitchen:100}});
  assert.deepEqual(await page.evaluate(() => window.calls),
    ['input_text.set_value ' + JSON.stringify({entity_id:settings,value})]);
  assert.deepEqual(errors, []);
  console.log('Profile', selected, 'passed', tags.length + 3, 'mounted cards');
} finally {
  await browser.close();
}
