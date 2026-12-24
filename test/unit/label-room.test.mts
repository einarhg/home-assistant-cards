import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeRoom } from '../../src/features/floorplan/label-room.ts';
import type { Label } from '../../src/features/floorplan/label-room.ts';

/** A label of 80 × 40, or 60 × 20 with one line. */
const label = (id: string, x: number, y: number, size: Partial<Label> = {}): Label =>
  ({ id, x, y, w: 80, h: 40, short: { w: 60, h: 20 }, letters: 16, ...size });
const button = (id: string, x: number, y: number) => ({ id, x, y, w: 30, h: 30 });

test('labels with room between them stay as they are', () => {
  const { short, smaller, aside } = makeRoom([label('a', 100, 100), label('b', 180, 100)], [button('lock', 300, 100)]);
  assert.deepEqual([short.size, smaller.size, aside.size], [0, 0, 0]);
});

test('of two labels that collide only as many say less as it takes', () => {
  assert.deepEqual([...makeRoom([label('a', 100, 100), label('b', 172, 100)], []).short], ['a']);
  assert.deepEqual([...makeRoom([label('a', 100, 100), label('b', 162, 100)], []).short], ['a', 'b']);
});

test('names that still collide step apart, and only then get smaller', () => {
  const near = makeRoom([label('a', 100, 100), label('b', 110, 110)], []);
  assert.equal(near.smaller.size, 0);
  assert.deepEqual([near.aside.get('a'), near.aside.get('b')], [[0, -6], [0, 6]]);
  // Another one above leaves no room for that.
  const between = makeRoom([label('a', 100, 100), label('b', 110, 110), label('c', 100, 78, { short: { w: 60, h: 20 } })], []);
  assert.ok(between.smaller.size > 0);
  for (const part of between.smaller.values()) assert.ok(part >= 11 / 16 && part < 1, 'still large enough to read');
});

test('a button steps the shortest way off a label, or stays where that would be far or on another', () => {
  const { aside } = makeRoom([label('a', 100, 100)], [button('lock', 105, 70), button('dock', 100, 100)]);
  assert.deepEqual(aside.get('lock'), [0, -7]);
  assert.deepEqual(aside.get('dock'), [0, 37]);
  assert.equal(makeRoom([label('a', 100, 100, { w: 200, h: 120 })], [button('deep', 100, 100)]).aside.size, 0);
});
