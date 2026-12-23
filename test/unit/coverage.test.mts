import test from 'node:test';
import assert from 'node:assert/strict';
import { checkScenarios } from '../coverage.mts';

test('snapshot inventory catches lost scenarios, orphan files and duplicate names', () => {
  const names = Array.from({ length: 11 }, (_, i) => 'scenario-' + i);
  const check = (cases: string[], files: string[]) => checkScenarios('lights-panel', cases, files);
  check(names, ['styles.css.txt', 'scenario-0.txt', 'changed.txt.new']);
  assert.throws(() => check(names.slice(1), []), /missing scenario/);
  assert.throws(() => check(names, ['old.txt']), /orphan/);
  assert.throws(() => check([...names, 'scenario-0'], []), /duplicate/);
});
