import assert from 'node:assert/strict';
import test from 'node:test';
import { PlanModel } from '../../src/cards/floorplan-panel/model.ts';
import { roomLabel } from '../../src/cards/floorplan-panel/labels.ts';
import { RobotPart } from '../../src/cards/floorplan-panel/robot-part.ts';
import { route } from '../../src/cards/floorplan-panel/track.ts';
import { rangeOf, scaleOf } from '../../src/features/climate/chart.ts';
import type { Metric } from '../../src/features/climate/chart.ts';
import type { Target } from '../../src/devices/climate/thermostat.ts';
import { asOneLight, lampsIn, namedLamps, together } from '../../src/features/lights/model.ts';
import { roomTile } from '../../src/features/lights/tile.ts';
import { SceneList, roomScenes } from '../../src/devices/light/scenes.ts';
import { unitsOf } from '../../src/core/units.ts';
import { HistoryRequest } from '../../src/core/history.ts';
import { daysOf, ForecastFeed } from '../../src/devices/weather.ts';
import type { ForecastEntry, ForecastHass } from '../../src/devices/weather.ts';
import type { HistoryResult } from '../../src/core/history.ts';
import type { Point } from '../../src/home/plan.ts';
import type { HassState } from '../../src/core/ha.ts';
import { roomLights } from '../../src/devices/light/lamps.ts';
import { brightnessPct, brightnessTargets, switchLights } from '../../src/devices/light/lights.ts';
import { device, exampleHome } from '../example.mts';
import { lampsOf } from '../../src/home/home.ts';
import { textOf } from './text-of.mts';

const home = exampleHome();
const floor = home.floors[0]!;
const robot = device(home, 'vacuum');

const state = (attributes: Record<string, unknown> = {}) => ({ state: 'on', attributes });
const noServices = { callService() {}, callWS: async () => ({}) };

test('shared climate colours follow the source without copying readings', () => {
  const shared = exampleHome((s) => { s.plan!.floors[0]!.rooms.entry!.colours_from = 'living'; });
  const plan = shared.floors[0]!;
  const living = plan.rooms.find((r) => r.id === 'living')!;
  const entry = plan.rooms.find((r) => r.id === 'entry')!;
  const states = {
    [living.temperature!]: { state: '22' }, [living.humidity!]: { state: '40' },
  };
  const model = new PlanModel({ ...noServices, states }, shared, plan, false);
  for (const view of ['temperature', 'humidity'] as const) {
    const { color } = roomLabel(model, living, view);
    assert.ok(color);
    assert.deepEqual(roomLabel(model, entry, view), { text: '', color });
    states[living[view]!]!.state = 'unavailable';
    assert.equal(roomLabel(model, entry, view).color, '');
  }
  assert.equal(roomLabel(model, entry, 'light').color, '');
});

test('a chart has room around its values, and a few round numbers in it', () => {
  const day = (values: (number | null)[], metric: Metric, target: Target | null = null) => ({ values, metric, now: null, spells: [{ from: 0, to: 1, target, doing: null }] });
  const [celsius, fahrenheit] = [unitsOf(), unitsOf({ config: { unit_system: { temperature: '°F' } } })];
  const range = (...of: Parameters<typeof day>) => rangeOf(day(...of), celsius).map((v) => Number(v.toFixed(2)));
  assert.deepEqual(range([20, null, 22], 'temperature'), [19.6, 22.4]);
  assert.deepEqual(range([20, 21], 'temperature', [19, 23]), [18.2, 23.8], 'both ends of a target count');
  assert.deepEqual(range([21, 21], 'temperature'), [19.95, 22.05], 'a day without a change stays a flat line');
  assert.deepEqual(range([20, 21], 'temperature', 35), [18.8, 27.2], 'a target far away doesn’t press the line flat');
  assert.deepEqual(rangeOf(day([70, 71], 'temperature', 62), fahrenheit).map(Math.round), [60, 73], 'eight degrees Fahrenheit are not far');
  assert.deepEqual(range([0, 50], 'valve'), [0, 60]);
  assert.deepEqual(range([0, 0], 'valve'), [0, 12]);
  assert.deepEqual(scaleOf([19.6, 22.4], 'temperature'), [20, 21, 22]);
  assert.deepEqual(scaleOf([19.95, 22.05], 'temperature'), [20, 20.5, 21, 21.5, 22]);
  assert.deepEqual(scaleOf([62, 74], 'temperature'), [65, 70]);
  assert.deepEqual(scaleOf([-1, 6], 'temperature'), [0, 2, 4, 6]);
  assert.deepEqual(scaleOf([33, 47], 'humidity'), [35, 40, 45]);
  assert.deepEqual(scaleOf([68, 112], 'humidity'), [70, 80, 90, 100]);
  assert.deepEqual(scaleOf([0, 120], 'valve'), [0, 25, 50, 75, 100]);
});

