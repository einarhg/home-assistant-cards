// Unit tests for the light on the plan (src/features/floorplan/), on the example home's floor.
// The snapshot tests can't see this: the light is a picture. Run with npm test (node --test test/unit/).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bulbRgb, bulbStates, lampState } from '../../src/devices/light/lamps.ts';
import { WARM_RGB } from '../../src/devices/light/lights.ts';
import { hanging } from '../../src/features/floorplan/curtain.ts';
import { centre, crossesWall, lightGrid, segments } from '../../src/features/floorplan/light-grid.ts';
import { lampPath, lampShapes } from '../../src/features/floorplan/lamp-shape.ts';
import { daylight } from '../../src/features/floorplan/daylight.ts';
import { lampReach, paintLight } from '../../src/features/floorplan/lightmap.ts';
import type { LampShape } from '../../src/features/floorplan/lightmap.ts';
import { clearSky, skyLight } from '../../src/features/floorplan/sky-light.ts';
import { sunlight } from '../../src/features/floorplan/sunlight.ts';
import { geometry } from '../../src/home/plan.ts';
import type { Point } from '../../src/home/plan.ts';
import { exampleHome } from '../example.mts';

const floor = exampleHome().floors[0]!;
const { rooms } = floor;
const g = lightGrid(floor);
const idx = (id: string) => rooms.findIndex((r) => r.id === id);
const room = (id: string) => rooms[idx(id)]!;
const cellAt = (x: number, y: number) => Math.floor((y - g.y) / g.cell) * g.w + Math.floor((x - g.x) / g.cell);
/** Sun or moon from compass bearing `az` (0 north, 90 east), `el` degrees up, strength k. */
const sky = (az: number, el: number, k = 0.5) => ({ sx: Math.sin((az * Math.PI) / 180), sy: -Math.cos((az * Math.PI) / 180), el, k });
/** How many cells of each room the light reaches: { kitchen: 12, ... }, rooms with none left out. `RAYS`: without what the walls throw around. */
const RAYS = 0.15;
function litCells(a: Float32Array, min = 0.02) {
  const out: Record<string, number> = {};
  for (let k = 0; k < a.length; k++) if (a[k]! > min && g.room[k]! >= 0) out[rooms[g.room[k]!]!.id] = (out[rooms[g.room[k]!]!.id] || 0) + 1;
  return out;
}
/** Paints what a lamp shines from at full strength; returns the RGBA pixels. */
const paint = (key: string, shapes: LampShape[]) =>
  paintLight(g, shapes.map((shape, n) => ({ cells: lampReach(g, `test:${key}:${n}`, shape), r: shape.r, op: 1, rgb: [255, 200, 100] })), [], new Uint8ClampedArray(g.w * g.h * 4));
function paintLamp(roomId: string, name: string) {
  const f = room(roomId).lamps.find((x) => x.name === name);
  assert.ok(f);
  return { f, px: paint(`${roomId}:${name}`, lampShapes(f)) };
}
const litRooms = (px: Uint8ClampedArray) => {
  const lit = new Set<string>();
  for (let k = 0; k < g.w * g.h; k++) if (px[k * 4 + 3]! > 0 && g.room[k]! >= 0) lit.add(rooms[g.room[k]!]!.id);
  return [...lit].sort();
};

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
  const lit = litCells(sunlight(g, sky(260, 15)), RAYS);
  assert.equal(lit.kitchen, undefined, `kitchen cells lit: ${lit.kitchen}`);
  assert.ok((lit.living ?? 0) > 0 && (lit.balcony ?? 0) > 0, 'the light still comes in where it should');
});

test('a high sun does not leak past that wall either, onto floor that is further from it than the sun reaches in', () => {
  for (const el of [42, 50]) {
    const lit = litCells(sunlight(g, sky(260, el)), RAYS);
    assert.equal(lit.kitchen, undefined, `${el}° up, kitchen cells lit: ${lit.kitchen}`);
    assert.ok((lit.living ?? 0) > 0 && (lit.balcony ?? 0) > 0, 'the light still comes in where it should');
  }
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
  assert.deepEqual(litRooms(px), ['bathroom', 'hallway']);
});

