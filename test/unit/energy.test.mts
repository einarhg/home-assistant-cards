// How power flows in a home: only from readings that somebody has said what they are, in one direction for every home, and no sum with a hole in it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { HassStates } from '../../src/core/ha.ts';
import { inspectCandidate } from '../../src/features/setup/inspect.ts';
import { energyNow } from '../../src/features/energy/now.ts';
import type { EnergyNow } from '../../src/features/energy/now.ts';
import { flowsOf } from '../../src/devices/other/index.ts';
import { devicesOf, readHome } from '../../src/home/home.ts';
import { loadModules, bindModules } from '../../src/home/modules.ts';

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

test('a repeated source warns on both fields and hides only the affected power total', () => {
  const second = { ...GRID, entity: 'sensor.second' }, meter = { is: 'home', entity: 'sensor.house' };
  const all: Record<string, State> = { 'sensor.grid': ['1250'], 'sensor.second': ['1250'], 'sensor.house': ['1800'] };
  const devices = ['one', 'two'].map(id => ({ id, kind: 'other', name: id, entity: GRID.entity, tab: 'energy', flows: [GRID] }));
  const result = inspectCandidate({ version: 2, rooms: {}, devices, home: { flows_complete: true } });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings.map(({ path }) => path), ['devices[0].flows[0].entity', 'devices[1].flows[0].entity']);
  assert.equal(usesOf(all, result.home!), 'wrong');
  const general = inspectCandidate({ version: 2, rooms: {}, devices: devices.map((one) => ({ ...one, module: 'general' })) });
  assert.equal(general.warnings.filter(({ code }) => code === 'duplicate_meter').length, 2);
  assert.equal(usesOf(all, home([{ ...GRID, other_way: second.entity }, second])), 'wrong');
  assert.equal(usesOf(all, home([GRID, GRID, meter])), 1800);
  assert.equal(usesOf(all, home([GRID, meter, meter])), 1250);
  assert.equal(usesOf(all, home([GRID, second])), 2500);
  assert.equal(usesOf(all, home([GRID, { ...GRID, is: 'load' }])), 1250);
});

test('1.1 kW from the grid, 4.2 of sun and 0.8 into the battery are 4.5, with the charger in it and in whatever unit', () => {
  const now = energyNow(states(example), home({ house: [GRID, SOLAR, BATTERY], charger: [CAR] }))!;
  assert.deepEqual([Math.round(now.uses!.watts), now.uses!.measured], [4500, false]);
  assert.deepEqual(now.loads.map(({ name, watts, inHome }) => [name, watts, inHome]), [['Charger', 3600, true]]);
  assert.deepEqual([now.balance!.from, now.balance!.to].map((some) => Math.round(sum(some))), [5300, 5300]);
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
  const it = home([GRID, SOLAR, BATTERY, HOUSE]);
  assert.deepEqual(energyNow(states({ ...example, 'sensor.house': ['4480'] }), it)!.uses, { watts: 4480, measured: true });
  assert.equal(energyNow(states({ ...example, 'sensor.house': ['4480'] }), it)!.unsure, undefined, 'two meters never tell at the same moment');
  const wrong = energyNow(states({ ...example, 'sensor.house': ['2000'] }), it)!;
  assert.deepEqual([wrong.unsure, wrong.balance], ['wrong', undefined]);
  assert.deepEqual(energyNow(states({ 'sensor.house': ['900'] }), home([HOUSE], {}))!.uses, { watts: 900, measured: true });
  assert.equal(usesOf({ ...example, 'sensor.grid': ['-9000'] }, home([GRID, SOLAR, BATTERY])), 'wrong', 'less than nothing');
  assert.equal(usesOf({ ...example, 'sensor.car': ['7.2', 'kW'] }, home([GRID, SOLAR, BATTERY, CAR])), 'wrong', 'less than a load in it');
  assert.equal(usesOf({ ...example, 'sensor.car': ['7.2', 'kW'] }, home([GRID, SOLAR, BATTERY, { ...CAR, apart: true }])), 4500, 'a car on a meter of its own is another matter');
});

const HOUSE = { is: 'home', entity: 'sensor.house' };
const sum = (some: readonly { watts: number }[]) => some.reduce((all, { watts }) => all + watts, 0);
/** What comes in and what goes out is the same, wherever the two are drawn. */
const isBalanced = (balance: EnergyNow['balance']) => assert.ok(balance && Math.abs(sum(balance.from) - sum(balance.to)) <= 1, JSON.stringify(balance));

