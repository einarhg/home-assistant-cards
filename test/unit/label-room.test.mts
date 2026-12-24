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

test('once three labels have room for one line only, and a third of them all, every label has one', () => {
  const four = [label('a', 100, 100), label('b', 162, 100), label('c', 100, 200), label('d', 172, 200)];
  assert.deepEqual([...makeRoom([...four, label('e', 100, 300)], []).short].sort(), ['a', 'b', 'c', 'd', 'e']);
  const far = Array.from({ length: 6 }, (_, i) => label(`far${i}`, 100, 300 + 100 * i));
  assert.deepEqual([...makeRoom([...four, ...far], []).short].sort(), ['a', 'b', 'c']);
  assert.equal(makeRoom([label('a', 100, 100, { short: undefined }), label('b', 110, 100, { short: undefined })], []).short.size, 0);
});

test('labels and buttons stay whole at the edges of the screen, and a shorter label nearer to its place', () => {
  const space = { left: 0, right: 300 };
  const { aside } = makeRoom([label('a', 30, 100), label('b', 290, 200), label('c', 150, 200)], [button('lock', 295, 300), button('free', 150, 300)], space);
  assert.deepEqual([aside.get('a'), aside.get('b'), aside.get('c')], [[12, 0], [-32, 0], undefined]);
  assert.deepEqual([aside.get('lock'), aside.get('free')], [[-12, 0], undefined]);
  // Two that collide there: with one line each they need less room, and neither leaves the screen.
  const both = makeRoom([label('a', 30, 100), label('b', 95, 100)], [], space);
  assert.deepEqual([[...both.short], both.aside.get('a'), both.aside.get('b')], [['a', 'b'], [2, 0], undefined]);
});

test('a crowded plan does without its quiet buttons, whoever is where and whatever the labels say', () => {
  const labels = [label('a', 100, 100), label('b', 300, 100, { mark: 10, short: { w: 70, h: 20 } })];
  const buttons = [{ ...button('lock', 200, 200), quiet: true }, button('open', 300, 200)];
  const covered = 2 * 60 * 20 + 2 * 30 * 30;
  assert.deepEqual([...makeRoom(labels, buttons, { area: covered * 4.9 }).hidden], ['lock']);
  assert.equal(makeRoom(labels, buttons, { area: covered * 5.1 }).hidden.size, 0);
  assert.equal(makeRoom(labels, buttons).hidden.size, 0, 'where buttons may not hide');
  // What is hidden is in nobody's way.
  const near = [button('open', 100, 130), { ...button('lock', 100, 128), quiet: true }];
  assert.equal(makeRoom(labels, near, { area: 1000 }).aside.has('open'), true);
  assert.deepEqual(makeRoom([], near, { area: 1000 }).aside.size, 0);
});

test('a button steps the shortest way off a label, or stays where that would be far or on another', () => {
  const { aside } = makeRoom([label('a', 100, 100)], [button('lock', 105, 70), button('dock', 100, 100)]);
  assert.deepEqual(aside.get('lock'), [0, -7]);
  assert.deepEqual(aside.get('dock'), [0, 37]);
  const wide = { w: 200, h: 120 };
  assert.equal(makeRoom([label('a', 100, 100, { ...wide, short: undefined })], [button('deep', 100, 100)]).aside.size, 0);
  // Unless the label can say less.
  const less = makeRoom([label('a', 100, 100, wide)], [button('deep', 100, 100)]);
  assert.deepEqual([[...less.short], less.aside.get('deep')], [['a'], [0, -27]]);
});
