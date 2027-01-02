// The form for any part of the settings: that every setting can be changed by hand, and what comes of what somebody types, picks and moves.

import assert from 'node:assert/strict';
import test from 'node:test';
import { readSettings } from '../../config/load.mts';
import { DevicesForm } from '../../src/features/setup/devices-form.ts';
import { Fields } from '../../src/features/setup/fields/fields.ts';
import { ICONS } from '../../src/features/setup/fields/icons.ts';
import { ACTION, COLLECTION, FILMS, HOME } from '../../src/features/setup/fields/home-labels.ts';
import type { Label, Labels } from '../../src/features/setup/fields/label.ts';
import { pathOf, valueAt, withValue } from '../../src/features/setup/fields/paths.ts';
import { SETTINGS } from '../../src/features/setup/fields/plan-labels.ts';
import { ROOM } from '../../src/features/setup/fields/room-labels.ts';
import { changedPlaces, placeName } from '../../src/features/setup/fields/words.ts';
import type { FormField, SetupForm } from '../../src/features/setup/form.ts';
import { FilmsForm, HomeForm } from '../../src/features/setup/home-form.ts';
import { RoomsForm } from '../../src/features/setup/page/rooms-page.ts';
import type { SetupHass } from '../../src/features/setup/inventory.ts';
import { differences } from '../../src/features/setup/merge.ts';
import { withoutRoom } from '../../src/features/setup/take-out.ts';
import { topics } from '../../src/features/setup/topics.ts';
import { readHome } from '../../src/home/home.ts';
import type { Rule } from '../../src/home/rules.ts';
import { settings as rules } from '../../src/home/settings.ts';
import type { Settings } from '../../src/home/settings.ts';
import { textOf } from './text-of.mts';

const example = () => structuredClone(readSettings('example')) as Settings;
const state = (name: string, is = 'on', attributes: Record<string, unknown> = {}) => ({ state: is, attributes: { friendly_name: name, ...attributes } });
/** The fields on some settings, and a way to type in them. */
function fieldsOn(start: Settings, hass: SetupHass = {}) {
  const now = { settings: start };
  const fields = new Fields({ hass, settings: () => now.settings, change: (settings) => { now.settings = settings; } });
  return { now, fields, type: (name: string, value: string, more: object = {}) => fields.input({ name, value, dataset: {}, ...more } as unknown as FormField) };
}
const type = (form: SetupForm, name: string, value: string, more: object = {}) => form.input({ name, value, dataset: {}, ...more } as unknown as FormField);

/** Every setting by its path, with the label it has. Lists and names count as what is in them. */
function everySetting(rule: Rule<unknown>, label: Label | undefined, labels: Labels | undefined, path = ''): { path: string; rule: Rule<unknown>; label: Label | undefined }[] {
  const { sort } = rule, own = path ? [{ path, rule, label }] : [];
  if (sort.is === 'fields') return [...own, ...Object.entries(sort.fields).flatMap(([key, field]) => everySetting(field, labels?.[key], labels?.[key]?.inside, `${path}/${key}`))];
  if (sort.is === 'variants') return Object.entries(sort.shapes).flatMap(([kind, shape]) => everySetting(shape, label, label?.kinds?.[kind], `${path}(${kind})`));
  if (sort.is === 'list' || sort.is === 'names') return [...own, ...everySetting(sort.item, label, labels, `${path}/*`)];
  return own;
}

