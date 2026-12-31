// How far around a small button on the plan a tap counts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reachOf } from '../../src/features/floorplan/reach.ts';

const at = (x: number, y: number, w = 30, h = w) => ({ x, y, w, h });

test('a button alone takes a finger, and one that is large enough stays as it is', () => {
  assert.deepEqual(reachOf([at(0, 0)]), [7]);
  assert.deepEqual(reachOf([at(0, 0, 26), at(200, 0, 48)]), [9, 0]);
});

test('two that are close meet in the middle, and one never reaches over a room’s name', () => {
  assert.deepEqual(reachOf([at(0, 0), at(38, 0)]), [4, 4]);
  assert.deepEqual(reachOf([at(0, 0), at(38, 60)]), [7, 7], 'the larger of the two gaps counts: beside and below is far enough');
  assert.deepEqual(reachOf([at(0, 0)], [at(33, 4, 60, 20)]), [3]);
  assert.deepEqual(reachOf([at(0, 0), at(20, 10)]), [0, 0], 'and none where they lie over each other');
});
