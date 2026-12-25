import assert from 'node:assert/strict';
import { test } from 'node:test';
import { largestIn, placeIn } from '../../src/features/floorplan/in-room.ts';
import type { Point } from '../../src/home/plan.ts';

const box = (w: number, h: number): Point[] => [[0, 0], [w, 0], [w, h], [0, h]];
/** 100 × 100 without its upper left corner. */
const slanted: Point[] = [[60, 0], [100, 0], [100, 100], [0, 100], [0, 60]];

test('a label that is whole in its room stays, and any other moves as little as it has to', () => {
  assert.deepEqual(placeIn(box(100, 100), { w: 40, h: 20 }, [50, 50]), [50, 50]);
  // 2 off the walls: 100 - 10 - 2 from the top.
  assert.deepEqual(placeIn(box(100, 100), { w: 40, h: 20 }, [50, 98]), [50, 88]);
  assert.deepEqual(placeIn(box(100, 100), { w: 40, h: 20 }, [2, 50]), [22, 50]);
  assert.equal(placeIn(box(100, 100), { w: 98, h: 20 }, [50, 50]), undefined);
});

test('it keeps clear of a slanted wall, and of a corner that sticks into the room', () => {
  const [x, y] = placeIn(slanted, { w: 40, h: 20 }, [30, 30])!;
  assert.ok((x - 22) + (y - 12) >= 60 - 1e-6, `${x}, ${y} is under the slanted wall`);
  const corner: Point[] = [[0, 0], [100, 0], [100, 40], [40, 40], [40, 100], [0, 100]];
  const place = placeIn(corner, { w: 60, h: 20 }, [50, 60])!;
  assert.ok(place[1] <= 28 && place[0] >= 32, `${place} is in the wide part`);
});

test('a label too large for its room gets as large as it can be there', () => {
  assert.deepEqual(largestIn(box(100, 100), { w: 40, h: 20 }, [50, 50], 0.5)!.part, 1);
  const { part, place } = largestIn(box(100, 100), { w: 120, h: 20 }, [50, 50], 0.5)!;
  assert.ok(part > 0.78 && part <= 0.8, String(part));
  assert.ok(Math.abs(place[0] - 50) < 2);
  assert.equal(largestIn(box(100, 100), { w: 300, h: 20 }, [50, 50], 0.5), undefined, 'smaller than can be read');
});
