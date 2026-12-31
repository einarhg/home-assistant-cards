// Collections and the contracts of private modules by hand: what somebody picks and types, and what comes of it in the settings.

import assert from 'node:assert/strict';
import test from 'node:test';
import { ButtonsForm } from '../../src/features/setup/buttons-form.ts';
import { CollectionsForm } from '../../src/features/setup/collections-form.ts';
import { DevicesForm } from '../../src/features/setup/devices-form.ts';
import { changesInWords } from '../../src/features/setup/fields/words.ts';
import type { FormField, SetupForm } from '../../src/features/setup/form.ts';
import { HomeForm } from '../../src/features/setup/home-form.ts';
import { differences } from '../../src/features/setup/merge.ts';
import { destination } from '../../src/features/setup/page/reveal.ts';
import { tasksHtml } from '../../src/features/setup/page/tasks.ts';
import { readHome } from '../../src/home/home.ts';
import type { Settings } from '../../src/home/settings.ts';
import { textOf } from './text-of.mts';

const type = (form: SetupForm, name: string, value: string, more: object = {}) => form.input({ name, value, dataset: {}, ...more } as unknown as FormField);
/** Picks one more for a list of devices or buttons. */
const pick = (form: SetupForm, name: string, value: string) => type(form, name, value, { dataset: { add: '1' } });
const home = (): Settings => ({
  version: 2, rooms: { shed: { name: 'Shed' } },
  devices: [{ id: 'pump', kind: 'other', name: 'Pump', room: 'shed', entity: 'sensor.pump' }, { id: 'gate', kind: 'lock', name: 'Gate', entity: 'lock.gate' }],
  actions: [{ name: 'Water', run: 'script.water' }, { name: 'Water!', run: 'script.water_more' }, { id: 'night', name: 'Good night', run: 'script.night' }],
});
const SECTION = 'home/collections/0/sections/0';
const collectionsOf = (form: SetupForm) => form.settings().home?.collections;

