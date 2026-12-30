// What belongs to the cards beside their settings: on which dashboards they are, a ready-made one, and what automations do for them.

import assert from 'node:assert/strict';
import test from 'node:test';
import { cardPlaces, isUntouched, makeDashboard, planDashboard, removeDashboard } from '../../src/features/setup/dashboards.ts';
import { checkExtras, notSetUp } from '../../src/features/setup/extras.ts';
import { exampleHome } from '../example.mts';

type Message = { type: string } & Record<string, unknown>;
/** A home without a floor plan. */
const flat = () => exampleHome((s) => { delete s.plan; for (const device of s.devices!) if (device.kind === 'door') delete device.opening; });

test('a ready-made dashboard has the map alone, or without a plan what this home has', () => {
  const map = planDashboard(exampleHome());
  assert.deepEqual(map.views.map(({ type, cards }) => [type, cards]), [['panel', [{ type: 'custom:floorplan-panel-card' }]]]);
  const small = planDashboard(flat());
  const [first] = small.views as unknown as { sections: { cards: { type: string }[] }[] }[];
  const types = first!.sections[0]!.cards.map(({ type }) => type);
  for (const tag of ['fancy-hero-card', 'fancy-rooms-card', 'fancy-climate-card', 'fancy-vacuum-card']) assert.ok(types.includes(`custom:${tag}`), tag);
  assert.equal(small.views.length, 3, 'Lights and Heating by room have views of their own');
  const bare = planDashboard({ ...flat(), devices: [], lit: [], rooms: [] });
  assert.deepEqual([bare.views.length, bare.cards], [1, ['Fancy hero banner']]);
});

test('it is made at an address of its own, and nothing is left of one that could not be filled', async () => {
  const sent: Message[] = [];
  let refuse = false;
  const ask = async (message: Message) => {
    sent.push(message);
    if (message.type === 'lovelace/dashboards/list') return [{ url_path: 'home-map' }, { url_path: 'home-map-2' }];
    if (refuse && message.type === 'lovelace/config/save') throw new Error('no');
    return message.type === 'lovelace/dashboards/create' ? { id: 'made' } : null;
  };
  const made = await makeDashboard(ask, planDashboard(exampleHome()));
  assert.deepEqual([made.id, made.path], ['made', '/home-map-3/home']);
  assert.deepEqual(sent.map(({ type, url_path: path }) => [type, path]), [['lovelace/dashboards/list', undefined], ['lovelace/dashboards/create', 'home-map-3'], ['lovelace/config/save', 'home-map-3']]);
  refuse = true;
  await assert.rejects(makeDashboard(ask, planDashboard(exampleHome())));
  assert.equal(sent.pop()!.type, 'lovelace/dashboards/delete');
});

test('only a dashboard that is still as it was made can be taken away again', async () => {
  const plan = planDashboard(exampleHome());
  /** Home Assistant after `change`, and what it is asked to delete. */
  const after = async (change: (page: Record<string, unknown>, config: { views: unknown[] }) => unknown) => {
    const pages: Record<string, unknown>[] = [], deleted: unknown[] = [];
    let config: { views: unknown[] } = { views: [] }, silent = false;
    const ask = async (message: Message) => {
      if (message.type === 'lovelace/dashboards/create') pages.push({ ...message, id: 'made' });
      if (message.type === 'lovelace/config/save') config = structuredClone(message.config as typeof config);
      if (message.type === 'lovelace/dashboards/delete') deleted.push(message.dashboard_id);
      if (message.type === 'lovelace/config' && silent) throw new Error('no');
      return message.type === 'lovelace/dashboards/list' ? pages : message.type === 'lovelace/config' ? config : { id: 'made' };
    };
    const made = await makeDashboard(ask, plan, true);
    assert.equal(pages[0]!.require_admin, true, 'only for administrators, as asked');
    silent = change(pages[0]!, config) === 'silent';
    assert.equal(await isUntouched(ask, made), await removeDashboard(ask, made));
    return deleted;
  };
  assert.deepEqual(await after(() => {}), ['made']);
  assert.deepEqual(await after((_, config) => { config.views.push({ title: 'Mine' }); }), [], 'somebody added a view');
  assert.deepEqual(await after((page) => { page.title = 'Ours'; }), [], 'renamed');
  assert.deepEqual(await after((page) => { page.id = 'another'; }), [], 'another one at its address');
  assert.deepEqual(await after(() => 'silent'), [], 'it can’t be read');
});

test('a dashboard of small cards says which rooms none of them shows', () => {
  const home = flat(), [room] = home.rooms;
  const { missing } = planDashboard({ ...home, rooms: [{ ...room!, name: 'Cellar', light: undefined, climate: undefined }, room!] });
  assert.deepEqual(missing, ['Cellar']);
  assert.equal(planDashboard(exampleHome()).missing, undefined, 'the map shows them all');
});

test('it finds the cards inside others, in sections and on the first dashboard, and no dashboard that can’t be read stops it', async () => {
  const configs: Record<string, unknown> = {
    null: { views: [{ title: 'Start', cards: [{ type: 'vertical-stack', cards: [{ type: 'custom:fancy-rooms-card' }] }] }] },
    'my-house': { views: [{ title: 'Down', path: 'down', sections: [{ cards: [{ type: 'conditional', card: { type: 'custom:fancy-rooms-card' } }] }] }, { title: 'Up', cards: [{ type: 'custom:other-card' }] }] },
    'home-cards': { views: [{ cards: [{ type: 'custom:fancy-rooms-card' }] }] },
  };
  const ask = async ({ type, url_path: path }: Message) => {
    if (type === 'lovelace/dashboards/list') return ['my-house', 'home-cards', 'in-yaml'].map((url_path) => ({ url_path, title: url_path }));
    if (!(String(path) in configs)) throw new Error('config_not_found');
    return configs[String(path)];
  };
  assert.deepEqual((await cardPlaces(ask, ['fancy-rooms-card'])).map(({ title, path }) => [title, path]), [['Lovelace', '/lovelace/0'], ['my-house · Down', '/my-house/down']]);
});