test('the map and Lights stop targeting a group when its members change', () => {
  const ids = ['light.a', 'light.b'];
  const hass = { ...noServices, states: {
    'light.room': state({ entity_id: ids }),
    'light.a': state({ friendly_name: 'Lamp 1' }),
    'light.b': state({ friendly_name: 'Lamp 2' }),
    'light.pair': state({ entity_id: [...ids].reverse() }),
  } };
  const target = () => new PlanModel(hass, home, floor, null).lampTarget({ lights: ids });
  // The room itself is also a valid map target only while it matches exactly.
  hass.states['light.room'].attributes.entity_id = [...ids, 'light.other'];
  assert.deepEqual(target(), ['light.pair']);
  hass.states['light.pair'] = state({ entity_id: [...ids, 'light.c'] });
  assert.deepEqual(target(), ids);
});

test('a room is switched as its group while all of it is meant, and lamp by lamp otherwise', () => {
  const lamps = [{ lights: ['light.a'] }, { lights: ['light.b', 'light.c'] }];
  const hass = { states: {
    'light.room': state({ entity_id: ['light.a', 'light.b', 'light.c'] }), 'light.a': state(), 'light.b': state(), 'light.c': { state: 'off' },
  } as Record<string, HassState> };
  assert.deepEqual(roomLights(hass, lamps), { anyOn: true, ids: ['light.room'] });
  hass.states['light.a'] = { state: 'off' };
  assert.deepEqual(roomLights(hass, lamps), { anyOn: true, ids: ['light.b', 'light.c'] });
  hass.states['light.b'] = { state: 'off' };
  assert.deepEqual(roomLights(hass, lamps), { anyOn: false, ids: ['light.room'] });
});

test('a room’s tile counts each of its lights once, also the ones of a group in its group', () => {
  const group = (...ids: string[]) => state({ entity_id: ids });
  const hass = { states: {
    'light.cellar': group('light.pair', 'light.door'), 'light.pair': group('light.left', 'light.right'),
    'light.left': state(), 'light.right': state(), 'light.door': { state: 'off' },
  } };
  const counted = (light: string, ...moreLights: string[]) => /\d+\/\d+ on/.exec(textOf(roomTile(hass, { ...home.lit[0]!, light, moreLights }, {})))?.[0];
  assert.equal(counted('light.cellar', 'light.door'), '2/3 on');
  assert.equal(counted('light.left'), undefined, 'one light needs no count');
});

test('the open room has its lamps on the plan, then what its group has beside them, by name', () => {
  const shared = exampleHome((s) => { s.rooms.living!.light = 'light.group'; });
  const living = shared.floors[0]!.rooms.find(({ id }) => id === 'living')!;
  const elsewhere = shared.floors[0]!.rooms.find(({ id }) => id === 'kitchen')!.lamps[0]!.lights[0]!;
  const names: Record<string, string> = { 'light.spot_1': 'Living room spot 1', 'light.spot_2': 'Living room spot 2', 'light.shelf': 'Shelf', [elsewhere]: 'Kitchen 1' };
  const states: Record<string, HassState> = Object.fromEntries(Object.entries(names).map(([id, name]) => [id, state({ friendly_name: name })]));
  states['light.group'] = state({ entity_id: [...Object.keys(names), ...living.lamps[0]!.lights] });
  const lamps = lampsIn({ states }, living, shared);
  assert.deepEqual(lamps.slice(0, living.lamps.length), living.lamps);
  assert.deepEqual(lamps.slice(living.lamps.length).map(({ name, lights }) => [name, ...lights]), [['Spot', 'light.spot_1', 'light.spot_2'], ['Shelf', 'light.shelf']]);
});

test('lights that are set together show their average, and only the warmth that all of them have', () => {
  const both = asOneLight({ states: {
    'light.a': state({ brightness: 100, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, effect_list: ['off', 'candle'] }),
    'light.b': state({ brightness: 200, min_color_temp_kelvin: 2200, max_color_temp_kelvin: 4000 }),
    'light.c': { state: 'off' },
  } }, ['light.a', 'light.b', 'light.c'])!;
  assert.equal(both.state, 'on');
  assert.deepEqual(['brightness', 'min_color_temp_kelvin', 'max_color_temp_kelvin', 'effect_list'].map((name) => both.attributes?.[name]), [150, 2200, 4000, undefined]);
});

