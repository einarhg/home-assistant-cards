import test from 'node:test';
import assert from 'node:assert/strict';
import { readHealth } from '../../src/cards/overview-panel/model.ts';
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
  assert.deepEqual(toIgnore(found!), ['light.tree']);
  const known = ignoring('light.tree');
  h.states['select.tree'] = missing;
  assert.deepEqual(findings(h, known).map(({ category }) => category), ['ignored']);
  h.states['sensor.tree'] = cell;
  const [low] = findings(h, known);
  assert.equal(low?.category, 'attention');
  assert.deepEqual(low?.issues.map(({ id }) => id), ['sensor.tree']);
  assert.deepEqual(findings(h, ignoring('light.tree', 'sensor.tree')).map(({ category }) => category), ['ignored']);
});

test('what the home ignores isn’t on Overview either, and a battery that says its level is named once', () => {
  const cell = (state: string, name: string) => ({ state, attributes: { device_class: 'battery', friendly_name: name }, last_changed: old });
  const h = {
    entities: { 'sensor.clock': { device_id: 'clock' }, 'binary_sensor.clock': { device_id: 'clock' }, 'light.tree': { device_id: 'tree' }, 'select.tree': { device_id: 'tree' } },
    states: { 'sensor.clock': cell('5', 'Clock battery'), 'binary_sensor.clock': cell('on', 'Clock battery low'), 'binary_sensor.gate': cell('on', 'Gate battery low'),
      'light.tree': missing, 'select.tree': missing, 'light.cellar': missing },
  };
  const read = (...ids: string[]) => { const { low, un, unavailable } = readHealth(h, ignoring(...ids)); return [low.sort(), un, unavailable]; };
  assert.deepEqual(read(), [['Clock battery (5%)', 'Gate (low)'], 3, 2]);
  assert.deepEqual(read('light.tree', 'binary_sensor.gate'), [['Clock battery (5%)'], 1, 1], 'one that is offline stands for its whole device');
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
