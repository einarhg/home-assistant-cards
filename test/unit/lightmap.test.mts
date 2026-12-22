// Unit tests for the Home Map's light map (src/cards/floorplan-panel/lightmap.ts), on the flat's real plan.
// The snapshot tests can't see this: the light is a picture. Run with npm test (node --test test/unit/).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS } from '../../src/cards/floorplan-panel/config.ts';
import { CELL, GRID, clearSky, lampReach, lightGrid, paintLight, segments, skyLight, sunlight } from '../../src/cards/floorplan-panel/lightmap.ts';

const rooms = DEFAULTS.rooms;
const g = lightGrid(rooms);
const idx = (id: string) => rooms.findIndex((r) => r.id === id);
const room = (id: string) => rooms[idx(id)]!;
const cellAt = (x: number, y: number) => Math.floor((y - GRID.y) / CELL) * GRID.w + Math.floor((x - GRID.x) / CELL);
/** Sun or moon from compass bearing `az` (0 north, 90 east), `el` degrees up, strength k. */
const sky = (az: number, el: number, k = 0.5) => ({ sx: Math.sin((az * Math.PI) / 180), sy: -Math.cos((az * Math.PI) / 180), el, k });
/** How many cells of each room the light reaches: { kitchen: 12, ... }, rooms with none left out. */
function litCells(a: Float32Array, min = 0.02) {
  const out: Record<string, number> = {};
  for (let k = 0; k < a.length; k++) if (a[k]! > min && g.room[k]! >= 0) out[rooms[g.room[k]!]!.id] = (out[rooms[g.room[k]!]!.id] || 0) + 1;
  return out;
}
/** Paints one lamp of a room at full strength; returns the RGBA pixels. */
function paintLamp(roomId: string, name: string) {
  const f = room(roomId).fixtures.find((x) => x.name === name);
  assert.ok(f && f.r != null);
  const cells = lampReach(g, `test:${roomId}:${name}`, { ...f, r: f.r });
  return { f, px: paintLight(g, [{ cells, r: f.r, op: 1, rgb: [255, 200, 100] }], null, new Uint8ClampedArray(GRID.w * GRID.h * 4)) };
}

test('the grid is worked out once per rooms list, and every room has floor', () => {
  assert.equal(lightGrid(rooms), g);
  for (const r of rooms) assert.ok(g.room.some((n) => n === idx(r.id)), `${r.id} has no cells`);
  assert.ok(g.room.some((n) => n === -1), 'cells outside the flat belong to no room');
});

test('wall paths may separate coordinates with commas, as the profile check allows', () => {
  const walls = segments('M0 10H50V-20', 5);
  assert.equal(walls.length, 2);
  assert.deepEqual(segments('M0,10 H50 V-20', 5), walls);
  assert.deepEqual(segments('M 0, 10H50V-20', 5), walls);
});

test('moonlight from the west does not leak through the kitchen window past the wall below it', () => {
  // the bug fixed in ea5b4e3: walls beyond the opening were not checked, so 63 kitchen cells were lit
  const lit = litCells(sunlight(g, sky(260, 15)));
  assert.equal(lit.kitchen, undefined, `kitchen cells lit: ${lit.kitchen}`);
  assert.ok((lit.living ?? 0) > 0 && (lit.balcony ?? 0) > 0, 'the light still comes in where it should');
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
  const low = litCells(sunlight(g, sky(180, 8))).living ?? 0;
  const high = litCells(sunlight(g, sky(180, 50))).living ?? 0;
  assert.ok(low > high, `low ${low}, high ${high}`);
});

test('a weaker sun gives less light', () => {
  const max = (a: Float32Array) => a.reduce((m, v) => Math.max(m, v), 0);
  assert.ok(max(sunlight(g, sky(180, 20, 0.2))) < max(sunlight(g, sky(180, 20, 0.6))));
});

test('a lamp lights its own spot in its own colour', () => {
  const { f, px } = paintLamp('bathroom', 'Ceiling');
  const k = cellAt(f.x, f.y);
  assert.deepEqual([...px.slice(k * 4, k * 4 + 3)], [255, 200, 100]);
  assert.ok(px[k * 4 + 3]! > 150, `alpha ${px[k * 4 + 3]}`);
});

test('lamp light stops at walls: the bathroom light only spills into the hallway through the door', () => {
  const { px } = paintLamp('bathroom', 'Ceiling');
  const lit = new Set();
  for (let k = 0; k < GRID.w * GRID.h; k++) if (px[k * 4 + 3]! > 0 && g.room[k]! >= 0) lit.add(rooms[g.room[k]!]!.id);
  assert.deepEqual([...lit].sort(), ['bathroom', 'hallway']);
});

