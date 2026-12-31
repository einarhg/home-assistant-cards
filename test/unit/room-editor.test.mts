import assert from 'node:assert/strict';
import test from 'node:test';
import { RoomEditor } from '../../src/features/setup/room-editor.ts';
import type { Settings } from '../../src/home/settings.ts';
import { readHome } from '../../src/home/home.ts';
import { lightRow } from '../../src/devices/light/room-lights.ts';
import { roomLights } from '../../src/devices/light/lamps.ts';
import { textOf } from './text-of.mts';

test('a removal conflicts with edits to the room or new references, but not unrelated changes', () => {
  const source: Settings = { version: 2, rooms: { den: { name: 'Den' } } };
  const remove = () => {
    const edit = new RoomEditor(source, 'den', {});
    edit.act({ do: 'leave' });
    return edit;
  };
  for (const theirs of [{ ...source, rooms: { den: { name: 'Study', climate: 'climate.study' } } },
    { ...source, home: { main_room: 'den' } }]) {
    const edit = remove();
    assert.ok(edit.startFrom(theirs).length);
    edit.startFrom(theirs, 'theirs');
    assert.deepEqual(edit.settings(), theirs);
    assert.ok(!edit.changed);
    const mine = remove();
    mine.startFrom(theirs, 'mine');
    assert.deepEqual(mine.settings().rooms, {});
  }
  const both = remove();
  assert.deepEqual(both.startFrom({ version: 2, rooms: {} }), []);
  assert.ok(!both.changed);
  const independent = remove();
  assert.deepEqual(independent.startFrom({ ...source, rooms: { ...source.rooms, hall: { name: 'Hall' } } }), []);
  assert.deepEqual(independent.settings().rooms, { hall: { name: 'Hall' } });
});

test('restoring one member of an excluded group keeps its siblings out of room commands', () => {
  const group = (...entity_id: string[]) => ({ state: 'on', attributes: { entity_id } });
  const hass = { states: { 'light.outer': group('light.pair'), 'light.pair': group('light.desk', 'light.shelf'),
    'light.desk': { state: 'on', attributes: { friendly_name: 'Desk' } }, 'light.shelf': { state: 'on', attributes: { friendly_name: 'Shelf' } } } };
  const room = { name: 'Den', light: 'light.outer', lights_apart: ['light.outer', 'light.shelf', 'light.unknown'] };
  const base: Settings = { version: 2, rooms: { den: room } };
  const edit = new RoomEditor(base, 'den', hass);
  edit.goes(['light.desk'], true);
  for (const next of [base, { ...base, rooms: { den: { ...room, name: 'Study' } } }]) {
    edit.startFrom(next);
    assert.deepEqual(edit.settings().rooms.den!.lights_apart, ['light.shelf', 'light.unknown']);
    const { home } = readHome(edit.settings());
    const targets = roomLights(hass, lightRow(hass, home!, home!.rooms[0]!));
    assert.deepEqual(targets.off, ['light.desk']);
    hass.states['light.desk'].state = 'off';
    assert.deepEqual(roomLights(hass, lightRow(hass, home!, home!.rooms[0]!)).ids, ['light.desk']);
    hass.states['light.desk'].state = 'on';
  }
});

test('a new room cannot replace one with the same name and needs a nonblank name', () => {
  const source: Settings = { version: 2, rooms: { den: { name: 'Den', light: 'light.reading' } } };
  const editor = new RoomEditor(source, '', {});
  editor.set('name', '  ');
  assert.ok(editor.lacks);
  editor.set('name', 'Den');
  editor.set('light', 'switch.lamp');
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
  editor.set('name', '');
  editor.set('temperature', '');
  editor.set('area', 'unknown');
  assert.ok(!editor.lacks);
  assert.deepEqual(editor.settings(), { ...source, rooms: { quiet: { area: 'study', light: 'light.offline', more_lights: ['switch.extra'] } } });
  assert.deepEqual(source, before);
  editor.set('name', 'Office');
  editor.set('temperature', 'sensor.desk');
  assert.ok(!editor.changed);
});

