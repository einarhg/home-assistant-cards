// The floor plan that somebody changes by hand: what a finger moves and what goes along, what stays where it was, and the way back.

import assert from 'node:assert/strict';
import test from 'node:test';
import { readSettings } from '../../config/load.mts';
import { SYMBOLS, symbolSvg } from '../../src/features/floorplan/furniture/index.ts';
import { checkPlan } from '../../src/features/floorplan/check.ts';
import type { FormField } from '../../src/features/setup/form.ts';
import type { SetupHass } from '../../src/features/setup/inventory.ts';
import type { PlanPictures } from '../../src/features/setup/plan/mode.ts';
import { PlanForm } from '../../src/features/setup/plan/plan-form.ts';
import { bareSides, fitView, freeSpot, moveWall, postsOf, slide, snap, widen } from '../../src/features/setup/plan/shapes.ts';
import { SYMBOL_NAMES } from '../../src/features/setup/plan/symbols.ts';
import { readHome } from '../../src/home/home.ts';
import { distance, inside } from '../../src/home/plan.ts';
import type { Point } from '../../src/home/plan.ts';
import type { FloorSettings, Settings } from '../../src/home/settings.ts';
import { textOf } from './text-of.mts';

const example = () => structuredClone(readSettings('example')) as Settings;
const PICTURES: PlanPictures = {
  symbols: Object.fromEntries(Object.entries(SYMBOLS).map(([id, { size }]) => [id, { size, draw: (units) => symbolSvg(id, units) }])),
};
const open = (settings = example(), hass: SetupHass = {}) => new PlanForm(settings, hass, PICTURES);
const type = (form: PlanForm, name: string, value: string, checked = false) => form.input({ name, value, checked, dataset: {} } as unknown as FormField);
/** What a finger does: it takes the thing with this key there, or moves it by so much. */
function drag(form: PlanForm, key: string, to: { at?: Point; by?: Point }) {
  const handle = form.handles().find((one) => one.key === key)!;
  assert.ok(handle, `${key} isn’t among ${form.handles().map((one) => one.key).join(', ')}`);
  form.begin(handle);
  const from = form.draft, [dx, dy] = to.by ?? [0, 0], end = to.at ?? [handle.at[0] + dx, handle.at[1] + dy] as const;
  for (const part of [0.3, 0.7, 1]) form.change(handle.moved(from, [handle.at[0] + (end[0] - handle.at[0]) * part, handle.at[1] + (end[1] - handle.at[1]) * part], false));
}
const floorOf = (form: PlanForm, n = 0) => form.settings().plan!.floors[n]!;
const fine = (form: PlanForm) => {
  const { home, problems } = readHome(form.settings());
  assert.deepEqual(problems, []);
  return home!;
};

/** Two rooms side by side, 4 by 4 metres of 100 units, with a wall between them that has a door in it, and a window in the first. */
const twoRooms = (): Settings => ({
  version: 2, rooms: { den: { name: 'Den' }, hall: { name: 'Hall' } },
  devices: [{ id: 'tv', kind: 'tv', entity: 'media_player.tv', room: 'den', at: [100, 100] }, { id: 'door', kind: 'door', entity: 'binary_sensor.door', opening: 'between' }],
  plan: { units_per_metre: 100, floors: [{
    id: 'main', view: [0, 0, 880, 480],
    walls: { outer: [[[40, 40], [840, 40], [840, 440], [40, 440], [40, 40]]], inner: [[[440, 40], [440, 440]]] },
    openings: [{ id: 'between', type: 'door', from: [440, 200], to: [440, 285] }, { type: 'window', from: [100, 40], to: [250, 40], posts: [[175, 40]] }],
    rooms: {
      den: { outline: [[40, 40], [440, 40], [440, 440], [40, 440]], label: [240, 400], lamps: [{ name: 'Lamp', lights: ['light.den'], at: [240, 240], glow: 300 }] },
      hall: { outline: [[440, 40], [840, 40], [840, 440], [440, 440]], label: [640, 400] },
    },
  }] },
});

test('a lamp and a device are where they are dragged, and nothing else moves', () => {
  const form = open(twoRooms()), before = twoRooms();
  drag(form, 'lamp den 0', { by: [33.4, -20.2] });
  assert.deepEqual(floorOf(form).rooms.den!.lamps![0]!.at, [273, 220]);
  drag(form, 'device tv', { at: [80, 390] });
  assert.deepEqual(form.settings().devices![0]!.at, [80, 390]);
  before.plan!.floors[0]!.rooms.den!.lamps![0]!.at = [273, 220];
  before.devices![0]!.at = [80, 390];
  assert.deepEqual(form.settings(), before);
});

