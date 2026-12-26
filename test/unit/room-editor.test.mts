import assert from 'node:assert/strict';
import test from 'node:test';
import { RoomEditor } from '../../src/features/setup/room-editor.ts';
import type { Settings } from '../../src/home/settings.ts';
import { textOf } from './text-of.mts';

test('a new room cannot replace one with the same name and needs a nonblank name', () => {
  const source: Settings = { version: 2, rooms: { den: { name: 'Den', light: 'light.reading' } } };
  const editor = new RoomEditor(source, '', {});
  editor.input('name', '  ');
  assert.ok(editor.needsName);
  editor.input('name', 'Den');
  editor.input('light', 'switch.lamp');
  assert.deepEqual(editor.settings().rooms, {
    den: { name: 'Den', light: 'light.reading' }, 'den-2': { name: 'Den', light: 'switch.lamp' },
  });
  assert.deepEqual(Object.keys(source.rooms), ['den']);
});

test('an area can supply the name and sensor again without dropping offline lights or unrelated settings', () => {
  const source: Settings = { version: 2, rooms: {
    quiet: { area: 'study', name: 'Office', temperature: 'sensor.desk', light: 'light.offline', more_lights: ['switch.extra'] },
  }, modules: { sample: 'export default () => ({})' } };
  const before = structuredClone(source);
  const editor = new RoomEditor(source, 'quiet', {});
  editor.input('name', '');
  editor.input('temperature', '');
  editor.input('area', 'unknown');
  assert.ok(!editor.needsName);
  assert.deepEqual(editor.settings(), { ...source, rooms: { quiet: { area: 'study', light: 'light.offline', more_lights: ['switch.extra'] } } });
  assert.deepEqual(source, before);
  editor.input('name', 'Office');
  editor.input('temperature', 'sensor.desk');
  assert.ok(!editor.changed);
});

test('a light is taken out of the room’s power button with a tick, and what somebody else saved meanwhile stays', () => {
  const light = (name: string, state = 'on') => ({ state, attributes: { friendly_name: name } });
  const states = { 'light.lamp': light('Lamp'), 'light.tank_1': light('Tank 1', 'off'), 'light.tank_2': light('Tank 2'), 'switch.tree': light('Tree') };
  const source: Settings = { version: 2, rooms: { den: { name: 'Den', light: 'light.lamp', more_lights: ['light.tank_1', 'light.tank_2', 'switch.tree'] } } };
  const editor = new RoomEditor(source, 'den', { states });
  assert.match(textOf(editor.form()), /Lights that go with its power button.*Lamp.*Tank.*Tree/s);
  assert.ok(!editor.changed);
  editor.goes(['light.tank_1', 'light.tank_2'], false);
  editor.goes(['switch.tree'], false);
  assert.deepEqual(editor.settings().rooms.den!.lights_apart, ['light.tank_1', 'light.tank_2', 'switch.tree']);
  assert.match(textOf(editor.form()), /Changes to review.*Tank: on its own.*Tree: on its own/s);
  editor.goes(['switch.tree'], true);
  editor.startFrom({ version: 2, rooms: { den: { ...source.rooms.den, icon: 'mdi:sofa', lights_apart: ['switch.tree'] } } });
  assert.deepEqual(editor.settings().rooms.den, { ...source.rooms.den, icon: 'mdi:sofa', lights_apart: ['switch.tree', 'light.tank_1', 'light.tank_2'] });
  editor.goes(['switch.tree'], true);
  editor.goes(['light.tank_1', 'light.tank_2'], true);
  assert.ok(!('lights_apart' in editor.settings().rooms.den!), 'nothing stays of it once all of them go with the button');
  assert.match(textOf(editor.form()), /Tree: with the room’s power button/);
});

const HOUSE = {
  states: {
    'light.lamp': { state: 'on', attributes: { friendly_name: 'Lamp' } }, 'light.lamp_2': { state: 'unavailable', attributes: { friendly_name: 'Lamp' } },
    'switch.fan': { state: 'off', attributes: { friendly_name: 'Fan' } },
    'climate.den': { state: 'heat', attributes: { friendly_name: 'Den heating', current_temperature: 20.5 } },
    'sensor.wall': { state: '21.3', attributes: { friendly_name: 'Wall', device_class: 'temperature', unit_of_measurement: '°C' } },
    'sensor.desk': { state: '22', attributes: { friendly_name: 'Desk', device_class: 'temperature', unit_of_measurement: '°C' } },
  },
  entities: { 'light.lamp': { area_id: 'den' }, 'climate.den': { area_id: 'den' }, 'sensor.desk': { area_id: 'den' } },
  areas: { den: { name: 'Den', temperature_entity_id: 'sensor.wall' }, attic: { name: 'Attic' } },
};

test('a new room takes what its area has, and says so among the changes', () => {
  const editor = new RoomEditor({ version: 2, rooms: {} }, '', HOUSE);
  editor.input('area', 'den');
  assert.ok(!editor.needsName);
  assert.equal(editor.savedId, 'den');
  // The area knows its temperature itself
  assert.deepEqual(editor.settings().rooms, { den: { area: 'den', light: 'light.lamp', climate: 'climate.den' } });
  const text = textOf(editor.form());
  assert.match(text, /Changes to review.*Area in Home Assistant · None → Den.*Light or switch · None → Lamp · On · light\.lamp/s);
  assert.match(text, /As the area: Wall · 21\.3 °C · sensor\.wall/);
});

test('each choice says what it is now, so that two with one name, one that is offline and one that is gone look different', () => {
  const editor = new RoomEditor({ version: 2, rooms: { den: { area: 'den', light: 'light.gone' }, attic: { name: 'Attic', light: 'light.lamp' } } }, 'den', HOUSE);
  const text = textOf(editor.form());
  for (const says of ['Lamp · On · light.lamp', 'Lamp · Offline · light.lamp_2', 'light.gone · Not in Home Assistant', 'Fan · Off · switch.fan', 'Den heating · 20.5°']) {
    assert.ok(text.includes(says), `${says} isn’t in ${text}`);
  }
  assert.ok(text.indexOf('light.lamp') < text.indexOf('light.lamp_2'), 'what is in the area comes first');
  assert.doesNotMatch(text, /The same light as/);
  editor.input('light', 'light.lamp');
  assert.match(textOf(editor.form()), /The same light as Attic/);
});

test('what somebody else saved meanwhile is taken in, and what was changed here stays on top', () => {
  const editor = new RoomEditor({ version: 2, rooms: { den: { name: 'Den', light: 'light.lamp' } } }, 'den', HOUSE);
  editor.input('name', 'Study');
  editor.startFrom({ version: 2, rooms: { den: { name: 'Library', light: 'switch.fan' }, attic: { name: 'Attic' } } });
  assert.deepEqual(editor.settings().rooms, { den: { name: 'Study', light: 'switch.fan' }, attic: { name: 'Attic' } });
  assert.match(textOf(editor.form()), /Room name · Library → Study/);
});