test('every setting that a home can have has a name on the page, and a field or a place where it is changed', () => {
  // The cards' own texts have a page of their own, with all of them.
  const all = everySetting(rules, undefined, SETTINGS).filter(({ path }) => !path.startsWith('/texts/'));
  assert.ok(all.length > 150);
  assert.deepEqual(all.filter(({ label }) => !label).map(({ path }) => path), []);
  // What has no field among the others is one of these. The tests of the forms and of the plan change each of them.
  const elsewhere = (where: Label['elsewhere']) => [...new Set(all.filter(({ label }) => label!.elsewhere === where).map(({ path }) => path.replace(/\([\w-]+\)/, '').replace(/\/\*/g, '')))].sort();
  assert.deepEqual(elsewhere('form'), [
    '/home/background_style', '/home/collections', '/home/ignored_findings', '/modules', '/plan/floors', '/plan/floors/furniture/size', '/plan/floors/furniture/symbol',
    '/rooms/area', '/rooms/lights_apart', '/rooms/name', '/texts',
  ]);
  assert.deepEqual(elsewhere('itself'), [
    '/actions/id', '/devices/id', '/devices/kind', '/films/lamps/id', '/home/collections/id', '/plan/floors/id', '/plan/floors/openings/id', '/version',
  ]);
  assert.deepEqual(elsewhere('plan'), [
    '/devices/at', '/devices/at_portrait', '/devices/line', '/plan/floors/furniture', '/plan/floors/furniture/at', '/plan/floors/openings',
    '/plan/floors/openings/from', '/plan/floors/openings/posts', '/plan/floors/openings/to', '/plan/floors/rooms', '/plan/floors/rooms/label',
    '/plan/floors/rooms/label_portrait', '/plan/floors/rooms/lamps', '/plan/floors/rooms/lamps/at', '/plan/floors/rooms/lamps/beams',
    '/plan/floors/rooms/lamps/beams/at', '/plan/floors/rooms/lamps/beams/to', '/plan/floors/rooms/lamps/spots', '/plan/floors/rooms/lamps/strip',
    '/plan/floors/rooms/outline', '/plan/floors/rooms/radiator', '/plan/floors/view', '/plan/floors/walls',
    '/plan/floors/walls/inner', '/plan/floors/walls/outer', '/plan/floors/walls/railing',
  ]);
});

test('every setting with a field is in a section of its form: a name alone shows nothing', () => {
  const forms: Record<string, [Labels, readonly { keys: readonly string[] }[]]> = {
    home: [HOME, topics.home], collections: [COLLECTION, topics.collections], rooms: [ROOM, topics.rooms], actions: [ACTION, topics.buttons],
    films: [FILMS, topics.films],
  };
  for (const [form, [labels, sections]] of Object.entries(forms)) {
    const shown = sections.flatMap(({ keys }) => keys);
    assert.deepEqual(Object.keys(labels).filter((key) => !labels[key]!.elsewhere && !shown.includes(key)), [], form);
    assert.equal(new Set(shown).size, shown.length, `${form}: each once`);
  }
});

