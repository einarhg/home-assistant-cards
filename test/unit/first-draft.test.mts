// The first version of the settings, as things to decide: each has an answer in the settings, and an answer changes nothing else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answered, itemsOf, placed } from '../../src/features/setup/first/answers.ts';
import type { Item, Subject } from '../../src/features/setup/first/answers.ts';
import { FirstVersion } from '../../src/features/setup/first/first-version.ts';
import { questionOf } from '../../src/features/setup/first/issues.ts';
import { draft } from '../../src/features/setup/draft.ts';
import type { SetupHass } from '../../src/features/setup/inventory.ts';
import type { Settings } from '../../src/home/settings.ts';
import { readHome } from '../../src/home/home.ts';
import { homeWith } from './made-home.mts';
import type { Entity } from './made-home.mts';

const being = (device_class: string, friendly_name = '') => ({ device_class, ...(friendly_name && { friendly_name }) });
const many = Array.from({ length: 25 }, (_, i): [string, [null, string, Entity]] => [`Lamp ${i}`, [null, 'zha', [`light.lamp_${i}`, 'on', { friendly_name: i < 2 ? 'Lamp' : `Lamp ${i}` }]]]);
const house = () => homeWith({ hall: 'Hall', den: 'Den', garden: 'Garden' }, {
  ...Object.fromEntries(many),
  Heat: [null, 'zha', ['climate.lost', 'unavailable']], 'Hall light': ['hall', 'zha', ['light.hall']], 'Hall heat': ['hall', 'zha', ['climate.hall', 'heat']],
  A: ['den', 'zha', ['light.den_a']], B: ['den', 'zha', ['light.den_b']], T1: ['den', 'zha', ['sensor.t1', '20', being('temperature')]], T2: ['den', 'zha', ['sensor.t2', '21', being('temperature')]],
  Coffee: ['den', 'home_connect', ['sensor.cc_operation_state', 'ready']], Front: ['hall', 'zha', ['binary_sensor.front', 'off', being('door')]], Closet: ['den', 'zha', ['binary_sensor.closet', 'off', being('door')]],
  One: ['den', 'sonos', ['media_player.one', 'idle', being('speaker')]], Two: ['hall', 'sonos', ['media_player.two', 'idle', being('speaker')]],
  Meter: [null, 'x', ['sensor.grid', '400', { ...being('power'), unit_of_measurement: 'W' }]], Mower: [null, 'x', ['lawn_mower.m', 'docked']], Air: ['garden', 'zha', ['sensor.out', '4', being('temperature')]],
  Script: ['hall', 'x', ['script.night', 'off', { friendly_name: 'Night' }]],
});
const subjectOf = (hass: SetupHass, settings?: Settings): Subject => { const { settings: made, issues } = draft(hass); return { hass, settings: settings ?? made, made, issues }; };
const item = (subject: Subject, key: string) => itemsOf(subject).find((one) => one.key === key) as Item;
const picked = (subject: Subject, key: string) => item(subject, key).pick?.filter(({ on }) => on).map(({ value }) => value);
const isFine = ({ hass }: Subject, settings: Settings) => assert.deepEqual(readHome(settings, { areas: hass.areas }).problems, []);

test('everything without a room is there to decide, however many there are, and two of a name have their IDs', () => {
  const subject = subjectOf(house()), items = itemsOf(subject), lost = items.filter(({ group }) => group === 'place');
  assert.equal(lost.length, 26);
  assert.equal(new Set(items.map(({ key }) => key)).size, items.length, 'each has a key of its own');
  assert.ok(lost.every(({ isAnswered, effect }) => !isAnswered && effect));
  assert.match(questionOf(subject.issues.find(({ kind }) => kind === 'unplaced')!), /and 6 more\?/, 'one line of text still names the first twenty');
});

test('a light in a room stands for it or is beside its light, moves to another and comes out again, and nothing else changes', () => {
  const subject = subjectOf(house()), before = structuredClone(subject.settings);
  const once = answered(subject, 'unplaced/light.lamp_3', 'garden');
  assert.deepEqual(once.rooms.garden, { ...before.rooms.garden, light: 'light.lamp_3' });
  assert.deepEqual({ ...once, rooms: { ...once.rooms, garden: before.rooms.garden } }, before);
  assert.deepEqual(subject.settings, before, 'the draft that was there is another one');
  assert.deepEqual(picked({ ...subject, settings: once }, 'unplaced/light.lamp_3'), ['garden']);
  assert.ok(item({ ...subject, settings: once }, 'unplaced/light.lamp_3').isAnswered);
  const moved = answered({ ...subject, settings: once }, 'unplaced/light.lamp_3', 'hall');
  assert.deepEqual([moved.rooms.garden, moved.rooms.hall!.light, moved.rooms.hall!.more_lights], [before.rooms.garden, 'light.hall', ['light.lamp_3']]);
  assert.deepEqual(answered({ ...subject, settings: moved }, 'unplaced/light.lamp_3', ''), before);
  isFine(subject, moved);
  // The light that stood for the room goes, and the next one stands for it.
  assert.deepEqual(placed({ version: 2, rooms: { a: { name: 'A', light: 'light.x', more_lights: ['light.y'] } } }, 'light.x', '').rooms.a, { name: 'A', light: 'light.y' });
});

test('a room has one thermostat: one that has it can’t get another one', () => {
  const subject = subjectOf(house()), { pick } = item(subject, 'unplaced/climate.lost');
  assert.deepEqual(pick!.map(({ value, off }) => [value, !!off]), [['hall', true], ['den', false], ['garden', false]]);
  const next = answered(subject, 'unplaced/climate.lost', 'den');
  assert.equal(next.rooms.den!.climate, 'climate.lost');
  assert.equal(next.rooms.hall!.climate, 'climate.hall');
});

