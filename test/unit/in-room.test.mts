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
  // Right at the wall, and on the way that is shortest: up and to the left are as far.
  assert.ok(Math.abs((x - 22) + (y - 12) - 60) < 1e-3 && x > 30 && y > 30);
  const corner: Point[] = [[0, 0], [100, 0], [100, 40], [40, 40], [40, 100], [0, 100]];
  const place = placeIn(corner, { w: 60, h: 20 }, [50, 60])!;
  assert.ok(place[1] <= 28 && place[0] >= 32, `${place} is in the wide part`);
});

test('it is the nearest place of all', () => {
  const rooms = [slanted, box(100, 100), [[0, 0], [100, 0], [100, 40], [40, 40], [40, 100], [0, 100]], [[20, 0], [90, 10], [100, 80], [50, 100], [0, 60]]] as Point[][];
  const size = { w: 30, h: 14 };
  for (const [n, room] of rooms.entries()) for (const own of [[10, 10], [95, 50], [50, 95], [70, 70]] as Point[]) {
    const [x, y] = placeIn(room, size, own)!;
    const far = Math.hypot(x - own[0], y - own[1]);
    // Every place on a fine grid, asked one by one.
    for (let px = 0; px <= 100; px += 1.5) for (let py = 0; py <= 100; py += 1.5) {
      const [gx, gy] = placeIn(room, size, [px, py])!;
      if (gx === px && gy === py) assert.ok(Math.hypot(px - own[0], py - own[1]) >= far - 1e-6, `room ${n}, from ${own}: ${px}, ${py} is nearer than ${x}, ${y}`);
    }
  }
});

test('it keeps clear of what else is in the room', () => {
  const place = placeIn(box(100, 100), { w: 40, h: 20 }, [50, 50], [{ x: 50, y: 60, w: 20, h: 20 }]);
  assert.deepEqual(place, [50, 40]);
  assert.equal(placeIn(box(100, 100), { w: 40, h: 20 }, [50, 50], [{ x: 50, y: 50, w: 90, h: 90 }]), undefined);
});

test('a label too large for its room gets as large as it can be there', () => {
  assert.deepEqual(largestIn(box(100, 100), { w: 40, h: 20 }, [50, 50], 0.5)!.part, 1);
  const { part, place } = largestIn(box(100, 100), { w: 120, h: 20 }, [50, 50], 0.5)!;
  assert.ok(part > 0.78 && part <= 0.8, String(part));
  assert.ok(Math.abs(place[0] - 50) < 2);
  assert.equal(largestIn(box(100, 100), { w: 300, h: 20 }, [50, 50], 0.5), undefined, 'smaller than can be read');
});
