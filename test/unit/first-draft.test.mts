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
  const before = first.items(hass, first.made), lamp = before.find(({ key }) => key === 'unplaced/light.lamp')!;
  assert.deepEqual([lamp.pick, first.countsOf(before)], [undefined, { open: 3, later: 0, done: 0 }], 'a list without a room would be no choice');
  first.postpone(lamp);
  assert.deepEqual(first.countsOf(before), { open: 2, later: 1, done: 0 });
  assert.ok(first.items(hass, withRoom).find(({ key }) => key === 'unplaced/light.lamp')!.pick, 'and with a room it is one');
});

test('each thing is open, left for later or decided, and what is decided follows the settings', () => {
  const hass = house(), first = new FirstVersion(hass), { made } = first, all = first.items(hass, made);
  const at = (key: string, settings: Settings) => { const item = first.items(hass, settings).find((one) => one.key === key)!; return { item, is: first.statusOf(item) }; };
  const sum = (settings: Settings) => { const items = first.items(hass, settings), { open, later, done } = first.countsOf(items); assert.equal(open + later + done, items.length); return [open, later, done]; };
  const LAMP = 'unplaced/light.lamp_3', LIGHT = 'light-choice/den';
  assert.deepEqual(sum(made), [all.length, 0, 0]);
  for (const item of all) first.postpone(item);
  assert.deepEqual(sum(made), [0, all.length, 0], 'left for later is not decided');
  // An answer in the settings counts, and is over with them.
  const placed = answered({ hass, settings: made, made, issues: first.issues }, LAMP, 'den');
  assert.equal(at(LAMP, placed).is, 'done');
  first.follow(first.items(hass, placed));
  assert.equal(at(LAMP, made).is, 'open', 'it was decided, so it isn’t for later any more');
  // Somebody said that this light is right. Of another one they have said nothing, also once the first is back.
  first.accept(at(LIGHT, made).item);
  assert.equal(at(LIGHT, made).is, 'done');
  const other = answered({ hass, settings: made, made, issues: first.issues }, LIGHT, 'light.den_b');
  assert.equal(at(LIGHT, other).is, 'open');
  assert.deepEqual(at(LIGHT, { ...made, rooms: { ...made.rooms, den: { ...made.rooms.den, light: 'light.group' } } }).item.pick!.map(({ value, on }) => [value, on]),
    [['light.den_a', false], ['light.den_b', false], ['light.group', true]], 'what a form has put there is in the list');
  first.follow(first.items(hass, other));
  assert.equal(at(LIGHT, made).is, 'open');
  // All of them.
  for (const item of all) first.accept(item);
  const placedAll = all.filter(({ key }) => key.startsWith('unplaced/')).reduce((settings, { key }) =>
    answered({ hass, settings, made, issues: first.issues }, key, 'garden'), made);
  for (const item of first.items(hass, placedAll)) if (!item.isAnswered) first.accept(item);
  assert.deepEqual(sum(placedAll), [0, 0, all.length]);
});

test('two of a name are told apart by what they are part of, or else by their ID, and a name that is there once stays short', () => {
  const twins = (devices: Record<string, string>) => {
    const hass = homeWith({ den: 'Den' }, { [devices.a!]: [null, 'zha', ['climate.a', 'heat', { friendly_name: 'Heat', current_temperature: 20 }]],
      [devices.b!]: [null, 'zha', ['climate.b', 'heat', { friendly_name: 'Heat', current_temperature: 20 }]], Lamp: [null, 'zha', ['light.lamp', 'on', { friendly_name: 'Lamp' }]] });
    return itemsOf(subjectOf(hass)).filter(({ group }) => group === 'place').map(({ which }) => which).sort();
  };
  assert.deepEqual(twins({ a: 'Cellar valve', b: 'Attic valve' }), ['Attic valve', 'Cellar valve', undefined]);
  assert.deepEqual(twins({ a: 'Heat', b: 'Attic valve' }), ['climate.a', 'climate.b', undefined], 'one of them has nothing else to say');
});

test('a thermostat that no room has a place for says so, and takes nobody’s place', () => {
  const hass = homeWith({ den: 'Den' }, { A: ['den', 'zha', ['climate.a', 'heat']], B: [null, 'zha', ['climate.b', 'heat']] }), subject = subjectOf(hass);
  const lost = item(subject, 'unplaced/climate.b');
  assert.deepEqual([lost.pick, lost.isAnswered, lost.opens?.data], [undefined, false, { 'data-a': 'room' }]);
  assert.equal(subject.settings.rooms.den!.climate, 'climate.a');
});