test('a charger behind the garage’s own meter is measured twice, and that contradicts nothing', () => {
  const garage = { is: 'load', entity: 'sensor.garage' }, it = home({ house: [GRID, SOLAR, BATTERY], garage: [garage], charger: [CAR] });
  const now = energyNow(states({ ...example, 'sensor.garage': ['4000'] }), it)!;
  assert.deepEqual([Math.round(now.uses!.watts), now.unsure, now.loads.map(({ watts }) => watts)], [4500, undefined, [4000, 3600]]);
  isBalanced(now.balance);
  // Two loads that are more than the home uses, each on its own less. Nobody has said that they are apart from each other.
  assert.equal(usesOf({ ...example, 'sensor.garage': ['4400'] }, it), 4500);
  assert.equal(usesOf({ ...example, 'sensor.garage': ['unavailable'], 'sensor.car': ['-20'] }, it), 4500, 'neither a silent one nor less than nothing says anything');
  assert.equal(usesOf({ ...example, 'sensor.garage': ['7200'] }, it), 'wrong', 'one load alone is more');
});

test('the drawing says the same as the home’s own meter, or it isn’t there', () => {
  const it = home([GRID, SOLAR, BATTERY, HOUSE]), look = (watts: string) => {
    const { uses, unsure, balance } = energyNow(states({ ...example, 'sensor.house': [watts] }), it)!;
    return [uses, unsure, balance?.to.find(({ is }) => is === 'home')?.watts];
  };
  assert.deepEqual(look('4500'), [{ watts: 4500, measured: true }, undefined, 4500]);
  assert.deepEqual(look('4502'), [{ watts: 4502, measured: true }, undefined, 4500], 'both are 4.50 kW on the screen');
  assert.deepEqual(look('4400'), [{ watts: 4400, measured: true }, undefined, undefined], 'two meters that tell at another moment are no fault');
  assert.deepEqual(look('2000'), [{ watts: 2000, measured: true }, 'wrong', undefined]);
});

test('as much goes out as comes in: also at night, with what the inverters use', () => {
  const two = home({ house: [GRID, BATTERY], south: [SOLAR], north: [{ is: 'solar', entity: 'sensor.north' }] });
  const flow = (grid: number, battery: number, south: number, north = 0) => {
    const { balance, uses } = energyNow(states({ 'sensor.grid': [String(grid)], 'sensor.battery': [String(battery)], 'sensor.solar': [String(south)], 'sensor.north': [String(north)] }), two)!;
    if (balance) isBalanced(balance);
    const list = (some: readonly { is: string; watts: number }[] = []) => some.map(({ is, watts }) => `${is} ${Math.round(watts)}`).join(', ');
    return [uses?.watts, list(balance?.from), list(balance?.to)];
  };
  assert.deepEqual(flow(1150, 0, -150), [1000, 'grid 1150', 'home 1000, inverter 150']);
  assert.deepEqual(flow(-650, 800, 4200), [2750, 'solar 4200', 'home 2750, battery 800, grid 650']);
  assert.deepEqual(flow(0, -900, -20), [880, 'battery 900', 'home 880, inverter 20']);
  assert.deepEqual(flow(500, 0, 1000, -100), [1400, 'solar 1000, grid 500', 'home 1400, inverter 100'], 'one roof makes power while the other’s inverter uses some');
  assert.deepEqual(flow(0, 0, 0), [0, '', ''], 'nothing to draw');
  assert.deepEqual(flow(-1030, 0, 1000), [0, '', ''], 'a little less than nothing is two meters at two moments, and no drawing can show it');
});

test('the home’s own meter is held against what is behind it, also where nothing else would say what the home uses', () => {
  const garage = { is: 'load', entity: 'sensor.garage' };
  const look = (house: string, loads: Set[] = [], all: Record<string, State> = {}) => {
    const { uses, unsure, balance, meters } = energyNow(states({ 'sensor.house': [house], 'sensor.car': ['3600'], 'sensor.garage': ['4000'], ...all }), home([HOUSE, ...loads], {}))!;
    return [uses?.watts, unsure, balance, meters.map(({ watts }) => watts)];
  };
  assert.deepEqual(look('1000', [CAR]), [1000, 'wrong', undefined, []], 'the reading stays, and is said to be doubtful');
  assert.deepEqual(look('1000', [{ ...CAR, apart: true }]), [1000, undefined, undefined, []]);
  assert.deepEqual(look('4500', [garage, CAR]), [4500, undefined, undefined, []], 'one behind the other');
  assert.deepEqual(look('-200'), [undefined, 'wrong', undefined, [-200]], 'it is there to look at, and is no consumption');
  assert.deepEqual(look('0'), [0, undefined, undefined, []]);
  assert.deepEqual(look('0', [CAR], { 'sensor.car': ['0'] }), [0, undefined, undefined, []]);
  assert.deepEqual(look('1000', [CAR], { 'sensor.car': ['unavailable'] }), [1000, undefined, undefined, []], 'a silent load says nothing');
  // Two meters at two moments: 5% of the larger one, or 50 W.
  assert.deepEqual([look('3420', [CAR])[1], look('3419', [CAR])[1]], [undefined, 'wrong']);
  assert.deepEqual([look('50', [CAR], { 'sensor.car': ['100'] })[1], look('49', [CAR], { 'sensor.car': ['100'] })[1]], [undefined, 'wrong']);
  // Each of them rounds to nothing, and the three together don't.
  const three = Array.from({ length: 3 }, (_, n) => ({ is: 'home', entity: `sensor.m${n}` })), little = Object.fromEntries(three.map(({ entity }) => [entity, ['-0.35'] as State]));
  const few = energyNow(states(little), home(three, {}))!;
  assert.deepEqual([few.uses, few.unsure, few.meters.length], [undefined, 'wrong', 3]);
  // The other sources say something, and the meter less than nothing: there is no headline, and no sum in its place.
  const both = energyNow(states({ ...example, 'sensor.house': ['-200'] }), home([GRID, SOLAR, BATTERY, HOUSE]))!;
  assert.deepEqual([both.uses, both.unsure, both.balance, both.meters.length], [undefined, 'wrong', undefined, 1]);
});

