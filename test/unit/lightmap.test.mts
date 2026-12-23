// Unit tests for the light on the plan (src/features/floorplan/), on the example home's floor.
// The snapshot tests can't see this: the light is a picture. Run with npm test (node --test test/unit/).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crossesWall, lightGrid } from '../../src/features/floorplan/light-grid.ts';
import { lampReach, paintLight, sunlight } from '../../src/features/floorplan/lightmap.ts';
import { clearSky, skyLight } from '../../src/features/floorplan/sky-light.ts';
import { geometry } from '../../src/home/plan.ts';
import { exampleHome } from '../example.mts';

const floor = exampleHome().floors[0]!;
const { rooms } = floor;
const g = lightGrid(floor);
const idx = (id: string) => rooms.findIndex((r) => r.id === id);
const room = (id: string) => rooms[idx(id)]!;
const cellAt = (x: number, y: number) => Math.floor((y - g.y) / g.cell) * g.w + Math.floor((x - g.x) / g.cell);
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
  const f = room(roomId).lamps.find((x) => x.name === name);
  assert.ok(f);
  const cells = lampReach(g, `test:${roomId}:${name}`, { x: f.x, y: f.y, r: f.glow });
  return { f, px: paintLight(g, [{ cells, r: f.glow, op: 1, rgb: [255, 200, 100] }], null, new Uint8ClampedArray(g.w * g.h * 4)) };
}

test('the grid is worked out once per floor, and every room has floor', () => {
  assert.equal(lightGrid(floor), g);
  for (const r of rooms) assert.ok(g.room.some((n) => n === idx(r.id)), `${r.id} has no cells`);
  assert.ok(g.room.some((n) => n === -1), 'cells outside the flat belong to no room');
});

test('a slanted wall stops light and the robot’s track like a straight one, and its door lets both through', () => {
  const square = [[0, 0], [400, 0], [400, 400], [0, 400]] as const;
  const slanted = { id: 'attic', view: [0, 0, 400, 400] as const, walls: { outer: [[...square, square[0]]], inner: [[[0, 400], [400, 0]] as const].map((l) => [...l]) }, rooms: {} };
  const of = (openings: { type: 'gap'; from: readonly [number, number]; to: readonly [number, number] }[]) => ({ ...geometry({ ...slanted, openings }), cell: 8, unitsPerMetre: 85, rooms: [] });
  const [low, high] = [[150, 150], [250, 250]] as const;
  assert.equal(crossesWall(of([]), low, high), true);
  assert.equal(crossesWall(of([]), [50, 50], [150, 150]), false);
  assert.equal(crossesWall(of([{ type: 'gap', from: [160, 240], to: [240, 160] }]), low, high), false);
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
  for (let k = 0; k < g.w * g.h; k++) if (px[k * 4 + 3]! > 0 && g.room[k]! >= 0) lit.add(rooms[g.room[k]!]!.id);
  assert.deepEqual([...lit].sort(), ['bathroom', 'hallway']);
});

test('a strip lights the floor along all of it, and no wall lets it through', () => {
  const desk = room('office').lamps.find(({ strip }) => strip)!;
  const paint = (key: string, strip: typeof desk.strip) =>
    paintLight(g, [{ cells: lampReach(g, key, { x: desk.x, y: desk.y, r: desk.glow, strip }), r: desk.glow, op: 1, rgb: [255, 200, 100] }], null, new Uint8ClampedArray(g.w * g.h * 4));
  const px = paint('test:strip', desk.strip);
  const beside = (y: number) => px[cellAt(desk.strip![0]![0] - 40, y) * 4 + 3]!;
  const [from, to] = [desk.strip![0]![1], desk.strip![1]![1]];
  const middle = beside((from + to) / 2);
  assert.ok(middle > 80, `alpha ${middle}`);
  for (const y of [from, to]) assert.ok(Math.abs(beside(y) - middle) < 5, `${beside(y)} at ${y}, ${middle} in the middle`);
  assert.ok(beside(to + 80) < middle / 2, 'past its end it fades');
  const lit = new Set<string>();
  for (let k = 0; k < g.w * g.h; k++) if (px[k * 4 + 3]! > 0 && g.room[k]! >= 0) lit.add(rooms[g.room[k]!]!.id);
  assert.ok(lit.has('office') && !lit.has('bedroom'), 'the bedroom is behind the wall it is on');
  // Round a corner, and as short as can be.
  const bent = paint('test:bent', [[640, 700], [640, 760], [880, 760]]);
  for (const [x, y] of [[656, 700], [656, 744], [880, 744]] as const) assert.ok(bent[cellAt(x, y) * 4 + 3]! > 150, `dark at ${x}, ${y}`);
  assert.ok(paint('test:dot', [[760, 600], [760, 600]])[cellAt(760, 600) * 4 + 3]! > 150);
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

test('the settings outdoor and windowless, not the room ids, decide how the sun comes in', () => {
  const renamed = lightGrid({ ...floor, rooms: rooms.map((r) => ({ ...r, id: `x-${r.id}` })) });
  for (const az of [90, 200, 260]) assert.deepEqual(sunlight(renamed, sky(az, 12)), sunlight(g, sky(az, 12)), `az ${az}`);
  // without outdoor the balcony is treated as a room behind windows: less of it is lit
  const indoors = lightGrid({ ...floor, rooms: rooms.map((r) => ({ ...r, outdoor: false })) });
  assert.ok((litCells(sunlight(indoors, sky(200, 12))).balcony ?? 0) < (litCells(sunlight(g, sky(200, 12))).balcony ?? 0));
});

test('the plan’s north turns the light with it', () => {
  const at = (north: number) => skyLight({ azimuth: 90, elevation: 20, weather: 'sunny', now: 0, north, ...HERE })!.sun;
  assert.ok(at(0).sx > 0.99, 'the sun in the east shines from the right');
  assert.ok(at(90).sy > 0.99, 'and from the bottom when north is to the right');
});