test('a room is as bright on the Home Map as its light group, which its panel shows: by its bulbs, without what can’t be dimmed', () => {
  const shared = exampleHome((s) => { s.rooms.living!.light = 'light.group'; });
  const plan = shared.floors[0]!;
  const living = plan.rooms.find(({ id }) => id === 'living')!;
  living.lamps = [{ ...living.lamps[0]!, lights: ['light.a', 'light.b', 'light.c'] }, { ...living.lamps[0]!, lights: ['light.d'] }, { ...living.lamps[0]!, lights: ['switch.tree'] }];
  const hass = { ...noServices, states: {
    'light.group': state({ brightness: 114, entity_id: ['light.a', 'light.b', 'light.c', 'light.d'], supported_color_modes: ['brightness'] }),
    'light.a': state({ brightness: 51 }), 'light.b': state({ brightness: 51 }), 'light.c': state({ brightness: 102 }), 'light.d': state({ brightness: 255 }),
    'switch.tree': state(),
  } as Record<string, HassState> };
  const map = () => roomLabel(new PlanModel(hass, shared, plan, false), living, 'brightness').text;
  const group = () => `${brightnessPct(hass, [living.light!])}%`;
  assert.deepEqual([map(), group()], ['45%', '45%']);
  assert.equal(together(hass, living.lamps).lit, 3, 'the plug still counts as a lamp that is on');
  hass.states['light.d'] = { state: 'off' };
  assert.deepEqual([map(), group()], ['27%', '27%'], 'a bulb that is off doesn’t make the others darker');
  for (const id of ['light.group', 'light.a', 'light.b', 'light.c']) hass.states[id] = { state: 'off' };
  assert.equal(map(), '100%', 'only the plug is on');
  hass.states['switch.tree'] = { state: 'off' };
  assert.deepEqual([map(), group()], ['Off', '0%']);
});

test('a group speaks for bulbs that don’t say how bright they are', () => {
  const states = {
    'light.group': state({ brightness: 128, entity_id: ['light.gone', 'light.silent'] }), 'light.silent': state(), 'light.dim': state({ brightness: 1 }),
    'light.twice': state({ brightness: 60, entity_id: ['light.dim', 'light.off'] }), 'light.off': { state: 'off' },
  };
  const pct = (...ids: string[]) => brightnessPct({ states }, ids);
  assert.deepEqual([pct('light.group'), pct('light.dim'), pct('light.silent'), pct('light.off'), pct()], [50, 1, 100, 0, 0]);
  assert.equal(pct('light.twice', 'light.dim'), 1, 'each bulb counts once, however often it is named');
});

test('scenes are the favourites, then the ones used last, and stay in place while the room is open', () => {
  const scene = (name: string, used: string) => ({ state: used, attributes: { friendly_name: 'Den ' + name } });
  const states: Record<string, HassState> = {
    'scene.den_read': scene('Read', 'unknown'), 'scene.den_energize': scene('Energize', 'unknown'), 'scene.den_relax': scene('Relax', '2026-12-01T10:00:00+00:00'),
    'scene.den_chill': scene('Chill', '2026-12-20T10:00:00+00:00'), 'scene.den_rest': scene('Rest', 'unavailable'), 'scene.den_off': scene('off', '2026-12-21T10:00:00+00:00'),
  };
  const room = { id: 'den', name: 'Den', scenes: 'den', favourites: [{ entity: 'scene.den_rest', name: 'Sleep' }, { entity: 'scene.den_gone', name: 'Gone' }] };
  const list = new SceneList();
  const names = () => list.of({ states }, room).map(({ name }) => name);
  assert.deepEqual(names(), ['Sleep', 'Chill', 'Relax', 'Energize', 'Read']);
  states['scene.den_read'] = scene('Read', '2026-12-22T10:00:00+00:00');
  assert.deepEqual(names(), ['Sleep', 'Chill', 'Relax', 'Energize', 'Read']);
  list.forget();
  assert.deepEqual(names(), ['Sleep', 'Read', 'Chill', 'Relax', 'Energize']);
});

