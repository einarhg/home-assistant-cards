import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

test('automatic film presets stop before touching lamps when the saved scene is gone', () => {
  const script = readFileSync('home-assistant/film-lights.yaml', 'utf8');
  const guard = script.match(/not is_saved and preset in \[([^\]]+)\][\s\S]*?option: Inactive\s+- stop:/);
  assert.deepEqual(guard?.[1]?.match(/\w+/g), ['pause', 'resume', 'restore', 'follow', 'manual']);
  for (const action of ['scene.create', 'scene.apply', 'scene.turn_on']) assert.ok(guard!.index! < script.indexOf('action: ' + action));
});

test('start and finish compare the same normalized power in watts', () => {
  const automation = readFileSync('home-assistant/appliance-waiting-power.yaml', 'utf8');
  assert.match(automation, /value_template: &watts[^]*'W': 1, 'kW': 1000[^]*is_number\(state.state\) else none[^]*above: !input watts/);
  assert.match(automation, /value_template: \*watts\s+below: !input watts/);
});