test('a strip lights the floor along all of it, and no wall lets it through', () => {
  const { f: { strip }, px } = paintLamp('office', 'Desk strip');
  const [[x, from], [, to]] = strip as [Point, Point];
  const beside = (y: number) => px[cellAt(x - 40, y) * 4 + 3]!;
  const middle = beside((from + to) / 2);
  assert.ok(middle > 80, `alpha ${middle}`);
  for (const y of [from, to]) assert.ok(Math.abs(beside(y) - middle) < 5, `${beside(y)} at ${y}, ${middle} in the middle`);
  assert.ok(beside(to + 80) < middle / 2, 'past its end it fades');
  assert.ok(litRooms(px).includes('office') && !litRooms(px).includes('bedroom'), 'the bedroom is behind the wall it is on');
  // Round a corner, and as short as can be.
  const lamp = { x: 0, y: 0, glow: 120 };
  const bent = paint('bent', lampShapes({ ...lamp, strip: [[640, 700], [640, 760], [880, 760]] }));
  for (const [x, y] of [[656, 700], [656, 744], [880, 744]] as const) assert.ok(bent[cellAt(x, y) * 4 + 3]! > 150, `dark at ${x}, ${y}`);
  assert.deepEqual(paint('dot', lampShapes({ ...lamp, strip: [[760, 600], [760, 600]] })), paint('spot', lampShapes({ ...lamp, spots: [[760, 600]] })));
});

test('a lamp in several places shines in each of them, and not from its button', () => {
  const { f, px } = paintLamp('living', 'Globe');
  const alpha = (x: number, y: number) => px[cellAt(x, y) * 4 + 3]!;
  assert.equal(f.spots?.length, 3);
  for (const [x, y] of f.spots!) assert.ok(alpha(x, y) > 150, `dark at ${x}, ${y}`);
  assert.equal(lampPath(f), f.spots!.map(([x, y]) => `M${x} ${y}h0`).join(''));
  const apart = lampShapes({ x: 700, y: 440, glow: 80, spots: [[640, 700], [880, 700]] });
  const two = paint('two', apart);
  assert.deepEqual([[640, 700], [880, 700], [760, 700], [700, 440]].map(([x, y]) => two[cellAt(x!, y!) * 4 + 3]! > 0), [true, true, false, false]);
  assert.deepEqual(lampShapes({ x: 0, y: 0, glow: 0, spots: [[640, 700]] }), []);
});

test('a spotlight shines in a cone towards what it points at, softly, and hardly behind itself', () => {
  const cell = cellAt(760, 600), [x, y] = centre(g, cell % g.w, Math.floor(cell / g.w));
  const lamp = { x: 700, y: 440, glow: 200, beams: [{ at: [x, y], to: [x, y + 40] }] as const };
  const alpha = (px: Uint8ClampedArray, right: number, down: number) => px[cellAt(x + right, y + down) * 4 + 3]!;
  const down = paint('down', lampShapes(lamp)), around = paint('around', lampShapes({ ...lamp, beams: undefined, spots: [[x, y]] }));
  const [ahead, beside, behind] = [alpha(down, 0, 80), alpha(down, 80, 0), alpha(down, 0, -80)];
  assert.ok(ahead > 100, `${ahead} ahead`);
  assert.ok(beside < ahead / 3 && behind < ahead / 3 && behind > 0, `${beside} beside it and ${behind} behind it`);
  assert.ok(ahead > alpha(around, 0, 80), 'its light goes one way, so there it is brighter than that of a bulb that shines all around');
  // Across the cone it fades little by little, the same to both sides.
  const across = [0, 24, 48, 72].map((right) => alpha(down, right, 80));
  assert.ok(across.every((v, n) => !n || (v < across[n - 1]! && v > 0)), String(across));
  assert.ok(Math.abs(alpha(down, -48, 80) - across[2]!) <= 2, `${alpha(down, -48, 80)} on the other side`);
  assert.equal(lampPath(lamp), `M${x} ${y}l0 5`);
});