test('light and scene names treat punctuation in room names literally', () => {
  const room = { name: 'Room (A', scenes: 'demo_room', favourites: [] };
  const hass = { states: {
    'light.demo_room': state({ friendly_name: 'Room (A Lamp' }),
    'scene.demo_room_warm': state({ friendly_name: 'ROOM (A Warm' }),
  } };
  assert.equal(namedLamps(hass, room.name, ['light.demo_room'])[0]?.name, 'Lamp');
  assert.equal(roomScenes(hass, room)[0]?.name, 'Warm');
});

test('a favourite scene shows whatever it is called, and one that is gone does not', () => {
  const favourites = [{ entity: 'scene.movie_time', name: 'Movie' }, { entity: 'scene.gone', name: 'Gone' }];
  const hass = { states: { 'scene.movie_time': state({}), 'scene.living_relax': state({ friendly_name: 'Living Relax' }), 'scene.kitchen_bright': state({}) } };
  assert.deepEqual(roomScenes(hass, { name: 'Living', scenes: 'living', favourites }).map(({ name }) => name), ['Movie', 'Relax']);
  assert.deepEqual(roomScenes(hass, { name: 'Living', favourites }).map(({ id }) => id), ['scene.movie_time']);
});

test('mixed fixtures keep switches for power but only dim capable lights', () => {
  const ids = ['light.bulb', 'light.plug', 'switch.fixture'];
  const hass = { states: {
    'light.bulb': state({ supported_color_modes: ['color_temp'] }),
    'light.plug': state({ supported_color_modes: ['onoff'] }),
    'switch.fixture': state(),
    'light.group': state({ entity_id: ids, supported_color_modes: ['color_temp'] }),
  } };
  assert.deepEqual(switchLights('turn_off', ids), ['homeassistant', 'turn_off', { entity_id: ids }]);
  assert.deepEqual(switchLights('toggle', 'switch.fixture'), ['homeassistant', 'toggle', { entity_id: 'switch.fixture' }]);
  assert.deepEqual(switchLights('toggle', 'light.plug'), ['light', 'toggle', { entity_id: 'light.plug' }]);
  assert.deepEqual(brightnessTargets(hass, ids), ['light.bulb']);
  assert.deepEqual(brightnessTargets(hass, ['light.group']), ['light.bulb']);
  assert.deepEqual(brightnessTargets(hass, ['light.plug', 'switch.fixture']), []);
});

test('map invalidation includes attribute-only changes and ignores unrelated states', () => {
  const hass = { ...noServices, states: {} as Record<string, HassState> };
  const signature = () => new PlanModel(hass, home, floor, null).signature([]);
  const first = signature();
  hass.states['sensor.unrelated'] = state({ x: 1 });
  hass.states['light.unrelated'] = state({ brightness: 3 });
  assert.equal(signature(), first);
  const group = floor.rooms.flatMap(({ lamps }) => lamps)[0]!.lights[0]!;
  hass.states[group] = state({ entity_id: ['light.nested'] });
  hass.states['light.nested'] = state({ entity_id: [group, 'light.leaf'] });
  const nested = signature();
  hass.states['light.leaf'] = state({ brightness: 1 });
  assert.notEqual(signature(), nested);
  const member = signature();
  hass.states['light.nested'] = state({ entity_id: ['light.leaf', group] });
  assert.notEqual(signature(), member, 'nested group attributes matter even with identical leaves');
  hass.states[group] = state({ entity_id: [] });
  const removed = signature();
  hass.states['light.leaf'] = state({ brightness: 2 });
  assert.equal(signature(), removed, 'departed members no longer invalidate the map');
  for (const [id, key] of [[home.sun, 'azimuth'], [robot.entities!.dock_position!, 'x'], [robot.entities!.position!, 'y']] as const) {
    assert.ok(id && key);
    hass.states[id] = state({ [key]: 1 });
    const before = signature();
    hass.states[id] = state({ [key]: 2 });
    assert.notEqual(signature(), before, id);
  }
});

test('only the latest history request can publish, including after disposal', async () => {
  const request = new HistoryRequest();
  const results: HistoryResult['r'][] = [];
  const load = (p: Promise<unknown>) => request.load({ callWS: () => p }, ['sensor.test'], 60000, ({ r }) => results.push(r));
  const old = Promise.withResolvers();
  const pending = load(old.promise);
  await load(Promise.resolve({ 'sensor.test': [{ s: '21', lu: 2 }] }));
  old.resolve({ 'sensor.test': [{ s: '20', lu: 1 }] });
  await pending;
  const late = load(Promise.reject(new Error('offline')));
  request.cancel();
  await late;
  assert.deepEqual(results, [{ 'sensor.test': [{ at: 2000, state: '21' }] }]);
});