test('a silent meter of the home says why, and is no missing meter', () => {
  const look = (state: State, more: object = {}, flows: Set[] = [HOUSE]) => {
    const { uses, unsure, meters } = energyNow(states({ ...example, 'sensor.house': state }), home(flows, more, { report_minutes: 60 }))!;
    return [uses && Math.round(uses.watts), uses?.measured, unsure, meters.map(({ why, watts }) => why ?? watts)];
  };
  const old = new Date(Date.now() - 2 * 3600e3).toISOString();
  assert.deepEqual(look(['unavailable']), [undefined, undefined, 'missing', ['missing']]);
  assert.deepEqual(look(['900', 'W', old]), [undefined, undefined, 'missing', ['stale']]);
  assert.deepEqual(look(['18.4', 'kWh']), [undefined, undefined, 'missing', ['no power']]);
  assert.deepEqual(look(['0']), [0, true, undefined, []], 'zero is a reading');
  const all = [GRID, SOLAR, BATTERY, HOUSE];
  assert.deepEqual(look(['unavailable'], { flows_complete: true }, all), [4500, false, undefined, ['missing']], 'then it is worked out');
  assert.deepEqual(look(['unavailable'], {}, all), [undefined, undefined, 'missing', ['missing']]);
  assert.deepEqual(look(['900'], {}, [HOUSE, { is: 'home', entity: 'sensor.none' }]), [undefined, undefined, 'missing', [900, 'missing']], 'half of the home is not the home');
  const loads = energyNow(states(example), home([CAR], { flows_complete: true }))!;
  assert.deepEqual([loads.unsure, loads.sources, loads.meters], [undefined, [], []], 'only loads: nothing is missing');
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
  const says = async (code: string, flows: Set[] = [GRID]) => {
    const it = home({ house: flows }, { flows_complete: true }, { module: 'mine' });
    bindModules(it, await loadModules({ mine: code }));
    return { it, device: devicesOf(it, 'other')[0]! };
  };
  const old = await says('export default ({ base }) => ({ read: (hass, one) => ({ ...base.read(hass, one), says: "Mine" }) })');
  assert.equal(energyNow(states(example), old.it)!.sources[0]!.watts, 1100, 'its settings count all the same');
  const own = await says('export default () => ({ flows: () => [{ is: "grid", watts: 5 }, { is: "solar", watts: NaN }, { is: "wind", watts: 3 }, null] })', []);
  assert.deepEqual(flowsOf(states(example), own.device).map(({ is, watts }) => [is, watts]), [['grid', 5], ['solar', null]]);
  const broken = await says('export default () => ({ flows: () => { throw new Error("no") } })');
  assert.deepEqual(flowsOf(states(example), broken.device).map(({ watts }) => watts), [1100], 'then the settings count');
});

test('a meter counts once, whichever module reads it: what comes from the settings unchanged is the same meter', async () => {
  const all = { 'sensor.grid': ['1250'], 'sensor.back': ['0'] } as Record<string, State>;
  const two = async (module: string | undefined, code?: string, second: Set = GRID) => {
    const devices = ['one', 'two'].map((id, i) => ({ id, kind: 'other', name: id, entity: GRID.entity, tab: 'energy', flows: [i ? second : GRID], ...(i && module && { module }) }));
    const { home: it } = readHome({ version: 2, rooms: {}, devices, home: { flows_complete: true }, ...(code && { modules: { [module!]: code } }) });
    if (code) bindModules(it!, await loadModules({ [module!]: code }));
    return usesOf(all, it!);
  };
  assert.equal(await two(undefined), 'wrong');
  assert.equal(await two('general'), 'wrong');
  assert.equal(await two('mine', 'export default ({ base }) => ({ read: (hass, one) => base.read(hass, one) })'), 'wrong', 'its readings are those of the settings');
  assert.equal(await two('mine', 'export default () => ({ flows: () => { throw new Error("no") } })'), 'wrong', 'and after it failed');
  assert.equal(await two('general', undefined, { is: 'grid', entity: 'sensor.back', other_way: 'sensor.grid' }), 'wrong', 'the other way round too');
  assert.equal(await two('mine', 'export default () => ({ flows: () => [{ is: "grid", watts: 50 }] })'), 1300, 'one of its own is another meter');
  assert.equal(await two('general', undefined, { ...GRID, is: 'load' }), 1250);
});