test('a light is taken out of the room’s power button with a tick, and what somebody else saved meanwhile stays', () => {
  const light = (name: string, state = 'on') => ({ state, attributes: { friendly_name: name } });
  const states = { 'light.lamp': light('Lamp'), 'light.tank_1': light('Tank 1', 'off'), 'light.tank_2': light('Tank 2'), 'switch.tree': light('Tree') };
  const source: Settings = { version: 2, rooms: { den: { name: 'Den', light: 'light.lamp', more_lights: ['light.tank_1', 'light.tank_2', 'switch.tree'] } } };
  const editor = new RoomEditor(source, 'den', { states });
  assert.match(textOf(editor.html()), /Lights that go with its power button.*Lamp.*Tank.*Tree/s);
  assert.ok(!editor.changed);
  editor.goes(['light.tank_1', 'light.tank_2'], false);
  editor.goes(['switch.tree'], false);
  assert.deepEqual(editor.settings().rooms.den!.lights_apart, ['light.tank_1', 'light.tank_2', 'switch.tree']);
  assert.match(textOf(editor.review()!), /Changes to review.*Tank: on its own.*Tree: on its own/s);
  editor.goes(['switch.tree'], true);
  editor.startFrom({ version: 2, rooms: { den: { ...source.rooms.den, icon: 'mdi:sofa', lights_apart: ['switch.tree'] } } });
  assert.deepEqual(editor.settings().rooms.den, { ...source.rooms.den, icon: 'mdi:sofa', lights_apart: ['switch.tree', 'light.tank_1', 'light.tank_2'] });
  editor.goes(['switch.tree'], true);
  editor.goes(['light.tank_1', 'light.tank_2'], true);
  assert.ok(!('lights_apart' in editor.settings().rooms.den!), 'nothing stays of it once all of them go with the button');
  assert.match(textOf(editor.review()!), /Tree: with the room’s power button/);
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
  editor.set('area', 'den');
  assert.ok(!editor.lacks);
  assert.equal(editor.savedId, 'den');
  // The area knows its temperature itself
  assert.deepEqual(editor.settings().rooms, { den: { area: 'den', light: 'light.lamp', climate: 'climate.den' } });
  const text = textOf(editor.html()) + textOf(editor.review()!);
  assert.match(text, /Changes to review.*Area in Home Assistant · None → Den.*Light or switch · None → Lamp · On · light\.lamp/s);
  assert.match(text, /As the area: Wall · 21\.3 °C · sensor\.wall/);
});

test('each choice says what it is now, so that two with one name, one that is offline and one that is gone look different', () => {
  const editor = new RoomEditor({ version: 2, rooms: { den: { area: 'den', light: 'light.gone' }, attic: { name: 'Attic', light: 'light.lamp' } } }, 'den', HOUSE);
  assert.match(textOf(editor.html()), /light\.gone<small>Not in Home Assistant/);
  editor.act({ do: 'f-open', at: 'rooms/den/light' });
  const text = textOf(editor.html());
  for (const says of ['Lamp<small>On · light.lamp<', 'Lamp<small>Offline · light.lamp_2<', 'Fan<small>Off · switch.fan<']) {
    assert.ok(text.includes(says), `${says} isn’t in ${text}`);
  }
  editor.act({ do: 'f-open', at: 'rooms/den/climate' });
  assert.match(textOf(editor.html()), /Den heating<small>20\.5° · climate\.den/);
  assert.ok(text.indexOf('light.lamp') < text.indexOf('light.lamp_2'), 'what is in the area comes first');
  assert.doesNotMatch(text, /The same light as/);
  editor.set('light', 'light.lamp');
  assert.match(textOf(editor.html()), /The same light as Attic/);
});