test('every field of a home with everything is drawn, and says nothing is wrong with what is in it', () => {
  const settings = example();
  const { fields } = fieldsOn(settings);
  const parts = ['home', ...Object.keys(settings.rooms).map((id) => `rooms/${id}`), ...settings.devices!.map((_, n) => `devices/${n}`), 'actions/0', 'plan', 'plan/floors/0'];
  for (const path of parts) {
    const text = textOf(fields.html(path));
    assert.doesNotMatch(text, /class="wrong"|undefined|\[object/, path);
    assert.ok(text.length > 100, path);
  }
});

test('the icons that are offered are ones that Home Assistant has, each once', async () => {
  const mdi = { ...await import('@mdi/js') } as unknown as Record<string, string>;
  const nameOf = (icon: string) => `mdi${icon.split('-').map((word) => word[0]!.toUpperCase() + word.slice(1)).join('')}`;
  assert.deepEqual(ICONS.filter((icon) => !mdi[nameOf(icon)]), []);
  assert.equal(new Set(ICONS).size, ICONS.length);
});

test('another value leaves the rest of the settings as it is, also the objects themselves', () => {
  const before = example(), after = withValue(before, 'devices/1/name', 'Laundry');
  assert.equal(after.devices![1]!.name, 'Laundry');
  assert.deepEqual(before, example());
  assert.equal(after.rooms, before.rooms);
  assert.deepEqual(Object.keys(after.devices![1]!), Object.keys(before.devices![1]!), 'in the same order');
  assert.equal(valueAt(after, pathOf('devices[1].name')), 'Laundry');
  assert.equal(withValue(before, 'devices/0', undefined).devices!.length, before.devices!.length - 1);
});

test('numeric hints follow the device kind and distinguish zero from an unset option', () => {
  const { fields } = fieldsOn(example());
  const devices = SETTINGS.devices!.kinds!;
  assert.equal(devices.heater!.report_minutes!.defaultNumber, 5);
  assert.equal(devices.other!.report_minutes!.defaultNumber, undefined);
  assert.equal(devices.camera!.angle!.defaultNumber, 90);
  assert.equal(devices.camera!.range!.defaultNumber, 4);
  assert.equal(devices.camera!.direction!.defaultNumber, undefined);
  assert.equal(devices.tv!.width!.defaultNumber, 1.3);
  assert.equal(ROOM.railing_height.defaultNumber, 0);
  assert.equal(HOME.thermostat_low_battery.defaultNumber, 20);
  assert.ok(textOf(fields.html('home')).includes('placeholder=20'));
});

test('a number can be typed with a comma, half of one is no mistake for ever, and metres become plan units', () => {
  const { now, fields, type } = fieldsOn(example());
  const lamp = 'plan/floors/0/rooms/living/lamps/0', glow = () => valueAt(now.settings, `${lamp}/glow`);
  type(`${lamp}/glow`, '1,');
  assert.equal(glow(), 85);
  assert.match(textOf(fields.html(lamp)), /1,/, 'what is typed stays as it is typed');
  type(`${lamp}/glow`, '1,5');
  assert.equal(glow(), 128);
  type(`${lamp}/glow`, 'far');
  assert.match(textOf(fields.html(lamp)), /class="wrong".*a number/s);
  assert.equal(readHome(now.settings).problems.length, 1, 'and it can’t be saved');
  type(`${lamp}/glow`, '');
  assert.equal(glow(), undefined);
});

test('a name keeps the space that somebody has just typed, and the settings don’t', () => {
  const { now, fields, type } = fieldsOn(example());
  type('actions/0/short', 'Good ');
  assert.equal(now.settings.actions![0]!.short, 'Good');
  assert.match(textOf(fields.html('actions/0')), /\.value=Good /);
});

test('a part that isn’t there yet can be set up and taken out again, and nothing empty is left', () => {
  const { now, fields, type } = fieldsOn({ version: 2, rooms: { den: { name: 'Den' } } });
  assert.match(textOf(fields.html('rooms/den')), /Set it up/);
  fields.act({ do: 'f-group', at: 'rooms/den/alarm' });
  assert.match(textOf(fields.html('rooms/den')), /Its time <em>needed/);
  fields.act({ do: 'f-choose', at: 'rooms/den/alarm/time', value: 'input_datetime.up' });
  assert.deepEqual(now.settings.rooms.den!.alarm, { time: 'input_datetime.up' });
  fields.act({ do: 'f-clear', at: 'rooms/den/alarm' });
  assert.deepEqual(now.settings.rooms.den, { name: 'Den' });
  // Where nothing is needed, it comes and goes with what is in it.
  type('home/pages/panel_home', '/home-map/home');
  assert.deepEqual(now.settings.home, { pages: { panel_home: '/home-map/home' } });
  type('home/pages/panel_home', '');
  assert.deepEqual(now.settings, { version: 2, rooms: { den: { name: 'Den' } } });
});

test('entities are picked from what fits, with the room’s own first, and a script may name one that isn’t there now', () => {
  const hass: SetupHass = {
    states: {
      'sensor.attic': state('Attic', '18', { device_class: 'temperature' }), 'sensor.den': state('Den air', '21', { device_class: 'temperature' }),
      'sensor.den_power': state('Den power', '4', { device_class: 'power' }), 'light.den': state('Den lamp'),
    },
    entities: { 'sensor.den': { area_id: 'den' }, 'sensor.den_power': { area_id: 'den' } }, areas: { den: { name: 'Den' } },
  };
  const { now, fields, type } = fieldsOn({ version: 2, rooms: { den: { area: 'den' } } }, hass);
  const open = () => textOf(fields.html('rooms/den', { only: ['temperature'] }));
  assert.doesNotMatch(open(), /sensor\.attic/);
  fields.act({ do: 'f-open', at: 'rooms/den/temperature' });
  assert.equal(fields.takeFocus(), '.choices input[type=search]');
  assert.match(open(), /Den.*sensor\.den.*Elsewhere.*sensor\.attic.*Less likely.*sensor\.den_power/s);
  assert.doesNotMatch(open(), /light\.den/);
  type('f-find', 'attic');
  assert.doesNotMatch(open(), /sensor\.den\b/);
  type('f-find', 'sensor.later');
  assert.match(open(), /Take sensor\.later/);
  fields.act({ do: 'f-choose', at: 'rooms/den/temperature', value: 'sensor.attic' });
  assert.equal(now.settings.rooms.den!.temperature, 'sensor.attic');
  assert.match(fields.takeFocus(), /rooms\/den\/temperature/, 'the keyboard goes back to where it was');
  fields.act({ do: 'f-choose', at: 'rooms/den/temperature', value: '' });
  assert.deepEqual(now.settings.rooms.den, { area: 'den' });
});

test('lists get more, less and another order, and are gone when they are empty', () => {
  const { now, fields, type } = fieldsOn({ version: 2, rooms: { den: { name: 'Den' } } });
  const den = () => now.settings.rooms.den!;
  fields.act({ do: 'f-choose', at: 'rooms/den/presence', value: 'binary_sensor.a' });
  fields.act({ do: 'f-choose', at: 'rooms/den/presence', value: 'binary_sensor.b' });
  fields.act({ do: 'f-choose', at: 'rooms/den/presence', value: 'binary_sensor.b' });
  assert.deepEqual(den().presence, ['binary_sensor.a', 'binary_sensor.b'], 'each once');
  fields.act({ do: 'f-choose', at: 'rooms/den/presence/0', value: 'binary_sensor.c' });
  fields.act({ do: 'f-drop', at: 'rooms/den/presence/1' });
  assert.deepEqual(den().presence, ['binary_sensor.c']);
  fields.act({ do: 'f-drop', at: 'rooms/den/presence/0' });
  assert.ok(!('presence' in den()));
  for (const name of ['Read', 'Rest']) {
    fields.act({ do: 'f-add', at: 'rooms/den/favourite_scenes' });
    type(`${fields.item}/name`, name);
  }
  fields.act({ do: 'sort', at: 'rooms/den/favourite_scenes', n: '1', to: '0' });
  assert.deepEqual(den().favourite_scenes!.map(({ name }) => name), ['Rest', 'Read']);
  assert.equal(fields.item, 'rooms/den/favourite_scenes/0', 'the open one stays open');
});

test('every tab can be left out, and Security and Energy are only there once somebody ticks them', () => {
  const { now, fields, type } = fieldsOn(example());
  const tick = (value: string, checked: boolean) => type('home/tabs', 'on', { checked, dataset: { value } });
  const all = ['Home', 'Lights', 'Climate', 'Chores', 'Security', 'Energy'];
  const text = textOf(fields.html('home', { only: ['tabs'] }));
  for (const name of all) assert.ok(text.includes(name), name);
  for (const tab of ['security', 'energy']) tick(tab, true);
  assert.deepEqual(now.settings.home!.tabs, ['home', 'lights', 'climate', 'chores', 'security', 'energy']);
  for (const tab of ['home', 'lights', 'climate', 'chores']) tick(tab, false);
  assert.deepEqual(now.settings.home!.tabs, ['security', 'energy']);
  for (const tab of ['home', 'lights', 'climate', 'chores']) tick(tab, true);
  for (const tab of ['security', 'energy']) tick(tab, false);
  assert.ok(!('tabs' in now.settings.home!) || !now.settings.home!.tabs!.some((tab) => ['security', 'energy'].includes(tab)));
});

test('ticks say what a home leaves out, and all of them is the same as none chosen', () => {
  const { now, fields, type } = fieldsOn(example());
  const tick = (name: string, value: string, checked: boolean) => type(name, 'on', { checked, dataset: { value } });
  tick('home/tabs', 'chores', false);
  assert.deepEqual(now.settings.home!.tabs, ['home', 'lights', 'climate']);
  fields.act({ do: 'sort', at: 'home/tabs', n: '0', to: '1' });
  assert.deepEqual(now.settings.home!.tabs, ['lights', 'home', 'climate']);
  fields.act({ do: 'sort', at: 'home/tabs', n: '1', to: '0' });
  tick('home/tabs', 'chores', true);
  assert.ok(!('tabs' in now.settings.home!));
  tick('actions/0/rooms', 'kitchen', false);
  assert.ok(!now.settings.actions![0]!.rooms!.includes('kitchen'));
  tick('actions/0/rooms', 'kitchen', true);
  assert.ok(!('rooms' in now.settings.actions![0]!));
  type('home/separate_lights', 'bed\nshelf ');
  assert.deepEqual(now.settings.home!.separate_lights, ['bed', 'shelf']);
});

test('a place in the settings and what changes there have the words of the home', () => {
  const before = example(), areas = {};
  assert.equal(placeName(before, areas, 'rooms/bedroom/alarm/weekend/time'), 'Bedroom · Wake-up alarm · Another time at the weekend · Its time');
  assert.equal(placeName(before, areas, 'devices/1/running_watts'), 'Washer · It runs above');
  assert.equal(placeName(before, areas, pathOf('plan.floors[0].rooms.living.lamps[1].glow')), 'Main · Living room · Tri · How far it shines'.replace('Main', before.plan!.floors[0]!.name ?? before.plan!.floors[0]!.id));
  let after = withValue(before, 'devices/1/room', 'kitchen');
  after = withValue(after, 'actions/0/confirm', true);
  const words = changedPlaces(after, {}, differences(before, after)).map(({ name, before, after }) => `${name}: ${before} → ${after}`);
  assert.deepEqual(words, ['Washer · Room: Laundry → Kitchen', `Buttons · ${before.actions![0]!.name} · Needs a second tap: ${before.actions![0]!.confirm ? 'yes' : 'nothing'} → yes`]);
});

const FOUND: SetupHass = {
  states: { 'lock.back': state('Back door', 'locked'), 'vacuum.dusty': state('Dusty', 'docked'), 'sensor.dusty_battery': state('Dusty battery', '80', { device_class: 'battery' }) },
  entities: { 'lock.back': { device_id: 'lock' }, 'vacuum.dusty': { device_id: 'dusty' }, 'sensor.dusty_battery': { device_id: 'dusty' } },
  devices: { lock: { name: 'Back door', area_id: 'hall' }, dusty: { name: 'Dusty' } }, areas: { hall: { name: 'Hall' } },
};

test('a device is added from what Home Assistant has, with its room and its entities, or by its kind', () => {
  const form = new DevicesForm({ version: 2, rooms: { hall: { area: 'hall' } } }, FOUND);
  form.act({ do: 'add' });
  assert.match(textOf(form.html()), /Found in Home Assistant.*Back door.*Dusty.*Or choose what it is/s);
  form.act({ do: 'found', kind: 'lock', entity: 'lock.back' });
  form.act({ do: 'add' });
  assert.doesNotMatch(textOf(form.html()), /data-entity=lock\.back/, 'it is there already');
  form.act({ do: 'found', kind: 'vacuum', entity: 'vacuum.dusty' });
  assert.deepEqual(form.settings().devices, [
    { id: 'back-door', name: 'Back door', kind: 'lock', room: 'hall', entity: 'lock.back' },
    { id: 'dusty', name: 'Dusty', kind: 'vacuum', entity: 'vacuum.dusty', entities: { battery: 'sensor.dusty_battery' } },
  ]);
  assert.deepEqual(readHome(form.settings(), { areas: FOUND.areas }).problems, []);
  form.act({ do: 'kind', kind: 'appliance' });
  assert.ok(form.lacks, 'its entity');
  type(form, 'devices/2/type', 'dryer');
  form.act({ do: 'f-choose', at: 'devices/2/entity', value: 'sensor.dryer' });
  assert.equal(form.lacks, '');
  form.act({ do: 'sort', at: 'devices', n: '2', to: '1' });
  form.act({ do: 'delete', n: '0' });
  assert.deepEqual(form.settings().devices!.map(({ kind }) => kind), ['appliance', 'vacuum']);
  // From the list of what could be added it is there at once.
  assert.equal(new DevicesForm({ version: 2, rooms: {} }, FOUND, 'lock.back').settings().devices!.length, 1);
});

test('the entities of a device are filled in from Home Assistant, and one of no kind has names of its own', () => {
  const devices = [{ id: 'dusty', kind: 'vacuum', entity: 'vacuum.dusty' }, { id: 'mower', kind: 'other', entity: 'lawn_mower.green' }] as Settings['devices'];
  const { now, fields, type } = fieldsOn({ version: 2, rooms: { hall: { name: 'Hall' } }, devices }, FOUND);
  assert.match(textOf(fields.html('devices/0')), /Fill in what Home Assistant has: 1.*Battery in percent/s);
  fields.act({ do: 'f-roles', at: 'devices/0/entities' });
  assert.deepEqual(valueAt(now.settings, 'devices/0/entities'), { battery: 'sensor.dusty_battery' });
  type('devices/0/rooms/hall', '12');
  assert.deepEqual(valueAt(now.settings, 'devices/0/rooms'), { hall: 12 });
  type('devices/0/rooms/hall', '');
  assert.equal(valueAt(now.settings, 'devices/0/rooms'), undefined);
  type('f-fresh', 'Blade hours');
  fields.act({ do: 'f-free', at: 'devices/1/entities' });
  assert.equal(fields.open, 'devices/1/entities/blade_hours');
  fields.act({ do: 'f-choose', at: 'devices/1/entities/blade_hours', value: 'sensor.blade' });
  assert.deepEqual(valueAt(now.settings, 'devices/1/entities'), { blade_hours: 'sensor.blade' });
  fields.act({ do: 'f-clear', at: 'devices/1/entities/blade_hours' });
  assert.equal(valueAt(now.settings, 'devices/1/entities'), undefined);
});

test('the TV of the films can go, and the films stay', () => {
  const set = example(), tv = set.devices!.findIndex(({ kind }) => kind === 'tv'), { id } = set.devices![tv]!;
  set.films = { tv: id, lamps: [{ id: 'sofa', name: 'Sofa', lights: ['light.sofa'], film: 5, intermission: 30 }], script: 'script.film', saved: 'scene.film' };
  const form = new DevicesForm(set, {});
  form.act({ do: 'delete', n: String(tv) });
  assert.ok(!('tv' in form.settings().films!));
  assert.deepEqual(readHome(form.settings()).problems, []);
});

test('films are set up by hand, and a group of lamps keeps the ID that it got', () => {
  const form = new FilmsForm({ version: 2, rooms: { den: { name: 'Den' } } }, {});
  form.act({ do: 'start' });
  for (const [at, value] of [['script', 'script.film'], ['saved', 'scene.before_film']] as const) form.act({ do: 'f-choose', at: `films/${at}`, value });
  form.act({ do: 'f-add', at: 'films/lamps' });
  type(form, 'films/lamps/0/name', 'By the sofa');
  form.act({ do: 'f-choose', at: 'films/lamps/0/lights', value: 'light.sofa' });
  type(form, 'films/lamps/0/film', '5');
  type(form, 'films/lamps/0/intermission', '30');
  assert.deepEqual(form.settings().films, {
    script: 'script.film', saved: 'scene.before_film', lamps: [{ name: 'By the sofa', lights: ['light.sofa'], film: 5, intermission: 30, id: 'by-the-sofa' }],
  });
  assert.deepEqual(readHome(form.settings()).problems, []);
  const again = new FilmsForm(form.settings(), {});
  type(again, 'films/lamps/0/name', 'Couch');
  assert.equal(again.settings().films!.lamps![0]!.id, 'by-the-sofa');
  again.act({ do: 'end' });
  assert.deepEqual(again.settings(), { version: 2, rooms: { den: { name: 'Den' } } });
});

test('the home has its language and its rooms their order', () => {
  const home = new HomeForm(example(), {});
  type(home, 'home/language', 'is');
  type(home, 'home/clock', '12');
  type(home, 'home/outside', '');
  assert.deepEqual([home.settings().home!.language, home.settings().home!.clock, home.settings().home!.outside], ['is', '12', undefined]);
  const order = new RoomsForm(example(), {}), [first, second] = Object.keys(example().rooms);
  order.act({ do: 'sort', at: 'rooms', n: '0', to: '1' });
  assert.deepEqual(Object.keys(order.settings().rooms).slice(0, 2), [second, first]);
  assert.ok(order.changed);
});

test('a room that goes takes along whatever names it, and nothing else', () => {
  const set = example();
  set.actions = [{ name: 'Read', run: 'script.read', rooms: ['living'] }, { name: 'Night', run: 'script.night', rooms: ['living', 'bedroom'] }];
  set.home = { ...set.home, main_room: 'living' };
  const after = withoutRoom(set, 'living');
  assert.deepEqual(readHome(after).problems, [], 'what is left can be saved');
  assert.ok(!JSON.stringify(after).includes('"living"'));
  assert.equal(after.devices!.length, set.devices!.length);
  assert.deepEqual(after.actions!.map(({ rooms, show }) => [rooms, show]), [[undefined, ['map']], [['bedroom'], undefined]], 'its own button doesn’t come to the other rooms');
  assert.ok('living' in set.rooms);
});

test('what stands below a field is short: at most two sentences, and no more than fit on two lines of a phone', () => {
  type Any = { hint?: string; inside?: Record<string, Any> };
  const hints = (all: Record<string, Any>): string[] => Object.values(all).flatMap(({ hint, inside }) => [...(hint ? [hint] : []), ...(inside ? hints(inside) : [])]);
  const all = hints(SETTINGS as unknown as Record<string, Any>);
  assert.ok(all.length > 40);
  assert.deepEqual([...new Set(all.filter((hint) => hint.length > 105 || (hint.match(/[.:] [A-Z“]/g)?.length ?? 0) > 1))], []);
});