test('a reading has one time, however Home Assistant writes it, and what is none is left out', async () => {
  const live = '2026-12-17T04:15:00.123789+00:00';
  const seconds = Date.parse('2026-12-17T04:15:00Z') / 1000;
  let read: HistoryResult['r'] = {};
  const answer = { a: [{ s: '1', lu: seconds + 0.123789 }, { s: '2', lc: seconds + 1.007 }, { state: '3', last_updated: live }, { s: '4' }, { lu: seconds }, null], b: 'nothing' };
  await new HistoryRequest().load({ callWS: async () => answer }, ['a', 'b'], 1000, ({ r }) => { read = r; });
  const at = Date.parse(live);
  assert.deepEqual(read, { a: [{ at, state: '1' }, { at: at - 123 + 1007, state: '2' }, { at, state: '3' }] });
});

test('a replaced forecast subscription ignores late events and releases late handles', async () => {
  const events: (ForecastEntry[] | undefined)[] = [];
  const stopped: string[] = [];
  const feed = new ForecastFeed(['daily'], () => events.push(feed.data.daily));
  const hass: ForecastHass = { states: { a: state(), b: state() }, connection: { subscribeMessage(send, message) {
    const id = String(message.entity_id);
    callbacks[id] = send;
    return Promise.resolve(() => { stopped.push(id); });
  } } };
  const callbacks: Record<string, (msg: unknown) => void> = {};
  feed.connect(hass, 'a');
  feed.connect(hass, 'b');
  feed.connect(hass, 'b');
  const current = [{ datetime: '2026-12-17T12:00:00Z', temperature: 2 }];
  assert.ok(callbacks.a && callbacks.b);
  callbacks.a({ forecast: [{ datetime: '2026-12-17T12:00:00Z', temperature: 1 }] });
  callbacks.b({ forecast: current });
  await Promise.resolve();
  feed.close();
  callbacks.b({ forecast: [{ datetime: '2026-12-17T12:00:00Z', temperature: 3 }] });
  assert.deepEqual(events, [current]);
  assert.deepEqual(stopped, ['a', 'b']);
});

test('vacuum trail breaks at walls, position gaps and dock visits, and resets after a long charge', () => {
  const track: Parameters<typeof route>[0] = [
    [1000, [300, 400]], [3000, [320, 400]], [5000, [350, 400]], // wall at x=330
    [45000, [420, 400]], [47000, [430, 400]], [49000, null], [55000, [460, 400]],
  ];
  assert.deepEqual(route(track, floor), { d: 'M300 400L320 400M350 400M420 400L430 400M460 400', docked: 0, direction: null });
  track.push([57000, null], [980000, [450, 400]], [982000, [440, 400]]);
  assert.deepEqual(route(track, floor), { d: 'M450 400L440 400', docked: 0, direction: [-10, 0] });
});

test('vacuum samples survive a pending track fetch without requesting history per move', async () => {
  let calls = 0;
  const deferred = Promise.withResolvers();
  const part = new RobotPart({
    floor,
    hass: { callWS() { calls++; return deferred.promise; } },
    model: { planPercent: () => [0, 0] },
    shadowRoot: { getElementById: () => null, querySelector: () => null },
    portrait: false,
  }, robot);
  let drawn: Point | null | undefined;
  part.drawTrack = (pt) => { drawn = pt; };
  for (const x of [1, 2]) {
    part.loadTrack({ state: 'position', last_updated: new Date(Date.now() - 10000 + x).toISOString(), attributes: { x, y: 10 } }, [x, 10]);
  }
  deferred.resolve({ [robot.entities!.position!]: [
    { s: '{"position":{"x":-2000,"y":-1000}}', lu: (Date.now() - 20_000) / 1000 },
  ] });
  await deferred.promise;
  assert.equal(calls, 1);
  assert.deepEqual(part.track.map(([, pt]) => pt), [[450, 500], [1, 10], [2, 10]]);
  assert.deepEqual(drawn, [2, 10]);
});

/** A forecast from `start`: an entry for each [hours until the next one, condition, temperature, wind]. */
function entriesFrom(start: string, list: [number, string | null, number | null, number?][]): ForecastEntry[] {
  let at = Date.parse(start);
  return list.map(([hours, condition, temperature, wind_speed = 0]) => {
    const entry = { datetime: new Date(at).toISOString(), condition, temperature, wind_speed, wind_bearing: wind_speed * 10 };
    at += hours * 3600e3;
    return entry;
  });
}
const iceland = { timeZone: 'Atlantic/Reykjavik' };
const all = <T,>(count: number, one: T) => Array.from({ length: count }, () => one);

