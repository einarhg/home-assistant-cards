import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readHome } from '../../src/home/home.ts';
import { activeModules, loadModules, modulesFor, useModules } from '../../src/home/modules.ts';
import { lampsOf } from '../../src/devices/light/room-lights.ts';
import { controlsOf, setCall } from '../../src/devices/other/controls.ts';
import { libraryOf } from '../../src/devices/player/index.ts';
import { DeviceControls } from '../../src/features/device-list/actions.ts';
import { ButtonsForm } from '../../src/features/setup/buttons-form.ts';
import { DevicesForm } from '../../src/features/setup/devices-form.ts';
import { offersOf } from '../../src/features/setup/device-finder.ts';
import { draft } from '../../src/features/setup/draft.ts';
import { ConfirmTap } from '../../src/ui/confirm-tap.ts';
import { isCalm } from '../../src/features/warnings/warnings.ts';
import { inspectCandidate } from '../../src/features/setup/inspect.ts';
import { differences, revert } from '../../src/features/setup/merge.ts';
import { tabsOf } from '../../src/home/tabs.ts';
import { mentions } from '../../src/home/used.ts';
import { powerSample } from '../../src/core/power.ts';

const device = { kind: 'other', id: 'pump', entity: 'sensor.draw', module: 'custom', tab: 'energy' };
const section = { name: 'Equipment', devices: ['pump'], actions: ['water'] };
const group = { id: 'garden', name: 'Garden', map: true, sections: [section] };
const base = {
  version: 2, rooms: {}, devices: [device], actions: [{ id: 'water', run: 'script.water', name: 'Water' }],
  home: { collections: [group], tabs: ['home', 'energy'] }, modules: { custom: 'export default () => ({})', unused: 'export default () => ({})' },
};

test('collections reuse devices and actions and only load referenced modules', () => {
  const { home, errors } = inspectCandidate(base);
  assert.deepEqual(errors, []);
  assert.deepEqual(tabsOf(home!), ['home', 'energy', 'garden']);
  assert.equal(home!.devices.length, 1);
  assert.deepEqual(Object.keys(activeModules(base)), ['custom']);
  assert.ok(inspectCandidate({ ...base, devices: [] }).errors.some(e => e.path.includes('devices')));
  assert.ok(inspectCandidate({ ...base, actions: [] }).errors.some(e => e.path.includes('actions')));
  assert.ok(inspectCandidate({ ...base, home: { collections: [{ ...group, id: 'energy' }] } }).errors.length);
});

test('private role domains and bounds are validated without execution', () => {
  const spec = { id: 'custom', kind: 'other', roles: [{ id: 'reading', domain: 'sensor', required: true }], parameters: [{ id: 'limit', max: 10 }] };
  const probe = (value: number, reading: string) => inspectCandidate({
    ...base, home: { adapters: [spec] }, devices: [{ ...device, entities: { reading }, parameters: [{ id: 'limit', value }] }],
  });
  assert.deepEqual(probe(9, 'sensor.r').errors, []);
  assert.ok(probe(11, 'sensor.r').errors.length);
  assert.ok(probe(9, 'switch.r').errors.length);
  assert.deepEqual(mentions({ controls: { name: 'switch.x' } }), [{ path: 'controls.name', entity: 'switch.x' }]);
});

test('an unavailable security aggregate cannot establish all quiet', async t => {
  const settings = { version: 2, rooms: {}, devices: [{ ...device, tab: 'security' }] };
  useModules(await modulesFor(settings));
  t.after(() => useModules(new Map()));
  assert.equal(isCalm({ states: { 'sensor.draw': { state: 'off', attributes: {} } } } as never, readHome(settings).home!), false);
});

test('extra lights alone are part of whole-home commands', () => {
  const { home } = readHome({ version: 2, rooms: { study: { name: 'Study', more_lights: ['light.desk'] } } });
  assert.deepEqual(lampsOf({}, home!).flatMap(l => l.lights), ['light.desk']);
});

test('order and value changes can be reverted independently', () => {
  const a = [{ id: 'one' }, { id: 'two' }], b = [{ id: 'two', name: 'New' }, { id: 'one' }];
  const changes = differences(a, b);
  assert.equal(changes.length, 2);
  assert.deepEqual(revert(a, b, changes.find(c => c.order)!), [b[1], b[0]]);
  assert.deepEqual(revert(a, b, changes.find(c => !c.order)!), [a[1], a[0]]);
});

test('numeric controls reject misaligned steps and power samples scale once', () => {
  const hass = { states: { 'number.limit': { state: '9', attributes: { min: 0, max: 10, step: 3 } },
    'sensor.draw': { state: '2.4', attributes: { unit_of_measurement: 'kW' } } } } as never;
  assert.equal(setCall(hass, { ...device, name: 'Pump', controls: { limit: 'number.limit' } } as never, 'limit', '10'), undefined);
  assert.equal(powerSample(hass, 'sensor.draw', '2.4'), 2400);
});