test('what was guessed for a room is picked already, and another choice takes its place', () => {
  const subject = subjectOf(house());
  assert.deepEqual([picked(subject, 'light-choice/den'), picked(subject, 'temperature-choice/den')], [['light.den_a'], ['sensor.t1']]);
  const light = answered(subject, 'light-choice/den', 'light.den_b');
  assert.deepEqual([light.rooms.den!.light, light.rooms.den!.more_lights], ['light.den_b', ['light.den_a']]);
  assert.equal(answered(subject, 'temperature-choice/den', 'sensor.t2').rooms.den!.temperature, 'sensor.t2');
  assert.deepEqual(answered(subject, 'temperature-choice/den', ''), subject.settings, 'there is always one');
});

test('a machine that nobody knew is added as what somebody says it is, in its room, and taken out again', () => {
  const subject = subjectOf(house()), before = subject.settings.devices!.length;
  const next = answered(subject, 'appliance-type/Coffee', 'dishwasher'), added = next.devices!.find(({ kind }) => kind === 'appliance');
  assert.deepEqual([added?.id, added?.room, next.devices!.length], ['coffee', 'den', before + 1]);
  const other = answered({ ...subject, settings: next }, 'appliance-type/Coffee', 'dryer');
  assert.deepEqual([other.devices!.length, picked({ ...subject, settings: other }, 'appliance-type/Coffee')], [before + 1, ['dryer']]);
  assert.deepEqual(answered({ ...subject, settings: other }, 'appliance-type/Coffee', ''), subject.settings);
  isFine(subject, next);
});

test('ticks: doors inside, one main speaker, and what is shown at all, each back as it was', () => {
  const subject = subjectOf(house()), device = (settings: Settings, id: string) => settings.devices!.find((one) => one.id === id) as Record<string, unknown> | undefined;
  const inside = answered(subject, 'doors-inside/', 'closet', true);
  assert.deepEqual([device(inside, 'closet')!.inside, device(inside, 'front')!.inside], [true, undefined]);
  assert.deepEqual(answered({ ...subject, settings: inside }, 'doors-inside/', 'closet', false), subject.settings);
  const main = answered(subject, 'main-speaker/', 'two');
  assert.deepEqual([device(main, 'one')!.main, device(main, 'two')!.main], [undefined, true]);
  assert.deepEqual(picked({ ...subject, settings: main }, 'main-speaker/'), ['two']);
  const less = answered(subject, 'others/', 'mower', false);
  assert.equal(device(less, 'mower'), undefined);
  assert.deepEqual(answered({ ...subject, settings: less }, 'others/', 'mower', true), subject.settings, 'at its old place among the others');
  const meter = answered(subject, 'readings/', 'Meter', true);
  assert.deepEqual([device(meter, 'meter')!.entity, device(meter, 'meter')!.tab], ['sensor.grid', 'energy']);
  assert.deepEqual(answered({ ...subject, settings: meter }, 'readings/', 'Meter', false), subject.settings);
  const button = answered(subject, 'scripts/', 'script.night', true);
  assert.deepEqual(button.actions!.at(-1), { name: 'Night', run: 'script.night' });
  assert.deepEqual(answered({ ...subject, settings: button }, 'scripts/', 'script.night', false), subject.settings);
  for (const one of [inside, main, less, meter, button]) isFine(subject, one);
});

test('a garden has the outside reading only if it measures one, and only one room is it', () => {
  const subject = subjectOf(house()), garden = answered(subject, 'outdoor/', 'garden');
  assert.deepEqual([garden.rooms.garden!.outdoor, garden.home?.outside], [true, 'garden']);
  const hall = answered({ ...subject, settings: garden }, 'outdoor/', 'hall');
  assert.deepEqual([hall.rooms.garden!.outdoor, hall.rooms.hall!.outdoor, hall.home?.outside], [undefined, true, undefined]);
  assert.deepEqual(answered({ ...subject, settings: hall }, 'outdoor/', ''), subject.settings);
});

test('a change made elsewhere counts too: a room that goes takes its questions along, and JSON has the answers', () => {
  const subject = subjectOf(house()), { den: _, ...rooms } = subject.settings.rooms;
  const left = itemsOf({ ...subject, settings: { ...subject.settings, rooms } });
  assert.ok(!left.some(({ key }) => key.endsWith('/den')));
  const next = JSON.parse(JSON.stringify(answered(subject, 'unplaced/light.lamp_9', 'den'))) as Settings;
  assert.ok(item({ ...subject, settings: next }, 'unplaced/light.lamp_9').isAnswered);
});

test('a home without areas is offered a room first, and the lights can go there', () => {
  const hass = homeWith({}, { Lamp: [null, 'hue', ['light.lamp']] }), first = new FirstVersion(hass);
  assert.deepEqual(first.items(hass, first.made).map(({ key }) => key), ['no-areas/', 'unplaced/light.lamp', 'picture/']);
  const withRoom = { ...first.made, rooms: { den: { name: 'Den' } } } as Settings;
  assert.ok(first.items(hass, withRoom).find(({ key }) => key === 'no-areas/')!.isAnswered);
  assert.equal(answered({ hass, settings: withRoom, made: first.made, issues: first.issues }, 'unplaced/light.lamp', 'den').rooms.den!.light, 'light.lamp');
  const open = first.openCount(hass, first.made);
  first.later.add('unplaced/light.lamp');
  assert.equal(first.openCount(hass, first.made), open - 1);
});
