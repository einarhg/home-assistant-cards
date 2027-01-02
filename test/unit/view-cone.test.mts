// What a camera sees of a floor.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { viewCone } from '../../src/features/floorplan/view-cone.ts';
import type { Line, Point } from '../../src/home/plan.ts';

/** A wall at y = 0 with a doorway from x = -10 to 10, and a window beside it. */
const walls: Line[] = [[[-300, 0], [-100, 0]], [[-60, 0], [-10, 0]], [[10, 0], [300, 0]]], windows: Line[] = [[[-100, 0], [-60, 0]]];
const floor = { walls, windows, unitsPerMetre: 100 };
const look = (at: Point, direction: number, angle = 90) => viewCone(floor, { at, direction, angle, radius: 500 });
const reach = (corners: Point[], [x, y]: Point) => corners.slice(1).map(([a, b]) => Math.hypot(a - x, b - y));

test('a camera sees as far as it is said to where nothing is in the way', () => {
  const at: Point = [0, 200], corners = look(at, 180);
  assert.deepEqual(corners[0], at);
  assert.ok(reach(corners, at).every((far) => Math.abs(far - 500) < 1e-6));
  assert.ok(corners.slice(1).every(([, y]) => y > 200), 'only the way it looks');
});

test('its view ends at walls and windows and goes on through a doorway', () => {
  const corners = look([0, 200], 0), beyond = corners.filter(([, y]) => y < -1);
  assert.ok(beyond.length >= 2, 'the doorway lets it through');
  assert.ok(beyond.every(([x, y]) => Math.abs(x) <= 10 * (200 - y) / 200 + 1), 'and only what is behind the doorway');
  assert.ok(corners.some(([x, y]) => x > -100 && x < -60 && Math.abs(y) < 1), 'the window stops it');
});

test('the wall that it hangs on is not in its way, and which way it looks may be any number', () => {
  const at: Point = [200, 0];
  assert.ok(reach(look(at, 180), at).every((far) => far > 499));
  assert.deepEqual(look(at, 540).map((corner) => corner.map(Math.round)), look(at, 180).map((corner) => corner.map(Math.round)));
});