test('a number at its highest value never goes down with a tap on higher', () => {
  const at = (state: string) => controlsOf({ states: { 'number.limit': { state, attributes: { min: 0, max: 100, step: 3 } } } } as never,
    { ...device, name: 'Pump', controls: { limit: 'number.limit' } } as never)[0]!;
  const ends = (state: string) => { const one = at(state); return one.is === 'number' && [one.down, one.up]; };
  assert.deepEqual(ends('100'), ['93', undefined]);
  assert.deepEqual(ends('99'), ['93', undefined]);
  assert.deepEqual(ends('0'), [undefined, '6']);
});

test('a private library that fails to play or move sends nothing else', async t => {
  useModules(await loadModules({ 'music-assistant': 'export default () => ({ play() { throw new Error("no") } })' }));
  t.after(() => useModules(new Map()));
  const library = libraryOf({ module: 'music-assistant' })!;
  assert.throws(() => library.play('media_player.a', { title: 'A', media_content_id: 'a', media_content_type: 'track' }, false), /no/);
});

test('a module that fails during a tap leaves the button of the basics unpressed', async t => {
  const settings = { version: 2, rooms: {}, modules: { custom: 'export default () => ({ buttons() { throw new Error("no") } })' },
    devices: [{ id: 'pump', kind: 'other', entity: 'sensor.pump', module: 'custom', entities: { start: 'button.pump_start' } }] };
  useModules(await modulesFor(settings));
  t.after(() => useModules(new Map()));
  const { home } = readHome(settings), calls: unknown[] = [];
  const hass = { states: { 'sensor.pump': { state: 'idle', attributes: {} }, 'button.pump_start': { state: 'unknown', attributes: {} } } };
  const card = Object.assign(new EventTarget(), {
    home: home!, hass, isConnected: true, redraw() {}, report: async () => {}, call: async (...call: unknown[]) => { calls.push(call); return true; },
  });
  const controls = new DeviceControls(card as never, new ConfirmTap(() => {}));
  controls.press('pump', 'start');
  assert.deepEqual(calls, []);
  controls.press('pump', 'start');
  assert.deepEqual(calls, [], 'the button that shows by then asks for a second tap');
  controls.press('pump', 'start');
  assert.equal(calls.length, 1);
});

const found = (all: Record<string, { platform: string; device: string; state?: string; class?: string }>, names: Record<string, string>) => ({
  states: Object.fromEntries(Object.entries(all).map(([id, one]) => [id, { state: one.state ?? 'idle', attributes: { device_class: one.class } }])),
  entities: Object.fromEntries(Object.entries(all).map(([id, one]) => [id, { platform: one.platform, device_id: one.device }])),
  devices: Object.fromEntries(Object.entries(names).map(([id, name]) => [id, { name }])), areas: {},
}) as never;

test('each camera of a recorder is offered once', () => {
  const camera = { platform: 'recorder', device: 'nvr' };
  const hass = found({ 'camera.a': camera, 'camera.b': camera, 'camera.c': camera }, { nvr: 'Recorder' });
  const offers = offersOf(hass, { version: 2, rooms: {} });
  assert.deepEqual(offers.map(({ as }) => as?.entity), ['camera.a', 'camera.b', 'camera.c']);
  assert.ok(offers.every(({ as }) => as?.kind === 'camera'));
});

test('a speaker that the music library has too is there once, and any other one stays', () => {
  const hass = found({
    'media_player.kitchen': { platform: 'sonos', device: 'a', class: 'speaker' }, 'media_player.kitchen_2': { platform: 'music_assistant', device: 'b', class: 'speaker' },
    'media_player.shed': { platform: 'cast', device: 'c', class: 'speaker' },
  }, { a: 'Kitchen', b: 'Kitchen', c: 'Shed' });
  assert.deepEqual(draft(hass).settings.devices?.map(({ entity }) => entity), ['media_player.kitchen_2', 'media_player.shed']);
});

test('a reading of an unusual kind is pointed out and does not keep a home from being saved', () => {
  const washer = (entities: object) => inspectCandidate({ version: 2, rooms: {},
    devices: [{ id: 'w', kind: 'appliance', type: 'washer', entity: 'sensor.w', module: 'home-connect', entities }] });
  const reading = washer({ progress: 'input_number.w' }), command = washer({ start: 'script.w' });
  assert.deepEqual([reading.errors.length, reading.warnings.length, reading.checks.roles], [0, 1, 'failed']);
  assert.equal(command.errors[0]?.code, 'role_domain');
});

test('mistakes name the exact place and what is known there', () => {
  const { errors } = inspectCandidate({ ...base, home: {}, devices: [{ ...device, parameters: [{ id: 'limit', value: 1 }] }] });
  assert.deepEqual(errors.map(({ path }) => path), ['devices[0].parameters[0].id']);
  const { errors: gone } = inspectCandidate({ ...base, devices: [] });
  assert.deepEqual(gone.map(({ path, message }) => [path, message]), [['home.collections[0].sections[0].devices[0]', '"pump" is missing']]);
});

test('a device or button that is deleted leaves the collections too', () => {
  const settings = structuredClone(base) as never;
  const devices = new DevicesForm(settings, { states: {} } as never), buttons = new ButtonsForm(settings, { states: {} } as never);
  devices.act({ do: 'delete', n: '0' });
  buttons.act({ do: 'delete', n: '0' });
  for (const form of [devices, buttons]) assert.deepEqual(readHome(form.settings()).problems, []);
});
