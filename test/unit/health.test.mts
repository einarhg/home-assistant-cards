import test from 'node:test';
import assert from 'node:assert/strict';
import { findings, failedRuns, age, toIgnore, week } from '../../src/features/health/health.ts';
import type { HassState } from '../../src/core/ha.ts';
import { readHome } from '../../src/home/home.ts';
import { device, exampleHome } from '../example.mts';

const home = exampleHome();
const now = Date.now();
const recent = new Date(now - 60000).toISOString();
const old = new Date(now - 86400000).toISOString();
const missing = { state:'unavailable', last_changed:old };
const ignoring = (...ids: string[]) => exampleHome((s) => { s.home!.ignored_findings = ids; });

test('health groups mirrored light controls and separates partial devices from outages', () => {
  const lamp = {name:'Desk strip', model:'Model A', area_id:'study'};
  const h = {
    devices: { one:lamp, two:lamp }, areas:{study:{name:'Study'}},
    entities:{'light.strip':{device_id:'one',platform:'hue'}, 'number.start':{device_id:'two',platform:'matter'}},
    states:{'light.strip':{...missing}, 'number.start':missing},
  };
  const rows = findings(h, home);
  assert.equal(rows.length,1);
  assert.equal(rows[0]?.issues.length,2);
  assert.equal(rows[0]?.area,'Study');
  assert.equal(rows[0]?.category,'attention');
  h.states['light.strip'].state = 'on';
  assert.equal(findings(h, home)[0]?.category,'review');
});

test('history extends current outages but never crosses a recovery', () => {
  const h = { states:{'light.test':{state:'unavailable', last_changed:recent}} };
  const start = now - week;
  const history = {start,end:now,r:{'light.test':[{state:'unavailable',at:start}]}};
  assert.equal(age(findings(h, home, history)[0]!.issues[0]!.since,now),'7d+');
  history.r['light.test'].push({state:'off',at:now-300000});
  assert.equal(findings(h, home, history)[0]?.category,'review');
});

test('washer options need explicit power evidence before leaving the review list', () => {
  const power = device(home, 'appliance').entities!.power_state!;
  const h = { entities:{[power]:{device_id:'washer'}, 'select.program':{device_id:'washer'}},
    states:{[power]:{state:'off'},'select.program':missing} };
  assert.equal(findings(h, home)[0]?.category,'off');
  h.states[power]!.state='on';
  assert.equal(findings(h, home)[0]?.category,'review');
});

test('an ignored outage stays ignored when more of the device goes, a new kind of problem does not', () => {
  const cell = { state: '9', attributes: { device_class: 'battery' }, last_changed: old };
  const h = { devices: { lamp: { name: 'Tree' } }, entities: Object.fromEntries(['light.tree', 'select.tree', 'sensor.tree'].map((id) => [id, { device_id: 'lamp' }])),
    states: { 'light.tree': missing } as Record<string, HassState> };
  const [found] = findings(h, home);
  assert.deepEqual(toIgnore(found!), ['light.tree#offline']);
  const known = ignoring('light.tree');
  h.states['select.tree'] = missing;
  assert.deepEqual(findings(h, known).map(({ category }) => category), ['ignored']);
  h.states['sensor.tree'] = cell;
  const [low] = findings(h, known);
  assert.equal(low?.category, 'attention');
  assert.deepEqual(low?.issues.map(({ id }) => id), ['sensor.tree']);
  assert.deepEqual(findings(h, ignoring('light.tree', 'sensor.tree')).map(({ category }) => category), ['ignored']);
});

test('a sensor that went silent is found in a room without a light too', () => {
  const { home: cellar } = readHome({ version: 2, rooms: { cellar: { name: 'Cellar', temperature: 'sensor.cellar' } } });
  const [found] = findings({ states: { 'sensor.cellar': { state: '9', last_updated: old, last_changed: old } } }, cellar!);
  assert.equal(found?.issues[0]?.kind, 'stale');
});

test('stale room readings, low battery and the latest failed run need attention, disabled automations do not', () => {
  const runs = [
    {item_id:'a',timestamp:{finish:recent},script_execution:'finished'},
    {item_id:'a',timestamp:{finish:old},script_execution:'error'},
    {item_id:'b',timestamp:{finish:recent},script_execution:'error'},
  ];
  const failures = failedRuns(runs);
  assert.deepEqual([...failures!.keys()],['b']);
  const temp = home.lit.find(r => r.temperature)!.temperature!;
  const h = {states:{
    [temp]:{state:'20',last_updated:old},
    'sensor.cell':{state:'20',attributes:{device_class:'battery'}},
    'automation.example':{state:'on',attributes:{id:'b'}},
    'automation.optional':{state:'off'},
  }};
  const rows = findings(h, home, undefined, failures);
  assert.deepEqual(rows.filter(g=>g.category==='attention').map(g=>g.issues[0]!.kind).sort(),['battery','failed','stale']);
  assert.equal(rows.find(g=>g.key==='automation.optional')?.category,'review');
});

