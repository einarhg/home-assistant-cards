import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inside } from '../../src/home/plan.ts';
import type { Point } from '../../src/home/plan.ts';
import { precipitation } from '../../src/features/floorplan/precipitation.ts';

/** Where everything starts and how it ends, read from the HTML. */
const falling = (html: string) => [...html.matchAll(/class="(\w+)" style="left:calc\(var\(--k\)\*(.+?)px\);top:calc\(var\(--k\)\*(.+?)px\);height:calc\(var\(--k\)\*(.+?)px\);--way:calc\(var\(--k\)\*(.+?)px\);animation-duration:(.+?)s;/g)]
  .map(([, look, ...numbers]) => {
    const [x, from, size, way, seconds] = numbers.map(Number) as [number, number, number, number, number];
    return { look, x, from, to: from + way + size, speed: way / seconds };
  });

/** A terrace around the corner of a home: wide below, and only its right half goes up beside the wall. */
const CORNER: Point[] = [[0, 100], [200, 100], [200, 0], [400, 0], [400, 200], [0, 200]];

test('snow and rain stay in a room of any shape, and fall from its edge to the one below', () => {
  const all = falling(precipitation([[0, 0], [400, 200]], CORNER));
  assert.ok(all.length > 30, `${all.length} fall`);
  assert.deepEqual([...new Set(all.map(({ look }) => look))], ['sn', 'rn']);
  for (const { x, from, to } of all) {
    assert.ok(inside([x, from + 1], CORNER) && inside([x, to - 1], CORNER), `from ${from} to ${to} at ${x}`);
    if (Math.abs(x - 200) > 1) assert.deepEqual([from, Math.round(to / 2) * 2], [x < 200 ? 100 : 0, 200]);
  }
});

test('it falls only in the part of the room that is under the sky, as fast on a short way as on a long one', () => {
  const all = falling(precipitation([[400, 150], [250, 20]], CORNER)); // corners in any order: a turned plan has them so
  assert.ok(all.length > 30);
  for (const { look, x, from, to, speed } of all) {
    assert.ok(x >= 250 && x <= 400 && from === 20 && Math.abs(to - 150) <= 1, `from ${from} to ${to} at ${x}`);
    assert.ok(look === 'sn' ? speed > 27 && speed < 52 : speed > 160 && speed < 320, `${look} at ${speed}`);
  }
});

test('the spots stay the same between redraws', () => {
  const draw = () => precipitation([[0, 0], [400, 200]], CORNER);
  assert.equal(draw(), draw());
});
