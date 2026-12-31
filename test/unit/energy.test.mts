// How power flows in a home: only from readings that somebody has said what they are, in one direction for every home, and no sum with a hole in it.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import type { HassStates } from '../../src/core/ha.ts';
import { energyNow } from '../../src/features/energy/now.ts';
import { flowsOf } from '../../src/devices/other/index.ts';
import { devicesOf, readHome } from '../../src/home/home.ts';
import { loadModules, useModules } from '../../src/home/modules.ts';

type State = [state: string, unit?: string, reported?: string];
const states = (all: Record<string, State>): HassStates => ({ states: Object.fromEntries(Object.entries(all).map(([id, [state, unit = 'W', at = new Date().toISOString()]]) =>
  [id, { state, attributes: { unit_of_measurement: unit }, last_updated: at }])) });
interface Set { is: string; entity: string; [key: string]: unknown }
const home = (flows: Set[] | Record<string, Set[]>, more: object = { flows_complete: true }, other: object = {}) => {
  const all = Array.isArray(flows) ? { house: flows } : flows;
  const { home, problems } = readHome({ version: 2, home: more, rooms: {}, devices: Object.entries(all).map(([id, flows]) =>
    ({ id, kind: 'other', name: id[0]!.toUpperCase() + id.slice(1), tab: 'energy', entity: flows[0]?.entity ?? 'sensor.x', ...(flows.length && { flows }), ...other })) });
  assert.deepEqual(problems, []);
  return home!;
};
const GRID = { is: 'grid', entity: 'sensor.grid' }, SOLAR = { is: 'solar', entity: 'sensor.solar' }, BATTERY = { is: 'battery', entity: 'sensor.battery' };
const CAR = { is: 'load', entity: 'sensor.car' };
const example = { 'sensor.grid': ['1.1', 'kW'], 'sensor.solar': ['4200'], 'sensor.battery': ['0.8', 'kW'], 'sensor.car': ['3.6', 'kW'] } as Record<string, State>;
const usesOf = (all: Record<string, State>, it: ReturnType<typeof home>) => { const now = energyNow(states(all), it); return now?.uses ? Math.round(now.uses.watts) : now?.unsure; };

test('1.1 kW from the grid, 4.2 of sun and 0.8 into the battery are 4.5, with the charger in it and in whatever unit', () => {
  const now = energyNow(states(example), home({ house: [GRID, SOLAR, BATTERY], charger: [CAR] }))!;
  assert.deepEqual([Math.round(now.uses!.watts), now.uses!.measured], [4500, false]);
  assert.deepEqual(now.loads.map(({ name, watts, inHome }) => [name, watts, inHome]), [['Charger', 3600, true]]);
  const sum = (some: { watts: number }[]) => Math.round(some.reduce((all, { watts }) => all + watts, 0));
  assert.deepEqual([sum(now.balance!.from), sum(now.balance!.to)], [5300, 5300]);
});

test('plus and minus mean what the home says, and two sensors make one reading', () => {
  const net = (flow: Set, all: Record<string, State>) => energyNow(states(all), home([flow]))!.sources[0]!.watts;
  const two = { 'sensor.grid': ['200'], 'sensor.back': ['950'] } as Record<string, State>;
  assert.equal(net(GRID, { 'sensor.grid': ['-650'] }), -650);
  assert.equal(net({ ...GRID, above_zero: 'gives' }, { 'sensor.grid': ['-650'] }), 650);
  assert.equal(net({ ...GRID, other_way: 'sensor.back' }, two), -750);
  assert.equal(net({ ...GRID, above_zero: 'gives', other_way: 'sensor.back' }, two), 750);
  assert.equal(net({ ...BATTERY, above_zero: 'gives' }, { 'sensor.battery': ['500'] }), -500);
  const zero = net({ ...GRID, above_zero: 'gives' }, { 'sensor.grid': ['0'] });
  assert.ok(Object.is(zero, 0), 'zero is a reading, and never minus zero');
  // The battery feeds the home, and some goes back to the grid.
  assert.equal(usesOf({ 'sensor.grid': ['-300'], 'sensor.solar': ['0'], 'sensor.battery': ['-1000'] }, home([GRID, SOLAR, BATTERY])), 700);
});

