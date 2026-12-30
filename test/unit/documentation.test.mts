import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { lightRows } from '../../src/devices/light/room-lights.ts';
import { actionsOn, readHome } from '../../src/home/home.ts';

test('the settings guide gives the desk lamp its own control and keeps Read on the study panel', () => {
  const example = readFileSync('config/README.md', 'utf8').match(/```json\r?\n([\s\S]*?)```/);
  assert.ok(example);
  const { home, problems } = readHome(JSON.parse(example[1]!));
  assert.deepEqual(problems, []);
  assert.ok(home);
  const states = { 'light.desk': { state: 'on' }, 'light.study_ceiling': { state: 'on' } };
  const [study] = lightRows({ states }, home);
  assert.ok(study);
  assert.deepEqual(study.lamps.flatMap(lamp => lamp.lights), ['light.study_ceiling']);
  assert.deepEqual(study.apart.flatMap(lamp => lamp.lights), ['light.desk']);
  assert.deepEqual(actionsOn(home, 'map'), []);
  assert.deepEqual(actionsOn(home, 'room-panel', home.main).map(action => action.run), ['scene.reading']);
});