test('a helper that is gone, or whose automation is off, can’t work, and the page says which. It claims nothing that Home Assistant can’t tell', async () => {
  const home = exampleHome((s) => {
    delete s.films;
    for (const room of Object.values(s.rooms)) delete room.alarm;
    s.devices = [{ kind: 'appliance', type: 'washer', id: 'washer', name: 'Washer', entity: 'sensor.washer', waiting: 'input_boolean.load' }];
  });
  const now = Date.parse('2026-12-20T12:00:00Z');
  const automation = (state: string, last?: string) => ({ state, attributes: { friendly_name: 'Laundry', last_triggered: last } });
  const helper = { state: 'off', attributes: {} };
  const check = async (states: object, related: unknown) => {
    const [extra] = await checkExtras(async () => (related instanceof Error ? Promise.reject(related) : related), { states } as never, home, now);
    return [extra!.state, extra!.about] as const;
  };
  const uses = { automation: ['automation.laundry'] };
  assert.match((await check({}, uses)).join(), /^broken,.*input_boolean\.load/);
  assert.match((await check({ 'input_boolean.load': helper }, { config_entry: ['x'] })).join(), /^unknown,.*template/, 'it may be read in a template');
  assert.match((await check({ 'input_boolean.load': helper, 'automation.laundry': automation('off') }, uses)).join(), /^broken,.*Laundry/);
  assert.match((await check({ 'input_boolean.load': helper, 'automation.laundry': automation('on', '2026-12-20T09:00:00Z') }, uses)).join(), /^works,.*3 h ago/);
  assert.match((await check({ 'input_boolean.load': helper, 'automation.laundry': automation('on') }, uses)).join(), /^works,.*not run yet/);
  for (const silent of [new Error('no'), {}, undefined]) assert.equal((await check({ 'input_boolean.load': helper }, silent))[0], 'unknown');
  assert.deepEqual(notSetUp(home), ['a wake-up alarm']);
});

test('lights that follow the film are the work of the automation that uses the player and the menu, and not of another one with the TV', async () => {
  const home = exampleHome((s) => {
    s.films = { lamps: [{ id: 'all', name: 'All', lights: ['light.all'], film: 5, intermission: 30 }], script: 'script.film', saved: 'scene.saved', mode: 'input_select.film', player: 'media_player.film' };
    s.devices = [];
    delete s.plan;
    delete s.actions;
    for (const room of Object.values(s.rooms)) delete room.alarm;
  });
  const states = Object.fromEntries(['script.film', 'input_select.film', 'automation.follow', 'automation.wake_tv'].map((id) => [id, { state: 'on', attributes: {} }]));
  const said = async (related: Record<string, string[]>) => {
    const ask = async ({ item_id: id }: Message) => ({ area: ['living'], automation: related[String(id)] ?? [] });
    const [menu, follow] = await checkExtras(ask, { states } as never, home, 0);
    assert.deepEqual([menu!.state, follow!.name], ['unknown', `${menu!.name}: lights that follow the film`]);
    return [follow!.state, /not run yet/.test(follow!.about)];
  };
  assert.deepEqual(await said({ 'media_player.film': ['automation.follow', 'automation.wake_tv'], 'script.film': ['automation.follow'] }), ['unknown', true], 'it runs the script, and can’t be compared');
  assert.deepEqual(await said({ 'media_player.film': ['automation.follow'], 'input_select.film': ['automation.follow'] }), ['unknown', true], 'one of the home’s own reads the helper');
  assert.deepEqual(await said({ 'media_player.film': ['automation.wake_tv'] }), ['unknown', false]);
});

test('the alarm’s automation is found by its times, because the blueprint reads its switches only in templates', async () => {
  const home = exampleHome((s) => {
    delete s.films;
    s.devices = [];
    s.rooms = { bedroom: { name: 'Bedroom', alarm: { time: 'input_datetime.up', active: 'input_boolean.up', weekend: { time: 'input_datetime.late', active: 'input_boolean.late' } } } };
    delete s.plan;
    delete s.home;
    delete s.actions;
  });
  const states = {
    ...Object.fromEntries(['input_datetime.up', 'input_boolean.up', 'input_datetime.late', 'input_boolean.late'].map((id) => [id, { state: 'on', attributes: {} }])),
    'automation.wake_up': { state: 'on', attributes: { last_triggered: '2026-12-20T09:00:00Z' } },
  };
  // As Home Assistant answered in a real home: the switches have their area, and no automation.
  const variables = { helper: 'input_boolean.up', weekend_time: 'input_datetime.late', weekend_helper: 'input_boolean.late', covers_helper: [], lights_helper: [], brightness_helper: [], minutes_helper: [] };
  const ask = async ({ type, item_id: id }: Message) => (type === 'automation/config' ? { config: { variables } } : String(id).startsWith('input_datetime.') ? { area: ['bedroom'], automation: ['automation.wake_up'] } : { area: ['bedroom'] });
  const [alarm] = await checkExtras(ask, { states } as never, home, Date.parse('2026-12-20T12:00:00Z'));
  assert.deepEqual([alarm!.state, alarm!.about], ['works', 'Its automation last ran 3 h ago.']);
});