test('without one of its readings there is no sum, and each says why it has none', () => {
  const it = home([GRID, SOLAR, BATTERY], { flows_complete: true }, { report_minutes: 60 }), old = new Date(Date.now() - 2 * 3600e3).toISOString();
  const why = (change: Record<string, State>) => { const now = energyNow(states({ ...example, ...change }), it)!; return [now.uses, now.balance, now.unsure, now.sources[1]!.why]; };
  assert.deepEqual(why({ 'sensor.solar': ['unavailable'] }), [undefined, undefined, 'missing', 'missing']);
  assert.deepEqual(why({ 'sensor.solar': ['unknown'] }), [undefined, undefined, 'missing', 'missing']);
  assert.deepEqual(why({ 'sensor.solar': ['4200', 'W', old] }), [undefined, undefined, 'missing', 'stale']);
  assert.deepEqual(why({ 'sensor.solar': ['18.4', 'kWh'] }), [undefined, undefined, 'missing', 'no power'], 'energy is no power');
  assert.equal(usesOf(example, it), 4500);
});

test('a home that hasn’t said that all of it is there gets its readings, and no sum', () => {
  const now = energyNow(states(example), home([GRID, SOLAR], {}))!;
  assert.deepEqual([now.uses, now.unsure, now.balance, now.sources.map(({ is }) => is)], [undefined, undefined, undefined, ['grid', 'solar']]);
});

test('a meter for all that the home uses comes before a sum, and one that contradicts the others is said', () => {
  const house = { is: 'home', entity: 'sensor.house' }, it = home([GRID, SOLAR, BATTERY, house]);
  assert.deepEqual(energyNow(states({ ...example, 'sensor.house': ['4480'] }), it)!.uses, { watts: 4480, measured: true });
  assert.equal(energyNow(states({ ...example, 'sensor.house': ['4480'] }), it)!.unsure, undefined, 'two meters never tell at the same moment');
  const wrong = energyNow(states({ ...example, 'sensor.house': ['2000'] }), it)!;
  assert.deepEqual([wrong.unsure, wrong.balance], ['wrong', undefined]);
  assert.deepEqual(energyNow(states({ 'sensor.house': ['900'] }), home([house], {}))!.uses, { watts: 900, measured: true });
  assert.equal(usesOf({ ...example, 'sensor.grid': ['-9000'] }, home([GRID, SOLAR, BATTERY])), 'wrong', 'less than nothing');
  assert.equal(usesOf({ ...example, 'sensor.car': ['7.2', 'kW'] }, home([GRID, SOLAR, BATTERY, CAR])), 'wrong', 'less than a load in it');
  assert.equal(usesOf({ ...example, 'sensor.car': ['7.2', 'kW'] }, home([GRID, SOLAR, BATTERY, { ...CAR, apart: true }])), 4500, 'a car on a meter of its own is another matter');
});

test('several meters are added and named, and the panels of two roofs too', () => {
  const now = energyNow(states({ 'sensor.a': ['300'], 'sensor.b': ['200'], 'sensor.solar': ['1000'] }),
    home({ main: [{ is: 'grid', entity: 'sensor.a' }], barn: [{ is: 'grid', entity: 'sensor.b', name: 'Barn meter' }], roof: [SOLAR] }))!;
  assert.equal(now.uses!.watts, 1500);
  assert.deepEqual(now.sources.map(({ name, own }) => [name, own]), [['Main', true], ['Barn meter', true], ['Roof', false]]);
});

test('a home without such readings has nothing new, also with a heater that measures its power', () => {
  assert.equal(energyNow(states(example), home({ meter: [] })), undefined);
  const { home: it } = readHome({ version: 2, rooms: {}, devices: [{ id: 'boiler', kind: 'heater', name: 'Boiler', tab: 'energy', entity: 'switch.b', power: 'sensor.b' }] });
  assert.equal(energyNow(states({ 'sensor.b': ['2000'] }), it!), undefined);
});

test('a private module from before works on, one can say its readings itself, and a slip in one never becomes a number', async () => {
  after(() => useModules(new Map()));
  const says = async (code: string, flows: Set[] = [GRID]) => {
    useModules(await loadModules({ mine: code }));
    const it = home({ house: flows }, { flows_complete: true }, { module: 'mine' });
    return { it, device: devicesOf(it, 'other')[0]! };
  };
  const old = await says('export default ({ base }) => ({ read: (hass, one) => ({ ...base.read(hass, one), says: "Mine" }) })');
  assert.equal(energyNow(states(example), old.it)!.sources[0]!.watts, 1100, 'its settings count all the same');
  const own = await says('export default () => ({ flows: () => [{ is: "grid", watts: 5 }, { is: "solar", watts: NaN }, { is: "wind", watts: 3 }, null] })', []);
  assert.deepEqual(flowsOf(states(example), own.device).map(({ is, watts }) => [is, watts]), [['grid', 5], ['solar', null]]);
  const broken = await says('export default () => ({ flows: () => { throw new Error("no") } })');
  assert.deepEqual(flowsOf(states(example), broken.device).map(({ watts }) => watts), [1100], 'then the settings count');
});