// The sky: what drawSun reads from sun.sun, the weather and HA's location (Reykjavik).
const HERE = { lat: 64.1, lon: -21.9 };
const FULL_MOON_UP = Date.UTC(2026, 11, 24, 2); // the moon 53° up in the south, full
const NEW_MOON_DOWN = Date.UTC(2027, 0, 8, 0); // the moon 47° below the horizon

test('the weather dims the light from clear to rain or snow', () => {
  const cases = { sunny: 1, 'clear-night': 1, partlycloudy: 0.55, cloudy: 0.12, fog: 0.12, rainy: 0.08, snowy: 0.08, pouring: 0.08, 'lightning-rainy': 0.08, windy: 0.35, unknown: 0.35, '': 0.35 };
  for (const [w, k] of Object.entries(cases)) assert.equal(clearSky(w), k, w);
  assert.equal(clearSky(undefined), 0.35);
});

test('the sun is warm low down and nearly white higher up, stronger when it is clear', () => {
  const low = skyLight({ azimuth: 180, elevation: 3, weather: 'sunny', now: 0, ...HERE });
  const high = skyLight({ azimuth: 180, elevation: 20, weather: 'sunny', now: 0, ...HERE });
  const cloudy = skyLight({ azimuth: 180, elevation: 20, weather: 'cloudy', now: 0, ...HERE });
  assert.ok(low && high && cloudy);
  assert.deepEqual(low.rgb, [255, 199, 125]);
  assert.deepEqual(high.rgb, [255, 241, 207]);
  assert.equal(low.sun.k, 0.25);
  assert.equal(high.sun.k, 0.5);
  assert.ok(cloudy.sun.k < high.sun.k);
  assert.ok(Math.abs(high.sun.sx) < 1e-9 && high.sun.sy === 1, 'a sun in the south shines from the bottom of the plan');
});

test('twilight, a faint sun in the rain and a moon below the horizon give no light', () => {
  assert.equal(skyLight({ azimuth: 180, elevation: -3, weather: 'clear-night', now: FULL_MOON_UP, ...HERE }), null);
  assert.equal(skyLight({ azimuth: 180, elevation: 0.3, weather: 'rainy', now: 0, ...HERE }), null);
  assert.equal(skyLight({ azimuth: 0, elevation: -20, weather: 'clear-night', now: NEW_MOON_DOWN, ...HERE }), null);
});

test('at night the full moon gives faint blue light from where it is, and none without a location', () => {
  const moon = skyLight({ azimuth: 0, elevation: -20, weather: 'clear-night', now: FULL_MOON_UP, ...HERE });
  assert.ok(moon);
  assert.deepEqual(moon.rgb, [180, 205, 255]);
  assert.ok(moon.sun.k > 0.2 && moon.sun.k <= 0.26, `k ${moon.sun.k}`);
  assert.ok(moon.sun.sy > 0.9, 'the moon is in the south, not where the sun is');
  const lit = litCells(sunlight(g, moon.sun));
  assert.ok((lit.living ?? 0) > 0, 'moonlight comes in through the south windows');
  assert.equal(skyLight({ azimuth: 0, elevation: -20, weather: 'clear-night', now: FULL_MOON_UP, lat: null, lon: null }), null);
});

test('the sky key ignores changes too small to see, so the light is not traced again', () => {
  const at = (azimuth: number, elevation: number) => {
    const light = skyLight({ azimuth, elevation, weather: 'sunny', now: 0, ...HERE });
    assert.ok(light);
    return light.key;
  };
  assert.equal(at(180.1, 20.1), at(180.3, 20.2));
  assert.notEqual(at(180, 20), at(182, 20));
  assert.notEqual(at(180, 20), at(180, 21));
});

test('the outdoor and no_daylight flags, not the room ids, decide how the sun comes in', () => {
  const renamed = rooms.map((r) => ({ ...r, id: `x-${r.id}` }));
  const g2 = lightGrid(renamed);
  for (const az of [90, 200, 260]) assert.deepEqual(sunlight(g2, sky(az, 12)), sunlight(g, sky(az, 12)), `az ${az}`);
  // without outdoor the balcony is treated as a room behind windows: less of it is lit
  const indoors = rooms.map(({ outdoor, ...r }) => r);
  assert.ok((litCells(sunlight(lightGrid(indoors), sky(200, 12))).balcony ?? 0) < (litCells(sunlight(g, sky(200, 12))).balcony ?? 0));
});