test('all of a drag is one step for Undo, and an arrow is one too', () => {
  const form = open(twoRooms());
  drag(form, 'lamp den 0', { by: [50, 0] });
  form.act({ do: 'pick', room: 'den', lamp: '0' });
  form.act({ do: 'pick', room: 'den', lamp: '0' });
  form.act({ do: 'nudge', key: 'lamp den 0', way: '0,1' });
  assert.deepEqual(floorOf(form).rooms.den!.lamps![0]!.at, [290, 245]);
  form.act({ do: 'undo' });
  assert.deepEqual(floorOf(form).rooms.den!.lamps![0]!.at, [290, 240]);
  form.act({ do: 'undo' });
  assert.ok(!form.changed);
  form.act({ do: 'undo' });
  assert.ok(!form.changed, 'and there is nothing before that');
});

test('what stands in another room is offered to it, and a lamp takes everything with it', () => {
  const form = open(twoRooms());
  drag(form, 'lamp den 0', { at: [600, 200] });
  assert.match(textOf(form.html()), /It stands in Hall, and belongs to Den\./);
  form.act({ do: 'to-room', room: 'hall' });
  const { den, hall } = floorOf(form).rooms;
  assert.equal(den!.lamps, undefined);
  assert.deepEqual(hall!.lamps, [{ name: 'Lamp', lights: ['light.den'], at: [600, 200], glow: 300 }]);
  assert.doesNotMatch(textOf(form.html()), /belongs to Den/);
  drag(form, 'device tv', { at: [700, 100] });
  form.act({ do: 'to-room', room: 'hall' });
  assert.equal(form.settings().devices![0]!.room, 'hall');
  fine(form);
});

test('what isn’t on the plan is put into its room, at a place that is free, and can be taken off again', () => {
  const set = twoRooms(), light = (name: string) => ({ state: 'on', attributes: { friendly_name: name } });
  set.rooms.hall!.light = 'light.hall';
  set.devices!.push({ id: 'curtain', kind: 'cover', entity: 'cover.hall', room: 'hall' }, { id: 'safe', kind: 'lock', entity: 'lock.safe' });
  const form = open(set, { states: { 'light.hall': light('Hall lamp') } });
  assert.match(textOf(form.html()), /Not on the plan <b>3<\/b>.*Hall lamp/s);
  form.act({ do: 'place-light', entity: 'light.hall' });
  const [lamp] = floorOf(form).rooms.hall!.lamps!;
  assert.deepEqual([lamp!.name, lamp!.lights, lamp!.glow], ['Hall lamp', ['light.hall'], 300]);
  assert.ok(inside(lamp!.at, floorOf(form).rooms.hall!.outline));
  form.act({ do: 'place-device', device: 'curtain' });
  form.act({ do: 'place-device', device: 'safe' });
  const [, , curtain, safe] = form.settings().devices!;
  assert.equal((curtain as { line?: number[] }).line!.length, 4);
  assert.equal(safe!.room, 'den', 'a device without a room is in the one where it stands');
  assert.ok(Math.hypot(safe!.at![0] - 240, safe!.at![1] - 240) > 60, 'not on top of the lamp');
  assert.doesNotMatch(textOf(form.html()), /Not on the plan/);
  drag(form, 'device curtain', { by: [10, 20] });
  drag(form, 'line/to', { by: [30, 3] });
  const line = (form.settings().devices![2] as { line?: number[] }).line!;
  assert.deepEqual([line[2], line[3]], [180, 0], 'a rail that is nearly straight is straight');
  form.act({ do: 'off-plan' });
  assert.ok(!('line' in form.settings().devices![2]!));
  fine(form);
});

test('a door’s sensor is where its door is, and can’t be dragged away from it', () => {
  const form = open(twoRooms());
  assert.ok(!form.handles().some(({ key }) => key === 'device door'));
  form.act({ do: 'pick', device: 'door' });
  assert.match(textOf(form.html()), /It is where its door is/);
});