test('each bulb of a fixture has a cone of its own, and no wall lets one through', () => {
  const { f, px } = paintLamp('living', 'Tri');
  assert.equal(f.beams!.length, f.lights.length);
  assert.deepEqual(lampShapes(f).map(({ line, to }) => ({ at: line[0]![0], to })), f.beams);
  for (const { at, to } of f.beams!) {
    const [x, y] = [0, 1].map((n) => at[n]! + ((to[n]! - at[n]!) * 40) / Math.hypot(to[0] - at[0], to[1] - at[1])) as [number, number];
    assert.ok(px[cellAt(x, y) * 4 + 3]! > 120, `dark towards ${to}`);
  }
  const wall = paint('wall', lampShapes({ x: 0, y: 0, glow: 300, beams: [{ at: [600, 600], to: [700, 600] }] }));
  assert.ok(!litRooms(wall).includes('office'), 'the office is behind the wall that it points at');
});

test('a spotlight goes by its own light when there are as many, and by the whole lamp when not', () => {
  const on = (brightness: number, rgb_color: number[]) => ({ state: 'on', attributes: { brightness, rgb_color } });
  const hass = { states: { 'light.a': on(255, [255, 0, 0]), 'light.b': { state: 'off', attributes: {} }, 'light.c': on(51, [0, 0, 255]) } };
  const beam = { at: [0, 0], to: [0, 9] } as const, lamp = { lights: ['light.a', 'light.b', 'light.c'] };
  const of = (beams: typeof beam[] | undefined) => [0, 1, 2].map((n) => { const { on: lit, pct, rgb } = bulbStates(hass, { ...lamp, beams })(n); return lit && [pct, rgb]; });
  assert.deepEqual(of([beam, beam, beam]), [[100, [255, 0, 0]], false, [20, [0, 0, 255]]]);
  const { pct, rgb } = lampState(hass, lamp);
  for (const beams of [[beam, beam], undefined]) assert.deepEqual(of(beams), [[pct, rgb], [pct, rgb], [pct, rgb]]);
});

test('small bulbs that twinkle light the floor together, without bleaching it', () => {
  const spots = Array.from({ length: 12 }, (_, n): Point => [760 + 30 * Math.sin((n * Math.PI) / 6), 600 + 30 * Math.cos((n * Math.PI) / 6)]);
  const brightest = (twinkle: boolean) => {
    const shapes = lampShapes({ x: 760, y: 600, glow: 120, spots, twinkle });
    const lamps = shapes.map((shape, n) => ({ cells: lampReach(g, `test:tree:${n}`, shape), r: shape.r, op: shape.strength ?? 1, rgb: [255, 255, 255] }));
    return paintLight(g, lamps, [], new Uint8ClampedArray(g.w * g.h * 4))[cellAt(760, 600) * 4 + 3]!;
  };
  assert.ok(brightest(false) > 250, `${brightest(false)} from big ones`);
  assert.ok(brightest(true) > 120 && brightest(true) < 235, `${brightest(true)} from small ones`);
});

test('bulbs take turns in the colours of their lamp, and without them have the one that it says', () => {
  const colours = ['#ffffff', '#ff2a2a'];
  assert.deepEqual([0, 1, 2].map((n) => bulbRgb({ colours }, n, [1, 2, 3])), [[255, 255, 255], [255, 42, 42], [255, 255, 255]]);
  assert.deepEqual(bulbRgb({}, 1, [1, 2, 3]), [1, 2, 3]);
  const plug = { states: { 'switch.tree': { state: 'on', attributes: {} } } };
  const lamp = { lights: ['switch.tree'], colours: ['#ff2a2a'] };
  assert.deepEqual(lampState(plug, lamp).rgb, [255, 42, 42]);
  assert.deepEqual(lampState(plug, { lights: lamp.lights }).rgb, WARM_RGB);
});

