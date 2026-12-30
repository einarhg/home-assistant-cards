import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { pictures } from '../../tools/picture-layout.mts';
import { lightRows } from '../../src/devices/light/room-lights.ts';
import { actionsOn, readHome } from '../../src/home/home.ts';

test('the picture generator covers the README gallery and each image has a description', () => {
  const readme = readFileSync('README.md', 'utf8');
  const images = [...readme.matchAll(/!\[([^\]]*)\]\(docs\/pictures\/([\w-]+)\.webp\)/g)];
  assert.deepEqual(images.map(match => match[2]).sort(), Object.keys(pictures).sort());
  for (const [, description, name] of images) {
    assert.ok(description?.trim(), name);
    const bytes = readFileSync(`docs/pictures/${name}.webp`);
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', name);
  }
});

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