test('a lamp gets several bulbs or a strip, each with a place of its own, and is one lamp again', () => {
  const form = open(twoRooms()), lamp = () => floorOf(form).rooms.den!.lamps![0]!;
  form.act({ do: 'pick', room: 'den', lamp: '0' });
  form.act({ do: 'more-places', list: 'spots' });
  form.act({ do: 'more-places', list: 'spots' });
  drag(form, 'spots/2', { at: [100, 300] });
  assert.deepEqual(lamp().spots, [[240, 240], [280, 240], [100, 300]]);
  form.act({ do: 'fewer-places', list: 'spots' });
  form.act({ do: 'one-place', list: 'spots' });
  assert.ok(!('spots' in lamp()));
  form.act({ do: 'more-places', list: 'strip' });
  assert.equal(lamp().strip!.length, 2);
  fine(form);
  form.act({ do: 'fewer-places', list: 'strip' });
  assert.ok(!('strip' in lamp()), 'a strip with one end is none');
});

test('a lamp gets a spotlight for each of its lights, and each is dragged to where it hangs and to what it points at', () => {
  const set = twoRooms(), form = open(set), lamp = () => floorOf(form).rooms.den!.lamps![0]!;
  form.act({ do: 'pick', room: 'den', lamp: '0' });
  form.act({ do: 'more-places', list: 'beams' });
  assert.equal(lamp().beams!.length, lamp().lights.length);
  form.act({ do: 'more-places', list: 'beams' });
  form.act({ do: 'more-places', list: 'beams' });
  const [first] = lamp().beams!, two = lamp().lights.length + 1;
  drag(form, `beams/${two}/at`, { at: [100, 300] });
  drag(form, `beams/${two}/to`, { at: [100, 380] });
  assert.deepEqual([lamp().beams![0], lamp().beams![two]], [first, { at: [100, 300], to: [100, 380] }]);
  assert.match(textOf(form.html()), new RegExp(`What bulb ${two + 1} points at`));
  fine(form);
  form.act({ do: 'fewer-places', list: 'beams' });
  assert.equal(lamp().beams!.length, two);
  form.act({ do: 'one-place', list: 'beams' });
  assert.ok(!('beams' in lamp()));
});

test('a wall takes along the rooms on both sides, the walls that end at it and the doors in it', () => {
  const form = open(twoRooms());
  form.act({ do: 'mode', mode: 'rooms' });
  form.act({ do: 'room', key: 'den' });
  drag(form, 'side 1', { by: [57, 40] });
  const { walls, openings, rooms } = floorOf(form);
  assert.deepEqual(rooms.den!.outline, [[40, 40], [495, 40], [495, 440], [40, 440]], 'straight across, on the grid');
  assert.deepEqual(rooms.hall!.outline, [[495, 40], [840, 40], [840, 440], [495, 440]]);
  assert.deepEqual(walls.inner, [[[495, 40], [495, 440]]]);
  assert.deepEqual(walls.outer, twoRooms().plan!.floors[0]!.walls.outer);
  assert.deepEqual([openings![0]!.from, openings![0]!.to], [[495, 200], [495, 285]]);
  assert.deepEqual(checkPlan(fine(form), form.settings().plan!.floors)[0]!.problems.filter((one) => !one.includes('device') && !one.includes('is outside')), []);
  // The outer wall, with the inner one that ends at it.
  drag(form, 'side 0', { by: [0, -60] });
  assert.equal(floorOf(form).view[1], -60, 'the plan grows with it');
  assert.deepEqual(floorOf(form).walls.inner, [[[495, -20], [495, 440]]]);
  assert.deepEqual(floorOf(form).openings![1]!.posts, [[175, -20]]);
});

test('a corner goes alone when somebody wants that, and is in line with the others by itself', () => {
  const form = open(twoRooms());
  form.act({ do: 'mode', mode: 'rooms' });
  form.act({ do: 'room', key: 'hall' });
  type(form, 'together', 'on', false);
  drag(form, 'corner 2', { at: [700, 436] });
  assert.deepEqual(floorOf(form).rooms.hall!.outline[2], [700, 440]);
  assert.deepEqual(floorOf(form).walls, twoRooms().plan!.floors[0]!.walls);
  type(form, 'together', 'on', true);
  drag(form, 'corner 0', { by: [-20, 0] });
  assert.deepEqual([floorOf(form).rooms.den!.outline[1], floorOf(form).rooms.hall!.outline[0]], [[420, 40], [420, 40]]);
  form.act({ do: 'grip', key: 'side 1' });
  form.act({ do: 'add-corner' });
  assert.equal(floorOf(form).rooms.hall!.outline.length, 5);
  form.act({ do: 'drop-corner' });
  assert.equal(floorOf(form).rooms.hall!.outline.length, 4);
});