test('a forecast by the hour has days, each with its lowest and highest temperature and its strongest wind', () => {
  const days = daysOf(entriesFrom('2026-12-26T22:00:00Z', [
    [1, 'cloudy', -2, 4], [1, 'cloudy', -3, 5],
    ...all<[number, string, number, number]>(23, [1, 'cloudy', 1, 3]), [1, 'cloudy', 4, 17],
    // Further ahead there is an entry for three hours, and then for six.
    ...all<[number, string, number, number]>(7, [3, 'sunny', -1, 2]), [3, 'sunny', -6, 6],
    [6, 'fog', -8, 1], [6, 'fog', -9, 1], [6, 'fog', -7, 1], [6, 'fog', -10, 1],
  ]), iceland);
  assert.deepEqual(days.map(({ datetime, condition, templow, temperature, wind_speed, wind_bearing }) =>
    [datetime.slice(8, 13), condition, templow, temperature, wind_speed, wind_bearing]), [
    ['26T22', 'cloudy', -3, -2, 5, 50], ['27T00', 'cloudy', 1, 4, 17, 170], ['28T00', 'sunny', -6, -1, 6, 60], ['29T00', 'fog', -10, -7, 1, 10],
  ]);
});

test('a day of the forecast is what lasts longest, or what falls for a quarter of it, and a clear night is a clear day', () => {
  const day = (...list: [number, string | null, number | null][]) => daysOf(entriesFrom('2026-12-27T00:00:00Z', list), iceland)[0]?.condition;
  assert.equal(day(...all<[number, string, number]>(3, [1, 'fog', 0]), [6, 'cloudy', 0], [6, 'cloudy', 0]), 'cloudy', 'hours count, not entries');
  assert.equal(day([6, 'cloudy', 0], [6, 'cloudy', 0], [6, 'snowy', 0], [6, 'cloudy', 0]), 'snowy');
  assert.equal(day([6, 'cloudy', 0], [6, 'cloudy', 0], [3, 'rainy', 0], [3, 'cloudy', 0], [6, 'cloudy', 0]), 'cloudy');
  assert.equal(day([6, 'clear-night', 0], [6, 'cloudy', 0], [6, 'sunny', 0], [6, 'cloudy', 0], [1, 'clear-night', 0]), 'sunny');
  assert.equal(day([6, null, null]), null);
});

test('days begin at midnight in the home, and one that is hardly known is left out', () => {
  const hours = entriesFrom('2026-12-26T12:00:00Z', all<[number, string, number]>(40, [1, 'cloudy', 0]));
  const starts = (timeZone: string) => daysOf(hours, { timeZone }).map(({ datetime }) => datetime.slice(8, 13));
  assert.deepEqual(starts('Atlantic/Reykjavik'), ['26T12', '27T00']);
  assert.deepEqual(starts('America/New_York'), ['26T12', '27T05']);
  assert.deepEqual(starts('Asia/Tokyo'), ['26T12', '26T15']);
  assert.deepEqual(daysOf([], iceland), []);
  assert.deepEqual(daysOf([{ datetime: 'soon', temperature: 1 }], iceland), []);
  assert.deepEqual(daysOf(entriesFrom('2026-12-26T12:00:00Z', [[1, 'cloudy', null]]), iceland)[0]?.temperature, null);
});

test('a room without a lamp on the plan counts as one lamp, unless its lights are drawn in another room', () => {
  const home = exampleHome();
  const drawn = lampsOf(home).length;
  const [first] = home.floors[0]!.rooms.filter(({ id, lamps }) => lamps.length && home.lit.some((room) => room.id === id));
  const { lamps } = first!;
  first!.lamps = [];
  const room = home.lit.find(({ id }) => id === first!.id)!;
  assert.deepEqual(lampsOf(home).slice(drawn - lamps.length).map(({ name, lights }) => [name, lights]), [[room.name, [room.light, ...room.moreLights]]]);
  home.floors[0]!.rooms.find(({ id }) => id !== first!.id)!.lamps.push({ ...lamps[0]!, lights: [room.light, ...room.moreLights] });
  assert.ok(!lampsOf(home).some(({ name }) => name === room.name));
});
