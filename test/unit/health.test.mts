import test from 'node:test';
import assert from 'node:assert/strict';
import { findings, failedRuns, age, week } from '../../src/features/health/health.ts';
import { device, exampleHome } from '../example.mts';

const home = exampleHome();
const now = Date.now();
const recent = new Date(now - 60000).toISOString();
const old = new Date(now - 86400000).toISOString();
const missing = { state:'unavailable', last_changed:old };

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
  const history = {start,end:now,r:{'light.test':[{s:'unavailable',lu:start/1000}]}};
  assert.equal(age(findings(h, home, history)[0]!.issues[0]!.since,now),'7d+');
  history.r['light.test'].push({s:'off',lu:(now-300000)/1000});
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