test('a room is drawn, gets walls, a radiator and another place for its name, and is taken off again', () => {
  const set = twoRooms();
  set.rooms.attic = { name: 'Attic' };
  const form = open(set);
  form.act({ do: 'mode', mode: 'rooms' });
  type(form, 'draw', 'attic');
  const attic = () => floorOf(form).rooms.attic!;
  assert.ok(!Object.entries(floorOf(form).rooms).some(([id, { outline }]) => id !== 'attic' && inside(attic().label, outline)), 'beside the others');
  assert.match(textOf(form.html()), /3 × 3 m, 9\.0 m²/);
  form.act({ do: 'walls' });
  assert.deepEqual(bareSides(floorOf(form), attic().outline), []);
  form.act({ do: 'radiator' });
  drag(form, 'radiator 1', { by: [0, 20] });
  assert.equal(attic().radiator![3] - attic().radiator![1], 20);
  form.act({ do: 'turned' });
  drag(form, 'turned', { by: [10, 0] });
  drag(form, 'label attic', { by: [0, -10] });
  assert.equal(attic().label_portrait![0], attic().label[0] + 10);
  fine(form);
  form.act({ do: 'off-plan' });
  assert.equal(attic(), undefined);
});

test('a door stays on a wall wherever it is dragged, as wide as it was, with its posts', () => {
  const form = open(twoRooms());
  form.act({ do: 'mode', mode: 'walls' });
  drag(form, 'opening 0', { at: [700, 60] });
  const [door] = floorOf(form).openings!;
  assert.deepEqual([door!.from[1], door!.to[1]], [40, 40]);
  assert.equal(Math.abs(door!.to[0] - door!.from[0]), 85);
  drag(form, 'opening 1', { at: [430, 30] });
  assert.deepEqual([floorOf(form).openings![1]!.from, floorOf(form).openings![1]!.to], [[290, 40], [440, 40]], 'a window ends where the next room begins');
  assert.deepEqual(floorOf(form).openings![1]!.posts, [[365, 40]]);
  type(form, 'panes', '3');
  type(form, 'wide', '1,2');
  assert.equal(floorOf(form).openings![1]!.posts!.length, 2);
  assert.equal(floorOf(form).openings![1]!.to[0] - floorOf(form).openings![1]!.from[0], 120);
  form.act({ do: 'new-opening', kind: 'door' });
  assert.equal(floorOf(form).openings![2]!.id, 'door');
  form.act({ do: 'drop-opening' });
  form.act({ do: 'new-wall', kind: 'railing' });
  form.act({ do: 'longer' });
  assert.equal(floorOf(form).walls.railing![0]!.length, 3);
  drag(form, 'corner railing 0 2', { by: [0, 60] });
  form.act({ do: 'drop-wall' });
  assert.ok(!('railing' in floorOf(form).walls));
  fine(form);
});

test('a door gets the sensor that says whether it is open, and one that goes leaves its sensor without a door', () => {
  const set = twoRooms();
  set.plan!.floors[0]!.openings!.push({ type: 'gap', from: [600, 440], to: [700, 440] });
  const form = open(set), sensor = () => form.settings().devices!.find(({ kind }) => kind === 'door') as { opening?: string };
  form.act({ do: 'mode', mode: 'walls' });
  form.act({ do: 'grip', key: 'opening 2' });
  assert.match(textOf(form.html()), /Sensor that says whether it is open/);
  type(form, 'sensor', 'door');
  assert.deepEqual([floorOf(form).openings![2]!.id, sensor().opening], ['door', 'door'], 'the door has an ID for it');
  form.act({ do: 'drop-opening' });
  assert.ok(!('opening' in sensor()));
  fine(form);
  form.act({ do: 'grip', key: 'opening 0' });
  type(form, 'sensor', 'door');
  assert.equal(sensor().opening, 'between');
  type(form, 'sensor', '');
  assert.ok(!('opening' in sensor()));
  fine(form);
});

