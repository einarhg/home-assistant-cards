// Which lights go with a room's power button, on every card (devices/light/room-lights.ts).

import assert from 'node:assert/strict';
import test from 'node:test';
import type { HassState } from '../../src/core/ha.ts';
import { lampTarget, lightTargets, roomLights } from '../../src/devices/light/lamps.ts';
import { allLightsOff, lampsIn, lampsOf, lightRow, lightRows, namedLamps } from '../../src/devices/light/room-lights.ts';
import { toggleRoom } from '../../src/features/lights/controls.ts';
import { roomTile } from '../../src/features/lights/tile.ts';
import type { HomeLamp } from '../../src/home/home.ts';
import { exampleHome } from '../example.mts';
import { textOf } from './text-of.mts';

const state = (attributes: Record<string, unknown> = {}, is = 'on') => ({ state: is, attributes });
const lamp = (name: string, ...lights: string[]): HomeLamp => ({ name, lights, hideOffline: false });
const names = (lamps: readonly HomeLamp[]) => lamps.map(({ name }) => name);

/** A home without a lamp on its plan. */
const withoutLamps = () => exampleHome((s) => { for (const { rooms } of s.plan!.floors) for (const room of Object.values(rooms)) delete room.lamps; });

/** The living room with a group of three lights, one of them drawn, a tree on a plug beside the group, and a lamp that is only drawn. */
function livingRoom(apart?: string[]) {
  const home = exampleHome((s) => {
    Object.assign(s.rooms.living!, { light: 'light.group', more_lights: ['switch.tree'], ...(apart && { lights_apart: apart }) });
    s.plan!.floors[0]!.rooms.living!.lamps = [{ name: 'Arc lamp', lights: ['light.arc'], at: [10, 10] }, { name: 'Shelf', lights: ['light.shelf'], at: [20, 10] }];
  });
  const states: Record<string, HassState> = {
    'light.group': state({ entity_id: ['light.arc', 'light.spot_1', 'light.spot_2'] }),
    'light.arc': state({ friendly_name: 'Arc', brightness: 255 }), 'light.shelf': state({ friendly_name: 'Shelf' }, 'off'),
    'light.spot_1': state({ friendly_name: 'Living room spot 1' }, 'off'), 'light.spot_2': state({ friendly_name: 'Living room spot 2' }, 'off'),
    'switch.tree': state({ friendly_name: 'Tree' }),
  };
  const room = home.rooms.find(({ id }) => id === 'living')!;
  return { home, states, room, row: () => lightRow({ states }, home, room) };
}

test('every light of a room goes with its power button: its lamps on the plan, the rest of its group, and what is beside it', () => {
  const { states, home, row } = livingRoom();
  assert.deepEqual(names(row().lamps), ['Arc lamp', 'Shelf', 'Spot', 'Tree']);
  assert.deepEqual(row().apart, []);
  // Off: the group as one, with the lights that are off already, and what is on beside it.
  assert.deepEqual(roomLights({ states }, row()), { anyOn: true, ids: ['switch.tree', 'light.arc'], off: ['light.group', 'switch.tree'] });
  for (const id of Object.keys(states)) states[id] = { ...states[id]!, state: 'off' };
  assert.deepEqual(roomLights({ states }, row()), { anyOn: false, ids: ['light.group', 'switch.tree', 'light.shelf'], off: [] });
  assert.deepEqual(names(lightRows({ states }, home).find(({ id }) => id === 'living')!.lamps), names(row().lamps), 'the same in the list of rooms');
});

test('a light that the home takes out keeps a button of its own, and nothing for the whole room reaches it', () => {
  const { states, home, room, row } = livingRoom(['switch.tree', 'light.spot_1', 'light.spot_2']);
  assert.deepEqual([names(row().lamps), names(row().apart)], [['Arc lamp', 'Shelf'], ['Spot', 'Tree']]);
  assert.deepEqual(names(lampsIn(row())), ['Arc lamp', 'Shelf', 'Spot', 'Tree']);
  // The room's group has one of them, so it can't stand for the room any more.
  assert.deepEqual(roomLights({ states }, row()), { anyOn: true, ids: ['light.arc'], off: ['light.arc'] });
  assert.match(textOf(roomTile({ states }, home, { ...room, light: 'light.group' }, {})), /1\/2 on/);
  states['light.arc'] = state({}, 'off');
  assert.deepEqual(roomLights({ states }, row()), { anyOn: false, ids: ['light.arc', 'light.shelf'], off: [] });
  assert.match(textOf(roomTile({ states }, home, { ...room, light: 'light.group' }, {})), /0\/2 on/, 'the tree is still on');
});