test('a string shines along its bulbs, over no gap, and from its button when it can’t be drawn', () => {
  /** Two pieces of 32 along a line, 100 apart. */
  const drawn = (length: number) => ({ getTotalLength: () => length, getPointAtLength: (at: number) => ({ x: at > 32 ? at + 100 : at, y: 5 }) as DOMPoint });
  const lamp = { x: 1, y: 2, glow: 60, string: 'M0 5h32m100 0h32' };
  assert.deepEqual(lampShapes(lamp, drawn(64)), [{ r: 60, line: [[[0, 5], [0, 5]], [[0, 5], [16, 5]], [[16, 5], [32, 5]], [[148, 5], [148, 5]], [[148, 5], [164, 5]]] }]);
  for (const missing of [drawn(0), null]) assert.deepEqual(lampShapes(lamp, missing), [{ r: 60, line: [[[1, 2], [1, 2]]] }]);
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

test('the sun is warm low down and paler higher up, stronger when it is high and when it is clear', () => {
  const low = skyLight({ azimuth: 180, elevation: 3, weather: 'sunny', now: 0, ...HERE });
  const high = skyLight({ azimuth: 180, elevation: 20, weather: 'sunny', now: 0, ...HERE });
  const cloudy = skyLight({ azimuth: 180, elevation: 20, weather: 'cloudy', now: 0, ...HERE });
  assert.ok(low && high && cloudy);
  assert.deepEqual(low.rgb, [255, 199, 125]);
  assert.deepEqual(high.rgb, [255, 226, 168]);
  assert.equal(low.sun.k, 0.25);
  assert.ok(high.sun.k > 0.6 && high.sun.k < 1);
  assert.ok(cloudy.sun.k < high.sun.k);
  assert.deepEqual([low.sun.sharp, high.sun.sharp], [false, true]);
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
  const sunny = (grid: typeof g) => litCells(sunlight(grid, sky(200, 12)), 0.3).balcony ?? 0;
  assert.ok(sunny(indoors) < 0.9 * sunny(g), 'in the rays');
});

test('the light of the sky is brightest at the windows, and gets around walls into every room', () => {
  const day = daylight(g);
  const of = (id: string) => [...day].filter((_, k) => g.room[k] === idx(id));
  const mean = (id: string) => of(id).reduce((sum, v) => sum + v, 0) / of(id).length;
  assert.ok(day.every((v) => v >= 0 && v <= 1));
  assert.ok(Math.max(...of('living')) > 0.8, 'at a window');
  assert.ok(Math.min(...of('living')) < 0.75 * Math.max(...of('living')), 'weaker further in');
  for (const { id, outdoor, windowless } of rooms) {
    if (outdoor || windowless) assert.equal(Math.max(...of(id)), 0, id);
    else assert.ok(mean(id) > 0.1, `${id} ${mean(id)}`);
  }
  // A home without windows on its plan stays as it was
  const none = lightGrid({ ...floor, windows: [], railing: [], rooms: rooms.filter(({ outdoor }) => !outdoor) });
  assert.equal(Math.max(...daylight(none)), 0);
});

/** Two rooms side by side with an open door between them. The left one has a window in the south, 1.9 m wide, and a balcony outside it if that is wanted. */
function twoRooms(balcony?: { roofed?: boolean; railingHeight?: number }, furniture: typeof floor.furniture = []) {
  const [left, right, out] = [[[0, 0], [600, 0], [600, 600], [0, 600]], [[600, 0], [1000, 0], [1000, 600], [600, 600]], [[0, 600], [600, 600], [600, 760], [0, 760]]] as const;
  const set = {
    id: 'one', view: [0, 0, 1000, 760] as const, rooms: {},
    walls: { outer: [[[0, 0], [1000, 0], [1000, 600], [0, 600], [0, 0]]], inner: [[[600, 0], [600, 600]]], ...(balcony && { railing: [[[0, 600], [0, 760], [600, 760], [600, 600]]] }) },
    openings: [{ type: 'window', from: [220, 600], to: [380, 600] }, { type: 'gap', from: [600, 260], to: [600, 340] }],
  };
  const rooms = [left, right].map((outline) => ({ outline, windowless: false, outdoor: false }));
  return lightGrid({ ...geometry(set as never), cell: 8, unitsPerMetre: 85, furniture, rooms: [...rooms, ...(balcony ? [{ outline: out, windowless: false, outdoor: true, ...balcony }] : [])] as never });
}
/** What a light gives a place in them. */
const reading = (grid: typeof g, light: Float32Array) => (x: number, y: number) => light[Math.floor(y / 8) * grid.w + Math.floor(x / 8)]!;
function bySky(balcony?: Parameters<typeof twoRooms>[0]) {
  const grid = twoRooms(balcony);
  return reading(grid, daylight(grid));
}

test('the light of the sky fans out from a window: a spot is as light as the piece of sky that it sees', () => {
  const at = bySky(), metre = 85;
  const before = [1, 2, 4, 6].map((metres) => at(300, 600 - metres * metre));
  before.forEach((v, n) => assert.ok(!n || v < 0.85 * before[n - 1]!, `weaker further in: ${before.map((one) => one.toFixed(2)).join()}`));
  // As far from the middle of the window, but beside it, where the window is a narrow slit
  assert.ok(at(300 - 2 * metre, 600 - 0.3 * metre) < 0.7 * at(300, 600 - 2 * metre), 'beside the window');
  assert.ok(Math.abs(at(200, 400) - at(400, 400)) < 0.03, 'the same on both sides');
});

test('through an open doorway a spot sees the sky too, and beside the doorway only what the walls throw back', () => {
  const at = bySky();
  // From the window through the door goes up to the right: that way there is light, and none lies as deep in the room to the other side
  const [seen, beside] = [at(690, 220), at(690, 480)];
  assert.ok(seen > beside + 0.01 && beside > 0.02, `${seen} and ${beside}`);
});

test('the roof of a balcony takes light from the room behind it, and an open balcony none', () => {
  const [none, open, roofed] = [bySky(), bySky({}), bySky({ roofed: true })].map((at) => at(300, 510)) as [number, number, number];
  assert.ok(Math.abs(open - none) < 0.02, `${open} behind an open one, ${none} without`);
  assert.ok(roofed < 0.8 * open && roofed > 0.2, `${roofed} below a roof`);
});

test('a low sun passes over the floor behind a railing, and the wall at the back throws it down in front of it', () => {
  const grid = twoRooms({ roofed: true, railingHeight: 1.1 }), at = (az: number, el: number, cloths: ReturnType<typeof segments> = []) => reading(grid, sunlight(grid, sky(az, el, 1), cloths));
  const low = at(180, 6);
  assert.ok(low(300, 30) > 0.25, `${low(300, 30)} in front of the wall`);
  assert.ok(low(300, 400) < 0.25 * low(300, 30), `${low(300, 400)} on the floor below the rays`);
  assert.ok(low(300, 30) > 1.3 * low(300, 150) && low(300, 150) > low(300, 280), 'less of it further from the wall');
  assert.ok(low(560, 30) < 0.5 * low(300, 30), 'only a little beside the piece of wall in the sun');
  assert.ok(at(180, 45)(300, 30) < 0.02, 'a high sun doesn’t get that far');
  assert.equal(Math.max(...sunlight(grid, sky(0, 6, 1))), 0, 'no window faces a sun in the north');
  const closed = at(180, 6, segments([hanging([200, 580, 200, 0], 0, true)], 0));
  assert.ok(closed(300, 30) < 0.02, `${closed(300, 30)} with the curtain closed`);
  // Of the two sides of the wall between the rooms, the sun is on one. The other room gets only what comes through the door
  const west = at(150, 6);
  assert.ok(west(30, 250) > 4 * west(620, 480), `${west(30, 250)} in front of the lit side, ${west(620, 480)} behind another wall`);
  // The wall lights the whole room a little, evenly, and the next one less
  const [corner, next] = [low(30, 560), low(900, 560)];
  assert.ok(corner > 0.02 && corner < 0.4 * low(300, 30) && next > 0 && next < 0.9 * corner, `${corner} in a far corner, ${next} in the next room`);
});

test('a closet stops the sun, the sky and a lamp, and throws light back from its sunny side', () => {
  // In the way of the sun from the window, turned a quarter: 100 wide and 200 deep on the plan
  const closet = { symbol: 'wardrobe', at: [300, 330], size: [200, 100], turn: 90 } as const, balcony = { roofed: true, railingHeight: 1.1 };
  const [empty, full] = [twoRooms(balcony), twoRooms(balcony, [closet])], low = twoRooms(balcony, [{ ...closet, symbol: 'cabinet' }]);
  const all = (grid: typeof g) => ({
    sun: reading(grid, sunlight(grid, sky(180, 6, 1))), sky: reading(grid, daylight(grid)),
    lamp: reading(grid, Float32Array.from(paintLight(grid, [{ cells: lampReach(grid, 'one', { r: 400, line: [[[300, 500], [300, 500]]] }), r: 400, op: 1, rgb: [255, 255, 255] }], [],
      new Uint8ClampedArray(grid.w * grid.h * 4)).filter((_, n) => n % 4 === 3), (v) => v / 255)),
  });
  const [before, after] = [all(empty), all(full)];
  // Of the light of the sky most comes from the walls by then, and gets around it
  for (const [light, left] of [['sun', 0.8], ['sky', 0.93], ['lamp', 0.8]] as const) assert.ok(after[light](300, 200) < left * before[light](300, 200), `${light} behind it: ${after[light](300, 200)}, not ${before[light](300, 200)}`);
  assert.ok(after.sun(300, 450) > 2 * before.sun(300, 450), `${after.sun(300, 450)} in front of its sunny side`);
  assert.ok(after.sky(300, 330) < 0.85 * before.sky(300, 330), `${after.sky(300, 330)}, not ${before.sky(300, 330)}: no light of the window on top of it`);
  assert.ok(after.lamp(300, 340) > 0.9 * before.lamp(300, 340), 'a lamp shines on top of it');
  assert.deepEqual(sunlight(low, sky(180, 6, 1)), sunlight(empty, sky(180, 6, 1)), 'low furniture changes nothing');
  assert.equal(crossesWall({ ...floor, furniture: [closet] }, [300, 60], [300, 340]), crossesWall(floor, [300, 60], [300, 340]), 'it is no wall for the robot’s track');
});

test('a slanted edge of the sun has no steps: its cells are partly in the sun', () => {
  const slant = 12, grid = twoRooms(), at = reading(grid, sunlight(grid, { ...sky(180 + slant, 30, 1), sharp: true }));
  // Down the rows, where the light on the way from the shade into the sun is half of what it is there, in cells from the left
  const rows = Array.from({ length: 24 }, (_, n) => 340 + 8 * n), edge = rows.map((y) => {
    const row = Array.from({ length: 74 }, (_, i) => at(i * 8 + 4, y)), half = Math.max(...row) / 2, i = row.findLastIndex((v) => v > half);
    return i + (row[i]! - half) / (row[i]! - row[i + 1]!);
  });
  // How far each is off the straight line that the ray draws
  const off = edge.map((x, n) => x + n * Math.tan((slant * Math.PI) / 180)), middle = off.reduce((sum, v) => sum + v, 0) / off.length;
  const most = Math.max(...off.map((v) => Math.abs(v - middle)));
  assert.ok(most < 0.2, `${most.toFixed(2)} of a cell off a straight edge`);
});

test('daylight adds to the lamps like light does, and more of it is brighter', () => {
  const a = daylight(g), k = a.indexOf(Math.max(...a));
  const at = (much: number) => paintLight(g, [], [{ a, rgb: [255, 255, 255], much }], new Uint8ClampedArray(g.w * g.h * 4))[k * 4 + 3]!;
  assert.equal(at(0), 0);
  assert.ok(at(0.5) > at(0.2));
});

test('the plan’s north turns the light with it', () => {
  const at = (north: number) => skyLight({ azimuth: 90, elevation: 20, weather: 'sunny', now: 0, north, ...HERE })!.sun;
  assert.ok(at(0).sx > 0.99, 'the sun in the east shines from the right');
  assert.ok(at(90).sy > 0.99, 'and from the bottom when north is to the right');
});

test('a high sun draws the posts of a window on the floor, and a low one is too soft for them', () => {
  const square = [[0, 0], [600, 0], [600, 400], [0, 400]] as const;
  const of = (posts?: (readonly [number, number])[]) => {
    const window = { type: 'window' as const, from: [100, 400] as const, to: [500, 400] as const, ...(posts && { posts: posts.map((post) => [...post] as [number, number]) }) };
    const set = { id: 'one', view: [0, 0, 600, 400] as const, walls: { outer: [[...square, square[0]]] }, openings: [window], rooms: {} };
    const room = { outline: square, windowless: false, outdoor: false };
    return lightGrid({ ...geometry(set as never), cell: 8, unitsPerMetre: 85, rooms: [room] });
  };
  const [plain, divided] = [of(), of([[300, 400]])];
  /** The sun in the south, on a row of spots one metre from the window: behind its middle, and beside that. */
  const at = (grid: typeof plain, height: number) => {
    const light = sunlight(grid, skyLight({ azimuth: 180, elevation: height, weather: 'sunny', now: 0, ...HERE })!.sun), row = Math.floor((400 - 85) / 8) * grid.w;
    return [light[row + Math.floor(300 / 8)]!, light[row + Math.floor(220 / 8)]!] as const;
  };
  const [middle, beside] = at(divided, 45);
  assert.ok(middle < 0.8 * beside, `${middle} behind the post, ${beside} beside it`);
  const [open, same] = at(plain, 45);
  assert.ok(Math.abs(open - same) < 0.02, 'no post, no shadow');
  assert.deepEqual(at(divided, 10), at(plain, 10));
});

/** A kitchen with a window and a door to a balcony south of it, 200 units deep. */
function byBalcony(more: { roofed?: boolean; railingHeight?: number } = {}) {
  const kitchen = [[0, 0], [600, 0], [600, 400], [0, 400]] as const, balcony = [[0, 400], [600, 400], [600, 600], [0, 600]] as const;
  const set = {
    id: 'one', view: [0, 0, 600, 600] as const, rooms: {},
    walls: { outer: [[[0, 400], [0, 0], [600, 0], [600, 400]]], inner: [[[0, 400], [600, 400]]], railing: [[[0, 400], [0, 600], [600, 600], [600, 400]]] },
    openings: [{ type: 'window', from: [80, 400], to: [240, 400] }, { type: 'door', from: [340, 400], to: [420, 400] }],
  };
  const rooms = [{ outline: kitchen, windowless: false, outdoor: false }, { outline: balcony, windowless: false, outdoor: true, ...more }];
  const grid = lightGrid({ ...geometry(set as never), cell: 8, unitsPerMetre: 85, rooms });
  /** Between how many metres north of a line there is sun at noon: of the wall, or of the railing on the balcony. */
  return (height: number, x: number, line: 400 | 600) => {
    const light = sunlight(grid, { ...sky(180, height, 1), sharp: true });
    const lit = Array.from({ length: line / 8 }, (_, j) => j).filter((j) => (j + 0.5) * 8 > line - (line === 600 ? 200 : 400) && light[j * grid.w + Math.floor(x / 8)]! > 0.4);
    const metres = lit.map((j) => (line - (j + 0.5) * 8) / 85);
    return { near: Math.min(...metres), far: Math.max(...metres) };
  };
}

test('the sun comes in through a balcony door from the threshold on, and as far as through the window beside it', () => {
  const lit = byBalcony();
  for (const height of [20, 35, 49]) {
    const [window, door] = [lit(height, 160, 400), lit(height, 380, 400)];
    assert.ok(Math.abs(window.far - door.far) <= 0.19, `${height}°: ${window.far} and ${door.far} m in`);
    assert.ok(door.near < 0.15 && window.near > door.near + 0.09, `${height}°: from ${window.near} and ${door.near} m`);
  }
});

test('a balcony has sun over its railing and under its roof, and so have the rooms behind it', () => {
  const [open, roofed, both] = [byBalcony(), byBalcony({ roofed: true }), byBalcony({ roofed: true, railingHeight: 1.1 })];
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.25, `${a}, not ${b}`);
  // Without either the sun is on all of it
  near(open(55, 300, 600).near, 0);
  near(open(55, 300, 600).far, 200 / 85);
  // At 55° it gets 2.5 / tan 55° = 1.75 m in below the edge of the roof, and 0.77 m of that lie behind the railing
  near(roofed(55, 300, 600).far, 1.75);
  near(both(55, 300, 600).near, 0.77);
  // The wall is 2.35 m behind the edge: a sun this high doesn't get in, and one of 30° gets 4.33 m from the edge
  assert.equal(roofed(55, 380, 400).far, -Infinity);
  assert.ok(open(55, 380, 400).far > 1);
  near(roofed(30, 380, 400).far, 4.33 - 200 / 85);
  // One of 20° is over the railing only 3.02 m in
  near(both(20, 380, 400).near, 3.02 - 200 / 85);
});

test('no light gets through a curtain: not the sun, and the room is darker the more of its window is covered', () => {
  const square = [[0, 0], [600, 0], [600, 400], [0, 400]] as const;
  const set = { id: 'one', view: [0, 0, 600, 400] as const, walls: { outer: [[...square, square[0]]] }, openings: [{ type: 'window', from: [100, 400], to: [500, 400] }], rooms: {} };
  const grid = lightGrid({ ...geometry(set as never), cell: 8, unitsPerMetre: 85, rooms: [{ outline: square, windowless: false, outdoor: false }] });
  /** One curtain from the left end of the window, so far open. */
  const at = (open: number | undefined) => {
    const cloths = open === undefined ? [] : segments([hanging([100, 380, 400, 0], open, true)], 0);
    const sun = sunlight(grid, { ...sky(180, 45, 1), sharp: true }, cloths), day = daylight(grid, cloths), row = Math.floor(300 / 8) * grid.w;
    return { left: sun[row + Math.floor(180 / 8)]!, right: sun[row + Math.floor(460 / 8)]!, room: day[Math.floor(200 / 8) * grid.w + Math.floor(300 / 8)]!,
      behind: day[row + Math.floor(180 / 8)]!, gap: day[row + Math.floor(420 / 8)]! };
  };
  const [none, open, half, closed] = [undefined, 100, 50, 0].map(at) as [ReturnType<typeof at>, ReturnType<typeof at>, ReturnType<typeof at>, ReturnType<typeof at>];
  assert.ok(none.left > 0.5 && none.right > 0.5);
  assert.ok(open.right > 0.5, 'open, it only takes its own place');
  assert.ok(half.left < 0.05 && half.right > 0.5, 'half open, the sun comes in through the gap');
  assert.ok(closed.left < 0.02 && closed.right < 0.02, 'closed, no sun');
  assert.ok(half.behind < 0.8 * half.gap, `the light of the sky comes through the gap too: ${half.behind} and ${half.gap}`);
  assert.ok(none.room > half.room && half.room > closed.room, `${none.room}, ${half.room}, ${closed.room}`);
});