test('furniture is put down, dragged, turned and measured, and every symbol has a name to pick it by', () => {
  assert.deepEqual(Object.keys(SYMBOL_NAMES).sort(), Object.keys(SYMBOLS).sort());
  const form = open(twoRooms());
  form.act({ do: 'mode', mode: 'furniture' });
  form.act({ do: 'new-piece' });
  assert.match(textOf(form.html()), /Sofa with a chaise longue/);
  form.act({ do: 'put-piece', symbol: 'sofa' });
  drag(form, 'piece 0', { at: [200.4, 300] });
  form.act({ do: 'turn', by: '90' });
  type(form, 'wide', '2.5');
  type(form, 'plan/floors/0/furniture/0/mirror', 'on', true);
  assert.deepEqual(floorOf(form).furniture, [{ symbol: 'sofa', at: [200, 300], turn: 90, size: [250, 90], mirror: true }]);
  type(form, 'deep', '1.2');
  type(form, 'wide', '');
  assert.equal(floorOf(form).furniture![0]!.size![1], 120);
  type(form, 'deep', '');
  assert.equal(floorOf(form).furniture![0]!.size, undefined);
  type(form, 'plan/floors/0/furniture/0/turn', '45');
  form.act({ do: 'turn', by: '-90' });
  assert.equal(floorOf(form).furniture![0]!.turn, 315);
  form.act({ do: 'copy-piece' });
  form.act({ do: 'drop-piece' });
  form.act({ do: 'piece', key: 'piece 0' });
  form.act({ do: 'drop-piece' });
  assert.ok(!('furniture' in floorOf(form)));
});

test('a corner of a piece resizes it and leaves the corner across where it is, also when it is turned', () => {
  const form = open(twoRooms());
  form.act({ do: 'mode', mode: 'furniture' });
  form.act({ do: 'put-piece', symbol: 'table' });
  const piece = () => floorOf(form).furniture![0]!;
  drag(form, 'piece 0', { at: [240, 240] });
  // 160 by 90, wider by a metre and as deep as before: a finger doesn't go exactly sideways
  drag(form, 'size 0 1 1', { by: [101, 4] });
  assert.deepEqual(piece(), { symbol: 'table', at: [290, 240], size: [260, 90] });
  drag(form, 'size 0 -1 -1', { by: [100, 40] });
  assert.deepEqual(piece(), { symbol: 'table', at: [340, 260], size: [160, 50] });
  drag(form, 'size 0 1 1', { by: [-900, -900] });
  assert.deepEqual(piece().size, [10, 10], 'it doesn’t get smaller than a hand');
  form.act({ do: 'undo' });
  assert.deepEqual(piece().size, [160, 50], 'a whole drag is one step back');

  form.act({ do: 'piece', key: 'piece 0' });
  form.act({ do: 'turn' });
  // On its side its width goes down the plan, and its right side is at the bottom
  drag(form, 'size 0 1 -1', { by: [0, 60] });
  assert.deepEqual(piece(), { symbol: 'table', at: [340, 290], size: [220, 50], turn: 90 });
  fine(form);
});

test('a piece turns with its front towards the finger, rests at each eighth, and turns by keys', () => {
  const form = open(twoRooms());
  form.act({ do: 'mode', mode: 'furniture' });
  form.act({ do: 'put-piece', symbol: 'sofa' });
  drag(form, 'piece 0', { at: [240, 240] });
  const turn = () => floorOf(form).furniture![0]!.turn;
  for (const [at, degrees] of [[[140, 240], 90], [[140, 244], 90], [[140, 140], 135], [[240, 100], 180], [[340, 240], 270], [[190, 326.6], 30], [[240, 400], undefined]] as const) {
    drag(form, 'turn 0', { at });
    assert.equal(turn(), degrees, `towards ${at.join(' ')}`);
  }
  const key = (name: string, shiftKey = false) => {
    const handle = form.handles().find((one) => one.key === 'turn 0')!, by = (shiftKey ? 25 : 5) * (name === 'ArrowLeft' ? -1 : 1);
    form.begin(handle);
    form.change(handle.moved(form.draft, [handle.at[0] + by, handle.at[1]], true));
  };
  key('ArrowRight');
  assert.equal(turn(), 5);
  key('ArrowLeft', true);
  assert.equal(turn(), 340);
  form.act({ do: 'piece', key: 'piece 0' });
  assert.ok(!form.handles().some((one) => /^(size|turn)/.test(one.key)), 'only what is picked has handles');
});

