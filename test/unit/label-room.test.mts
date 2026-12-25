import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isCramped, makeRoom } from '../../src/features/floorplan/label-room.ts';
import type { Label } from '../../src/features/floorplan/label-room.ts';

/** A label of 80 × 40, or 60 × 20 with one line. */
const label = (id: string, x: number, y: number, size: Partial<Label> = {}): Label =>
  ({ id, x, y, w: 80, h: 40, short: { w: 60, h: 20 }, letters: 16, ...size });
/** The corners of a room, from its upper left one. */
const walls = (x: number, y: number, w: number, h: number) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] as const;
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

test('a label goes into its own room where it fits there, one that says less too, and else stays where it is', () => {
  const { aside, short } = makeRoom([
    label('low', 100, 95, { outline: walls(50, 0, 100, 100) }), label('narrow', 300, 50, { outline: walls(270, 0, 60, 100) }),
  ], []);
  assert.deepEqual([...aside], [['low', [0, -17]]]);
  assert.equal(short.size, 0, 'a label across a wall says as much as before');
});

test('outside a label that is too wide for a strip stands upright, and inside it does not', () => {
  const strip = { outline: walls(0, 0, 50, 300) };
  assert.deepEqual([...makeRoom([label('path', 25, 100, { ...strip, outdoor: true })], []).upright], ['path']);
  assert.equal(makeRoom([label('closet', 25, 100, strip)], []).upright.size, 0);
});

test('one that stands upright lies again when it has to say less, if there is room for that', () => {
  const near = { x: 35, y: 150, outline: walls(0, 0, 70, 300), outdoor: true };
  const alone = makeRoom([label('path', 35, 150, near)], []);
  assert.deepEqual([[...alone.upright], alone.short.size], [['path'], 0]);
  // Upright it is 40 × 80, and lies on the other one. With one line it is 60 × 20.
  const beside = makeRoom([label('path', 35, 150, near), label('b', 90, 190, { short: undefined })], []);
  assert.deepEqual([[...beside.upright], [...beside.short]], [[], ['path']]);
});

test('where a button has nowhere to go, the label on it goes elsewhere in its room', () => {
  const deep = label('a', 100, 100, { w: 160, h: 60, short: undefined, outline: walls(0, 0, 200, 200) });
  const beside = [label('b', 100, 165, { w: 200, h: 68, short: undefined }), label('c', 100, 30, { w: 200, h: 30, short: undefined })];
  const { aside } = makeRoom([{ ...deep, y: 100 }, ...beside.slice(0, 1)], [button('lock', 100, 125)], { left: 0, right: 200 });
  assert.equal(aside.has('lock'), false);
  assert.ok(aside.get('a')![1] <= -19, 'up, off the button');
});

test('a plan is cramped once three names, and a third of them all, are too wide for their rooms', () => {
  const name = (id: string, w: number) => ({ id, x: 50, y: 50, w, h: 20, outline: walls(0, 0, 100, 100) });
  const wide = ['a', 'b', 'c'].map((id) => name(id, 120)), fine = Array.from({ length: 7 }, (_, i) => name(`fine${i}`, 60));
  assert.equal(isCramped([...wide, ...fine.slice(0, 6)]), true);
  assert.equal(isCramped([...wide, ...fine]), false);
  assert.equal(isCramped(wide.slice(1)), false);
});

test('there each name is as large as its room allows: in one line, split, or upright where nothing else can be read', () => {
  const name = (id: string, w: number, outline: Label['outline'], more: Partial<Label> = {}) =>
    label(id, 50, 50, { w, h: 20, short: undefined, letters: 18, split: { w: w / 2, h: 40 }, outline: outline!, ...more });
  const { split, upright, smaller, aside } = makeRoom([
    name('wide', 90, walls(0, 0, 100, 100)), name('split', 150, walls(200, 0, 100, 100)), name('small', 220, walls(400, 0, 100, 100)),
    name('strip', 120, walls(600, 0, 30, 200)), name('path', 40, walls(700, 0, 34, 200), { outdoor: true, split: { w: 40, h: 20 } }),
  ], []);
  assert.deepEqual([[...split], [...upright]], [['split', 'small'], ['strip', 'path']]);
  assert.deepEqual([...smaller.keys()], ['small']);
  assert.ok(smaller.get('small')! > 0.85 && smaller.get('small')! < 0.88);
  assert.deepEqual([aside.has('wide'), aside.has('split')], [false, true]);
});

test('a cramped plan does without its quiet buttons, also when its names cover little of it', () => {
  const buttons = [{ ...button('lock', 200, 200), quiet: true }];
  const name = label('a', 50, 50, { split: { w: 40, h: 40 }, outline: walls(0, 0, 100, 100) });
  assert.deepEqual([...makeRoom([name], buttons, { area: 1e9 }).hidden], ['lock']);
  assert.equal(makeRoom([name], buttons).hidden.size, 0, 'where buttons may not hide');
});
