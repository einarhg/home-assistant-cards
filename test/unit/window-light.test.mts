import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lightGrid, segments } from '../../src/features/floorplan/light-grid.ts';
import { behindCloths, lampReach, paintLight } from '../../src/features/floorplan/lightmap.ts';

test('a window passes lamplight only as far as it reaches on an outdoor floor', () => {
  const room = { outdoor: false, windowless: false, outline: [[0, 0], [160, 0], [160, 160], [0, 160]] } as const;
  const balcony = { outdoor: true, windowless: false, outline: [[0, 160], [160, 160], [160, 320], [0, 320]] } as const;
  const outside = (floor: boolean, glass: boolean, closed = false) => {
    const grid = lightGrid({
      view: { x: 0, y: 0, w: 160, h: 320 }, cell: 8, unitsPerMetre: 80, rooms: floor ? [room, balcony] : [room],
      walls: [[[0, 160], [40, 160]], [[120, 160], [160, 160]]], windows: glass ? [[[40, 160], [120, 160]]] : [],
      posts: [], doorways: [], railing: [],
    });
    const lamp = { r: 160, line: [[[80, 120], [80, 120]]] } as const;
    const cloths = closed ? segments([[[40, 150], [120, 150]]], 0) : [];
    const cells = behindCloths(grid, lampReach(grid, 'lamp', lamp), lamp, cloths);
    const pixels = paintLight(grid, [{ cells, r: lamp.r, op: 1, rgb: [255, 100, 0] }], [], new Uint8ClampedArray(grid.w * grid.h * 4));
    return (y: number) => pixels[4 * (Math.floor(y / grid.cell) * grid.w + Math.floor(80 / grid.cell)) + 3]!;
  };
  const open = outside(true, false), window = outside(true, true);
  assert.ok(window(200) > 0 && Math.abs(2 * window(200) - open(200)) <= 1);
  assert.equal(window(300), 0);
  assert.equal(outside(true, true, true)(200), 0);
  assert.equal(outside(false, true)(200), 0);
});