test('a home has its own level for the batteries of radiators, and only for those', () => {
  const cell = (state: string) => ({ state, attributes: { device_class: 'battery' }, last_changed: old });
  // The room goes by a thermostat that steers the valve: the battery is in the valve, which has a climate entity of its own.
  const entities = { 'climate.valve': { device_id: 'valve' }, 'sensor.valve': { device_id: 'valve' }, 'binary_sensor.valve': { device_id: 'valve' }, 'sensor.remote': { device_id: 'remote' } };
  const low = (at: number | undefined, valve: string, flag = 'off') => findings({ entities, states: {
    'climate.valve': { state: 'heat' }, 'sensor.valve': cell(valve), 'binary_sensor.valve': cell(flag), 'sensor.remote': cell('20'), 'sensor.lone': cell('20'),
  } }, exampleHome((s) => { if (at !== undefined) s.home!.thermostat_low_battery = at; })).flatMap(({ issues }) => issues.map(({ id, level }) => [id, level])).sort();
  const others = [['sensor.lone', 20], ['sensor.remote', 20]];
  assert.deepEqual(low(undefined, '20'), [...others, ['sensor.valve', 20]]);
  assert.deepEqual(low(15, '16'), others);
  assert.deepEqual(low(15, '15'), [...others, ['sensor.valve', 15]]);
  assert.deepEqual(low(30, '25'), [...others, ['sensor.valve', 30]]);
  assert.deepEqual(low(15, '50', 'on'), [['binary_sensor.valve', 15], ...others]);
});

test('the battery of a car, a home, a robot or what is on its charger is nothing to replace, and that of a lock is', () => {
  const low = (extra: object = {}) => ({ state: '9', attributes: { device_class: 'battery', ...extra }, last_changed: old });
  const is = (state: string, attributes: object = {}) => ({ state, attributes, last_changed: old });
  const seen = (entities: Record<string, unknown>, registry: Record<string, object> = {}) => findings({
    states: entities, entities: Object.fromEntries(Object.keys(entities).map((id) => [id, { device_id: 'one', ...registry[id] }])), devices: { one: { name: 'One' } },
  } as never, exampleHome()).flatMap(({ issues }) => issues.map(({ kind }) => kind));
  assert.deepEqual(seen({ 'sensor.lock_battery': low(), 'lock.front': is('locked') }), ['battery']);
  assert.deepEqual(seen({ 'sensor.robot_battery': low(), 'vacuum.robot': is('cleaning') }), []);
  assert.deepEqual(seen({ 'sensor.mower_battery': low(), 'lawn_mower.garden': is('mowing') }), []);
  assert.deepEqual(seen({ 'sensor.store_charge': low(), 'sensor.store_power': is('-900', { device_class: 'power' }) }), []);
  const reader = { 'sensor.meter_battery': low(), 'sensor.meter_power': is('740', { device_class: 'power' }) };
  assert.deepEqual(seen(reader, { 'sensor.meter_battery': { entity_category: 'diagnostic' } }), ['battery'], 'what reads the electricity meter runs on cells');
  assert.deepEqual(seen({ 'sensor.car_battery': low(), 'sensor.car_odometer': is('12000'), 'lock.car': is('locked') }), []);
  const camera = (charging: string) => seen({ 'sensor.cam_battery': low(), 'camera.cam': is('idle'), 'binary_sensor.cam_charging': is(charging, { device_class: 'battery_charging' }) });
  assert.deepEqual([camera('on'), camera('off')], [[], ['battery']], 'one that somebody has to charge is said, until it is on its charger');
  // The one in a robot's remote control has no robot beside it, and one without a device counts as before.
  assert.deepEqual(findings({ states: { 'sensor.alone': low() } } as never, exampleHome()).length, 1);
});

test('ignoring a low battery does not also ignore the next outage of that sensor', () => {
  const low = { state: '8', attributes: { device_class: 'battery' }, last_changed: old };
  const [known] = findings({ states: { 'sensor.cell': low } }, home);
  const next = ignoring(...toIgnore(known!));
  assert.equal(findings({ states: { 'sensor.cell': low } }, next)[0]?.category, 'ignored');
  assert.equal(findings({ states: { 'sensor.cell': missing } }, next)[0]?.category, 'attention');
});
