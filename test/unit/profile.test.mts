import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileHome, loadHome } from '../../config/load.mts';
import { configuredEntities } from '../../config/audit.mts';
import type { CompiledHome } from '../../src/shared/profile-types.ts';

test('doctor checks every entry room entity and skips the washer configuration entry', () => {
  const profile = loadHome('example');
  profile.rooms.entry = { name: 'Entry', light: 'light.demo_entry_group', presence: ['binary_sensor.demo_missing'] };
  profile.devices.washer!.entry = 'config.demo_washer';
  const { ids } = configuredEntities(profile);
  assert.ok(ids.has('light.demo_entry_group'));
  assert.ok(ids.has('binary_sensor.demo_missing'));
  assert.ok(!ids.has('config.demo_washer'));
});

test('a fictional studio loads without any full-home integrations or room names', () => {
  const studio = loadHome('studio');
  assert.deepEqual(Object.keys(studio.rooms), ['loft']);
  assert.equal(studio.home.features.vacuum, false);
  assert.equal(studio.home.features.security, false);
  assert.equal(studio.home.features.laundry, false);
  assert.equal(studio.home.features.music, false);
  assert.equal(studio.home.history[0]?.entity, studio.rooms.loft?.temp);
  assert.match(studio.layers.furniture ?? '', /<rect/);
});

test('unknown rooms, invalid geometry, broken actions and credentials fail the build', () => {
  const invalid: Array<(profile: CompiledHome) => void> = [
    (p) => { Object.assign(p.home, { privateNote: 'not for publication' }); },
    (p) => { Object.assign(p.plan.rooms.loft!, { notes: 'private' }); },
    (p) => { Object.assign(p.devices, { extraDevice: 'light.example' }); },
    (p) => { p.home.mainRoom = 'missing'; },
    (p) => { p.plan.roles.entry = 'missing'; },
    (p) => { p.plan.rooms.loft!.poly = [[0, 1]]; },
    (p) => { p.plan.cell = 0; },
    (p) => { p.home.wallPaths = { music: '//invalid' }; },
    (p) => { p.plan.walls.inner = 'not a path'; },
    (p) => { p.home.actions[0]!.script = 'not_a_script'; },
    (p) => { Object.assign(p.devices, { password: null }); },
    (p) => { p.devices.speakers = { 'light.example': 'Lounge' }; },
    (p) => { p.home.features.vacuum = true; },
  ];
  for (const mutate of invalid) {
    const p = loadHome('studio');
    p.home.history = [];
    p.home.features.history = false;
    // Check the starting input too, so an unrelated validation failure cannot pass every case.
    delete p.devices.goodnight;
    delete p.devices.downstairs;
    assert.doesNotThrow(() => compileHome(p));
    mutate(p);
    assert.throws(() => compileHome(p), /Invalid home profile/);
  }
  assert.throws(() => loadHome('../example'), /Invalid CARDS_HOME/);
});

test('example settings select their own artwork, helpers and scripted actions', () => {
  const { home, layers, devices } = loadHome('example');
  const goodnight = home.actions.find((a) => a.id === 'goodnight');
  assert.ok(goodnight);
  assert.equal(devices.goodnight, goodnight.script);
  assert.match(layers.shower ?? '', /shsteam/);
  assert.ok(devices.vacuum?.roomCommand);
  assert.equal(devices.washer?.entry, 'example_washer_entry');
});