test('a home without a plan gets one by hand, with a second floor', () => {
  const form = open({ version: 2, rooms: { den: { name: 'Den' }, loft: { name: 'Loft' } } });
  assert.match(textOf(form.html()), /An LLM can draw one.*How large is the home/s);
  type(form, 'wide', '9,5');
  type(form, 'deep', '7');
  form.act({ do: 'new-floor' });
  const [first] = form.settings().plan!.floors;
  assert.deepEqual([first!.walls.outer[0]![2], first!.view], [[848, 635], [0, 0, 888, 675]]);
  type(form, 'draw', 'den');
  assert.deepEqual(floorOf(form).rooms.den!.outline[0], [40, 40], 'in its corner');
  form.act({ do: 'mode', mode: 'floor' });
  form.act({ do: 'add-floor' });
  form.act({ do: 'new-floor' });
  assert.equal(form.floor, 1);
  type(form, 'plan/floors/1/short', '1');
  type(form, 'plan/north', '20');
  form.act({ do: 'sort', at: 'plan/floors', n: '0', to: '1' });
  assert.deepEqual([form.settings().plan!.floors[0]!.short, form.settings().plan!.north, form.floor], ['1', 20, 0], 'the floor that shows is still the same one');
  form.act({ do: 'drop-floor' });
  assert.equal(form.settings().plan!.floors.length, 1);
  fine(form);
});

test('a robot’s own map is lined up from three places where somebody says that it stands', () => {
  const set = twoRooms();
  set.devices!.push({ id: 'robot', kind: 'vacuum', entity: 'vacuum.r', room: 'den', at: [60, 60], module: 'xiaomi-miot', entities: { position: 'sensor.place' } } as never);
  const hass = { states: {} as Record<string, unknown> } as SetupHass;
  const form = open(set, hass), at = ([x, y]: Point): Point => [0.1 * y + 100, 0.1 * x + 200];
  const says = ([x, y]: Point) => { (hass.states as Record<string, unknown>)['sensor.place'] = { state: `{"x":${x},"y":${y},"a":0}`, attributes: {} }; };
  says([0, 0]);
  form.act({ do: 'pick', device: 'robot' });
  if (!textOf(form.html()).includes('Line it up')) return assert.fail('the robot says where it is');
  form.act({ do: 'robot-start', at: 'devices/2' });
  for (const place of [[0, 0], [1000, 200], [-300, 1500]] as const) {
    says(place);
    drag(form, 'robot stands', { at: at(place) });
    form.act({ do: 'robot-here' });
  }
  const { matrix } = (form.settings().devices![2] as unknown as { map: { matrix: number[] } }).map;
  assert.deepEqual(matrix.map((n) => Number(n.toFixed(3)) + 0), [0, 0.1, 100, 0.1, 0, 200]);
  assert.match(textOf(form.html()), /3 places so far.*That fits/s);
});

test('places are on a grid, or in line with another corner, and a wall is as long as its rooms say', () => {
  assert.deepEqual(snap([102, 98]), [100, 100]);
  assert.deepEqual(snap([102, 98], [[107, 300]]), [107, 100]);
  assert.deepEqual(postsOf([[0, 0], [90, 0]], 2), [[30, 0], [60, 0]]);
  const floor = twoRooms().plan!.floors[0]!;
  assert.deepEqual(moveWall(floor, [[40, 440], [440, 440]], [0, 50]).rooms.hall!.outline[2], [840, 490], 'the whole straight wall moves');
  assert.deepEqual(fitView(floor).view, [0, 0, 880, 480]);
  const slanted: FloorSettings = { ...floor, walls: { outer: [[[0, 0], [300, 300]]] }, rooms: {} };
  const window = slide(slanted, { type: 'window', from: [0, 0], to: [100, 0] }, [150, 160]);
  assert.ok([window.from, window.to].every((p) => distance(p, [[0, 0], [300, 300]]) < 0.2));
  assert.ok(Math.abs(Math.hypot(window.to[0] - window.from[0], window.to[1] - window.from[1]) - 100) < 0.2);
  assert.deepEqual(widen({ type: 'gap', from: [0, 0], to: [100, 0] }, 50), { type: 'gap', from: [25, 0], to: [75, 0] });
  const spot = freeSpot([[0, 0], [400, 0], [400, 400], [0, 400]], [[200, 200]]);
  assert.ok(Math.hypot(spot[0] - 200, spot[1] - 200) >= 60);
});
