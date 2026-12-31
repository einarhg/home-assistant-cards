// The order of a list by dragging: where a thing goes, and what makes room for it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeFor, sorted } from '../../src/features/setup/sorting.ts';

test('a thing takes its new place, and all others stay in their order', () => {
  assert.deepEqual([sorted(['a', 'b', 'c', 'd'], 0, 2), sorted(['a', 'b', 'c', 'd'], 3, 0), sorted(['a', 'b'], 1, 1)], [['b', 'c', 'a', 'd'], ['d', 'a', 'b', 'c'], ['a', 'b']]);
});

test('what is dragged past the middle of another one goes to its place, and those between make as much room as it had', () => {
  // Three of 40 pixels, 10 apart, and a taller one.
  const boxes = [{ top: 0, bottom: 40 }, { top: 50, bottom: 90 }, { top: 100, bottom: 140 }, { top: 150, bottom: 250 }];
  assert.deepEqual(placeFor(boxes, 0, 25), { to: 0, others: [0, 0, 0, 0] });
  assert.deepEqual(placeFor(boxes, 0, 35), { to: 1, others: [0, -50, 0, 0] });
  assert.deepEqual(placeFor(boxes, 0, 300), { to: 3, others: [0, -50, -50, -50] });
  assert.deepEqual(placeFor(boxes, 3, -60), { to: 2, others: [0, 0, 110, 0] }, 'the tall one leaves more');
  assert.deepEqual(placeFor(boxes, 2, -300), { to: 0, others: [50, 50, 0, 0] });
  assert.deepEqual(placeFor(boxes.slice(0, 1), 0, 80), { to: 0, others: [0] });
});
