// A curtain on the plan: how far its cloth reaches, its folds, and what makes one path turn into the next.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clothPath, railPath } from '../../src/features/floorplan/curtain.ts';

const METRE = 100;
const RIGHT = [0, 50, 200, 0] as const, LEFT = [400, 50, -200, 0] as const, DOWN = [50, 0, 0, 200] as const;
/** The points that a path goes through or is pulled to. */
const points = (path: string) => [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)] as const);
const words = (path: string) => path.replace(/[^A-Z]/g, '');

test('closed it takes all of its rail, open it is a bundle at its fixed end', () => {
  const end = (open: number, folds: boolean) => points(clothPath(RIGHT, open, folds, METRE)).at(-1)![0];
  assert.deepEqual([end(0, true), end(100, true)], [200, 44]);
  assert.deepEqual([end(0, false), end(100, false)], [200, 24]);
  assert.ok(end(50, true) > 44 && end(50, true) < 200);
  assert.equal(railPath(RIGHT), 'M0 50l200 0');
});

test('it has as many folds however far it is open, deeper when it is open', () => {
  const [closed, half, open] = [0, 50, 100].map((at) => clothPath(RIGHT, at, true, METRE)) as [string, string, string];
  assert.equal(words(half), words(closed));
  assert.equal(words(open), words(closed));
  const depth = (path: string) => Math.max(...points(path).map(([, y]) => Math.abs(y - 50)));
  assert.ok(depth(open) > depth(half) && depth(half) > depth(closed) && depth(closed) > 0);
});

test('two that meet in the middle mirror each other, and one beside an upright wall hangs along it', () => {
  const [left, right] = [RIGHT, LEFT].map((line) => points(clothPath(line, 30, true, METRE))) as [ReturnType<typeof points>, ReturnType<typeof points>];
  assert.equal(left.length, right.length);
  // both are rounded to a tenth
  left.forEach(([x, y], i) => assert.ok(Math.abs(400 - x - right[i]![0]) < 0.11 && y === right[i]![1], `point ${i}`));
  const [x, y] = points(clothPath(DOWN, 0, true, METRE)).at(-1)!;
  assert.ok(Math.abs(x - 50) < 5);
  assert.equal(y, 200);
});

test('a blind is a straight band, and a very short curtain still has folds', () => {
  assert.equal(clothPath(RIGHT, 0, false, METRE), 'M0 50L200 50');
  assert.equal(words(clothPath([0, 0, 10, 0], 0, true, METRE)), 'MCCCC');
});