test('a collection is put together by hand, and a button gets its ID when it is picked', () => {
  const form = new CollectionsForm(home(), {});
  assert.match(textOf(form.html()), /Devices and buttons of your choice.*Add a collection/s);
  form.act({ do: 'add' });
  assert.ok(form.lacks);
  assert.equal(form.missingPath, 'home/collections/0/name');
  type(form, 'home/collections/0/name', 'Garden');
  assert.equal(form.missingPath, `${SECTION}/name`);
  // Its section is open already.
  assert.match(textOf(form.html()), /value=pump.*Pump · Shed.*value=gate.*Gate.*value=#0.*Water.*value=night.*Good night/s);
  type(form, `${SECTION}/name`, 'Irrigation');
  assert.equal(form.lacks, '');
  pick(form, `${SECTION}/devices`, 'gate');
  pick(form, `${SECTION}/devices`, 'pump');
  for (const button of ['#0', '#1', 'night']) pick(form, `${SECTION}/actions`, button);
  assert.doesNotMatch(textOf(form.html()), /<select/, 'nothing is left to pick');
  form.act({ do: 'sort', at: `${SECTION}/devices`, n: '1', to: '0' });
  form.act({ do: 'f-drop', at: `${SECTION}/actions/2` });
  form.act({ do: 'f-add', at: `${SECTION}/links` });
  type(form, `${SECTION}/links/0/name`, 'History');
  type(form, `${SECTION}/links/0/page`, '/garden/history');
  type(form, 'home/collections/0/map', 'on', { checked: true });
  assert.deepEqual(collectionsOf(form), [{
    map: true, name: 'Garden', id: 'garden',
    sections: [{ name: 'Irrigation', devices: ['pump', 'gate'], actions: ['water', 'water-2'], links: [{ name: 'History', page: '/garden/history' }] }],
  }]);
  assert.deepEqual(form.settings().actions!.map(({ id }) => id), ['water', 'water-2', 'night']);
  assert.deepEqual(readHome(form.settings()).problems, []);
  assert.match(textOf(form.html()), /<code>collection: garden<\/code>/, 'a card on another dashboard goes by its ID');
});

test('a collection keeps its ID, has none of the map’s own, and nothing is left of the last one', () => {
  const start = home();
  start.home = { collections: [{ id: 'garden', name: 'Garden', sections: [{ name: 'All', devices: ['pump'] }] }] };
  const form = new CollectionsForm(start, {});
  type(form, 'home/collections/0/name', 'Yard');
  form.act({ do: 'add' });
  type(form, 'home/collections/1/name', 'Energy');
  type(form, 'home/collections/1/sections/0/name', 'All');
  assert.deepEqual(collectionsOf(form)!.map(({ id, name }) => [id, name]), [['garden', 'Yard'], ['energy-2', 'Energy']]);
  assert.deepEqual(readHome(form.settings()).problems, []);
  form.act({ do: 'sort', at: 'home/collections', n: '1', to: '0' });
  assert.deepEqual(collectionsOf(form)!.map(({ name }) => name), ['Energy', 'Yard']);
  form.act({ do: 'delete', n: '0' });
  form.act({ do: 'delete', n: '0' });
  assert.deepEqual(form.settings(), home());
});

test('a new collection is a tab in a home with a floor plan, and only a list in one without', () => {
  const plan = { floors: [{ id: 'main', view: [0, 0, 9, 9], walls: { outer: [] }, rooms: {} }] } as unknown as Settings['plan'];
  for (const [settings, map] of [[home(), undefined], [{ ...home(), plan }, true]] as const) {
    const form = new CollectionsForm(settings as Settings, {});
    form.act({ do: 'add' });
    assert.equal(collectionsOf(form)![0]!.map, map);
  }
});

test('a device or a button that goes leaves the collections too, and what changes there has their names', () => {
  const start = home();
  start.home = { collections: [{ id: 'garden', name: 'Garden', sections: [{ name: 'All', devices: ['pump', 'gate'], actions: ['night'] }] }] };
  const devices = new DevicesForm(start, {}), buttons = new ButtonsForm(start, {}), form = new CollectionsForm(start, {});
  devices.act({ do: 'delete', n: '0' });
  assert.deepEqual(collectionsOf(devices)![0]!.sections[0]!.devices, ['gate']);
  buttons.act({ do: 'delete', n: '2' });
  assert.deepEqual(collectionsOf(buttons)![0]!.sections[0]!.actions, []);
  form.act({ do: 'f-drop', at: `${SECTION}/devices/1` });
  const changes = differences(start, form.settings());
  assert.deepEqual(changesInWords(start, form.settings(), {})(changes), [{ name: 'The home · Collections · Garden · Sections · All · Devices', before: 'Pump, Gate', after: 'Pump' }]);
  // The review leads to the field, by the place that it has in the list.
  assert.equal(destination(form, changes[0]!.steps.join('/')), `${SECTION}/devices`);
  assert.equal(destination(new HomeForm(start, {}), changes[0]!.steps.join('/')), '', 'General has no field for it');
});

test('what a private module takes is asked of a home that has one, and the field offers what there is', () => {
  const code = 'export default () => ({})', path = 'home/adapters/0';
  const find = (settings: Settings) => textOf(tasksHtml(readHome(settings).home, settings, 'module settings'));
  assert.doesNotMatch(textOf(new HomeForm(home(), {}).html()), /Module settings/);
  assert.doesNotMatch(find(home()), /data-topic=modules/);
  const start = { ...home(), modules: { 'my-pump': code, spare: code } };
  assert.match(find(start), /data-topic=modules/);
  const form = new HomeForm(start, {});
  form.act({ do: 'f-add', at: 'home/adapters' });
  type(form, `${path}/id`, 'my-pump');
  type(form, `${path}/kind`, 'other');
  assert.match(textOf(form.html()), /value=general[^>]*>The basics/);
  type(form, `${path}/base`, 'general');
  form.act({ do: 'f-add', at: `${path}/roles` });
  type(form, `${path}/roles/0/id`, 'flow');
  type(form, `${path}/roles/0/domain`, 'sensor');
  form.act({ do: 'f-add', at: `${path}/parameters` });
  type(form, `${path}/parameters/0/id`, 'limit');
  type(form, `${path}/parameters/0/max`, '10');
  assert.deepEqual(form.settings().home, { adapters: [{
    id: 'my-pump', kind: 'other', base: 'general', roles: [{ id: 'flow', domain: 'sensor' }], parameters: [{ id: 'limit', max: 10 }],
  }] });
  assert.deepEqual(readHome(form.settings()).problems, []);
  form.act({ do: 'f-item', at: path });
  form.act({ do: 'f-add', at: 'home/adapters' });
  const text = textOf(form.html());
  assert.match(text, /aria-expanded=false><span>my-pump<.*value=spare/s, 'each says which module it is for');
  assert.doesNotMatch(text, /value=my-pump/, 'and a module has one');
  // Another kind keeps the base only when it has one by that name.
  type(form, `${path}/kind`, 'vacuum');
  assert.equal(form.settings().home!.adapters![0]!.base, 'general');
  type(form, `${path}/kind`, 'film');
  assert.equal(form.settings().home!.adapters![0]!.base, undefined);
});