test('a room whose lights are all taken out is not offline, and a tap says why nothing happens', () => {
  const { states, home, room } = livingRoom(['light.arc', 'light.shelf', 'light.spot_1', 'light.spot_2', 'switch.tree']);
  const tile = () => textOf(roomTile({ states }, home, { ...room, light: 'light.group' }, {}));
  const said: string[] = [];
  const tap = (row = lightRow({ states }, home, room)) => toggleRoom({
    home, hass: { states } as never, toast: (text: string) => { said.push(text); }, report: async () => {}, call: () => { throw new Error('nothing is sent'); },
  } as never, row);
  assert.match(tile(), /Each light on its own/);
  assert.doesNotMatch(tile(), /Offline|role="?button/);
  tap();
  assert.match(said.pop()!, /button of their own/);
  // Really offline is still said.
  const whole = livingRoom();
  for (const id of Object.keys(whole.states)) whole.states[id] = { ...whole.states[id]!, state: 'unavailable' };
  assert.match(textOf(roomTile({ states: whole.states }, whole.home, { ...whole.room, light: 'light.group' }, {})), /Offline/);
});

test('every light of the home goes off together, also the ones that a room leaves alone', () => {
  const { states, home } = livingRoom(['switch.tree']);
  const sent: unknown[] = [];
  const off = () => allLightsOff({
    home, hass: { states, callService() {}, callWS: async () => ({}) } as never, call: (...call) => { sent.push(call); return Promise.resolve(true); },
    report: async (done) => { await done; }, toast: (text) => { sent.push(text); },
  }, 'Off');
  off();
  assert.deepEqual(sent, [['homeassistant', 'turn_off', { entity_id: ['light.group', 'switch.tree'] }]]);
  for (const id of Object.keys(states)) states[id] = { ...states[id]!, state: 'off' };
  off();
  assert.equal(sent.length, 2);
  assert.equal(typeof sent[1], 'string', 'it only says that all is dark');
});

test('a command is for a group while all of it is meant, and lamp by lamp otherwise', () => {
  const lamps = [lamp('One', 'light.a'), lamp('Two', 'light.b', 'light.c')];
  const states: Record<string, HassState> = {
    'light.room': state({ entity_id: ['light.a', 'light.b', 'light.c'] }), 'light.a': state(), 'light.b': state(), 'light.c': state({}, 'off'),
  };
  const now = () => roomLights({ states }, { lamps, groups: ['light.room'] });
  assert.deepEqual(now(), { anyOn: true, ids: ['light.room'], off: ['light.room'] });
  states['light.a'] = state({}, 'off');
  assert.deepEqual(now(), { anyOn: true, ids: ['light.b', 'light.c'], off: ['light.room'] }, 'a bar sets what is on, off is for all');
  states['light.b'] = state({}, 'off');
  assert.deepEqual(now(), { anyOn: false, ids: ['light.room'], off: [] });
  states['light.a'] = state({}, 'unavailable');
  assert.deepEqual(now().ids, ['light.room'], 'a bulb without power takes nothing from the others');
  states['light.room'] = state({ entity_id: ['light.a', 'light.b', 'light.c'] }, 'unavailable');
  assert.deepEqual(lightTargets({ states }, lamps, ['light.room']), ['light.room'], 'found by its lights');
  assert.deepEqual(lampTarget({ states }, lamps[1]!), ['light.b', 'light.c']);
});

test('a room’s tile counts lamps like every other card, and one lamp needs no count', () => {
  const home = withoutLamps();
  const states: Record<string, HassState> = {
    'light.cellar': state({ entity_id: ['light.pair', 'light.door'] }), 'light.pair': state({ entity_id: ['light.left', 'light.right'], friendly_name: 'Pair' }),
    'light.left': state(), 'light.right': state(), 'light.door': state({ friendly_name: 'Door' }, 'off'),
  };
  const counted = (light: string, ...moreLights: string[]) =>
    /\d+\/\d+ on/.exec(textOf(roomTile({ states }, home, { ...home.lit[0]!, id: 'cellar', light, moreLights }, {})))?.[0];
  assert.equal(counted('light.cellar', 'light.door'), '1/2 on');
  assert.equal(counted('light.left'), undefined);
});

test('numbered lights of one kind are one lamp, unless the home wants them apart', () => {
  const states = Object.fromEntries(['Spot 1', 'Spot 2', 'Shelf'].map((name, n) => [`light.l${n}`, state({ friendly_name: name })]));
  assert.deepEqual(names(namedLamps({ states }, 'Hall', Object.keys(states))), ['Spot', 'Shelf']);
  assert.deepEqual(names(namedLamps({ states }, 'Hall', Object.keys(states), ['spot'])), ['Spot 1', 'Spot 2', 'Shelf']);
});

test('a lamp drawn in another room goes with both, unless the two share one light: then the plan shares it out', () => {
  const shared = (theirs: string) => {
    const home = exampleHome((s) => { s.rooms.living!.light = 'light.both'; s.rooms.kitchen!.light = theirs; });
    const [living, kitchen] = ['living', 'kitchen'].map((id) => home.floors[0]!.rooms.find((room) => room.id === id)!);
    const lights = [...living!.lamps, ...kitchen!.lamps].flatMap((one) => one.lights);
    const states = { 'light.both': state({ entity_id: lights }), ...Object.fromEntries(lights.map((id) => [id, state()])) };
    return { rows: lightRows({ states }, home), living: names(living!.lamps), kitchen: names(kitchen!.lamps), all: lampsOf({ states }, home) };
  };
  const row = (rows: ReturnType<typeof lightRows>, id: string) => names(rows.find((one) => one.id === id)!.lamps);
  const one = shared('light.both');
  assert.deepEqual([row(one.rows, 'living'), row(one.rows, 'kitchen')], [one.living, one.kitchen]);
  const two = shared('light.of_the_kitchen');
  assert.deepEqual(row(two.rows, 'living'), [...two.living, ...two.kitchen]);
  const bulbs = two.all.flatMap(({ lights }) => lights);
  assert.equal(new Set(bulbs).size, bulbs.length, 'the home has each of them once');
});

test('a room whose light Home Assistant doesn’t know still has it, as one that is offline', () => {
  const home = withoutLamps();
  const room = home.lit[0]!;
  assert.deepEqual(lightRow({ states: {} }, home, room).lamps.map(({ name, lights }) => [name, lights]), [[room.name, [room.light, ...room.moreLights]]]);
  assert.match(textOf(roomTile({ states: {} }, home, room, {})), /Offline/);
});
