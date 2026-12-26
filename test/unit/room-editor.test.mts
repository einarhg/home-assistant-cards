import assert from 'node:assert/strict';
import test from 'node:test';
import { RoomEditor } from '../../src/features/setup/room-editor.ts';
import type { Settings } from '../../src/home/settings.ts';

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
