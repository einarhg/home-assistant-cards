// Unit tests for the Home Map's light map (src/cards/floorplan-panel/lightmap.js), on the flat's real plan.
// The snapshot tests can't see this: the light is a picture. Run with npm test (node --test test/unit/).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS } from '../../src/cards/floorplan-panel/config.js';
import { CELL, GRID, lampReach, lightGrid, paintLight, sunlight } from '../../src/cards/floorplan-panel/lightmap.js';

const rooms = DEFAULTS.rooms;
const g = lightGrid(rooms);
const idx = (id) => rooms.findIndex((r) => r.id === id);
const room = (id) => rooms[idx(id)];
const cellAt = (x, y) => Math.floor((y - GRID.y) / CELL) * GRID.w + Math.floor((x - GRID.x) / CELL);
/** Sun or moon from compass bearing `az` (0 north, 90 east), `el` degrees up, strength k. */
const sky = (az, el, k = 0.5) => ({ sx: Math.sin((az * Math.PI) / 180), sy: -Math.cos((az * Math.PI) / 180), el, k });
/** How many cells of each room the light reaches: { kitchen: 12, ... }, rooms with none left out. */
function litCells(a, min = 0.02) {
  const out = {};
  for (let k = 0; k < a.length; k++) if (a[k] > min && g.room[k] >= 0) out[rooms[g.room[k]].id] = (out[rooms[g.room[k]].id] || 0) + 1;
  return out;
}
/** Paints one lamp of a room at full strength; returns the RGBA pixels. */
function paintLamp(roomId, name) {
  const f = room(roomId).fixtures.find((x) => x.name === name);
  const cells = lampReach(g, `test:${roomId}:${name}`, f);
  return { f, px: paintLight(g, [{ cells, r: f.r, op: 1, rgb: [255, 200, 100] }], null, new Uint8ClampedArray(GRID.w * GRID.h * 4)) };
}

test('the grid is worked out once per rooms list, and every room has floor', () => {
  assert.equal(lightGrid(rooms), g);
  for (const r of rooms) assert.ok(g.room.some((n) => n === idx(r.id)), `${r.id} has no cells`);
  assert.ok(g.room.some((n) => n === -1), 'cells outside the flat belong to no room');
});

test('moonlight from the west does not leak through the kitchen window past the wall below it', () => {
  // the bug fixed in ea5b4e3: walls beyond the opening were not checked, so 63 kitchen cells were lit
  const lit = litCells(sunlight(g, sky(260, 15)));
  assert.equal(lit.kitchen, undefined, `kitchen cells lit: ${lit.kitchen}`);
  assert.ok(lit.living > 0 && lit.balcony > 0, 'the light still comes in where it should');
});

test('no window faces north: a sun in the north lights nothing', () => {
  assert.deepEqual(litCells(sunlight(g, sky(0, 15))), {});
});

test('the laundry and the space outside the flat are never lit, from any direction', () => {
  for (let az = 0; az < 360; az += 30) {
    const a = sunlight(g, sky(az, 20));
    for (let k = 0; k < a.length; k++) {
      if (g.room[k] === -1 || g.room[k] === idx('laundry')) assert.equal(a[k], 0, `az ${az}: cell ${k} lit`);
    }
  }
});

test('a low sun reaches deeper into the rooms than a high one', () => {
  const low = litCells(sunlight(g, sky(180, 8))).living;
  const high = litCells(sunlight(g, sky(180, 50))).living;
  assert.ok(low > high, `low ${low}, high ${high}`);
});

test('a weaker sun gives less light', () => {
  const max = (a) => a.reduce((m, v) => Math.max(m, v), 0);
  assert.ok(max(sunlight(g, sky(180, 20, 0.2))) < max(sunlight(g, sky(180, 20, 0.6))));
});

test('a lamp lights its own spot in its own colour', () => {
  const { f, px } = paintLamp('bathroom', 'Ceiling');
  const k = cellAt(f.x, f.y);
  assert.deepEqual([...px.slice(k * 4, k * 4 + 3)], [255, 200, 100]);
  assert.ok(px[k * 4 + 3] > 150, `alpha ${px[k * 4 + 3]}`);
});

test('lamp light stops at walls: the bathroom light only spills into the hallway through the door', () => {
  const { px } = paintLamp('bathroom', 'Ceiling');
  const lit = new Set();
  for (let k = 0; k < GRID.w * GRID.h; k++) if (px[k * 4 + 3] > 0 && g.room[k] >= 0) lit.add(rooms[g.room[k]].id);
  assert.deepEqual([...lit].sort(), ['bathroom', 'hallway']);
});