test('what somebody else saved meanwhile is taken in, and what was changed here stays on top', () => {
  const editor = new RoomEditor({ version: 2, rooms: { den: { name: 'Den', light: 'light.lamp' } } }, 'den', HOUSE);
  editor.set('name', 'Study');
  const theirs: Settings = { version: 2, rooms: { den: { name: 'Library', light: 'switch.fan' }, attic: { name: 'Attic' } } };
  assert.deepEqual(editor.startFrom(theirs), [{ path: 'rooms.den.name', mine: 'Study', theirs: 'Library' }]);
  assert.deepEqual(editor.settings().rooms, { den: { name: 'Study', light: 'light.lamp' } }, 'nothing happens until somebody decides');
  assert.deepEqual(editor.startFrom(theirs, 'mine'), []);
  assert.deepEqual(editor.settings().rooms, { den: { name: 'Study', light: 'switch.fan' }, attic: { name: 'Attic' } });
  assert.match(textOf(editor.review()!), /Room name · Library → Study/);
});

test('a room that somebody else took out comes back only when somebody says so', () => {
  const without: Settings = { version: 2, rooms: { attic: { name: 'Attic' } } };
  const open = () => {
    const editor = new RoomEditor({ version: 2, rooms: { den: { name: 'Den' }, ...without.rooms } }, 'den', HOUSE);
    editor.set('name', 'Study');
    assert.deepEqual(editor.startFrom(without).map(({ path }) => path), ['rooms.den']);
    return editor;
  };
  const kept = open(), left = open();
  kept.startFrom(without, 'mine');
  assert.deepEqual(kept.settings().rooms.den, { name: 'Study' });
  left.startFrom(without, 'theirs');
  assert.deepEqual(left.settings(), without);
  assert.ok(left.lacks);
});

test('a new room follows its area until somebody picks something, and nothing stays of the area before', () => {
  const lit = (name: string) => ({ state: 'on', attributes: { friendly_name: name } });
  const hass = {
    states: { 'light.den': lit('Den lamp'), 'climate.den': lit('Den heating'), 'light.loft': lit('Loft lamp'), 'climate.loft': lit('Loft heating') },
    entities: { 'light.den': { area_id: 'den' }, 'climate.den': { area_id: 'den' }, 'light.loft': { area_id: 'loft' }, 'climate.loft': { area_id: 'loft' } },
    areas: { den: { name: 'Den' }, loft: { name: 'Loft' }, attic: { name: 'Attic' } },
  };
  const editor = new RoomEditor({ version: 2, rooms: {} }, '', hass);
  const after = (area: string) => {
    editor.set('area', area);
    return Object.values(editor.settings().rooms)[0];
  };
  const den = { area: 'den', light: 'light.den', climate: 'climate.den' }, loft = { area: 'loft', light: 'light.loft', climate: 'climate.loft' };
  assert.deepEqual(after('den'), den);
  assert.deepEqual(after('loft'), loft);
  assert.deepEqual(after('attic'), { area: 'attic' });
  assert.deepEqual(after('den'), den);
  assert.doesNotMatch(textOf(editor.html()), /another area/);
  // Picked by hand it stays, and the form says where it is.
  editor.set('climate', 'climate.loft');
  assert.deepEqual(after('attic'), { area: 'attic', climate: 'climate.loft' });
  assert.match(textOf(editor.html()), /this is in another area: Loft/);
  editor.set('climate', '');
  assert.deepEqual(after('den'), { area: 'den', light: 'light.den' }, 'none is a choice too');
});

test('a room whose only light is taken out of its button can have it back', () => {
  const editor = new RoomEditor({ version: 2, rooms: { den: { name: 'Den', light: 'light.lamp' } } }, 'den', HOUSE);
  assert.doesNotMatch(textOf(editor.html()), /Lights that go with its power button/);
  editor.goes(['light.lamp'], false);
  assert.match(textOf(editor.html()), /Lights that go with its power button.*the room has no power button/s);
  editor.goes(['light.lamp'], true);
  assert.ok(!editor.changed);
});
