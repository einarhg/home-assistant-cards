// What protects a home reads the same on every screen, and nothing that is silent looks safe or open.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coverName, coversName } from '../../src/devices/cover.ts';
import { dangerOf, detectorsOf } from '../../src/devices/detector.ts';
import { heaterIcon } from '../../src/devices/heater.ts';
import { readLock } from '../../src/devices/lock.ts';
import { homeFacts } from '../../src/features/warnings/facts.ts';
import { warnings } from '../../src/features/warnings/warnings.ts';
import type { Settings } from '../../config/load.mts';
import { devicesOf, readHome } from '../../src/home/home.ts';

const home = (devices: unknown[]) => readHome({ version: 2, rooms: { cellar: { name: 'Cellar' }, hall: { name: 'Hall' } }, devices } as unknown as Settings).home!;
const states = (all: Record<string, string>, attributes = {}) => ({ states: Object.fromEntries(Object.entries(all).map(([id, state]) => [id, { state, attributes }])) });

test('a lock that does not answer never looks unlocked', () => {
  const look = (state?: string) => { const { icon, tone, word } = readLock(state ? states({ 'lock.a': state }) : undefined, { entity: 'lock.a' }); return [icon, tone, word]; };
  assert.deepEqual(look('locked'), ['mdi:lock', 'good', 'locked']);
  assert.deepEqual(look('unlocked'), ['mdi:lock-open-variant', 'warn', 'unlocked']);
  for (const silent of ['unavailable', 'unknown', undefined]) assert.deepEqual(look(silent), ['mdi:lock-question', 'warn', 'offline']);
  assert.deepEqual(look('jammed'), ['mdi:lock-alert', 'bad', 'jammed']);
  assert.deepEqual(look('unlocking'), ['mdi:lock-clock', '', 'unlocking…']);
});

test('gas and leaks are dangers like smoke, and only what is deadly covers a screen', () => {
  const all = home([
    { id: 's', kind: 'smoke', entity: 'binary_sensor.s', room: 'hall' }, { id: 'c', kind: 'carbon-monoxide', entity: 'binary_sensor.c' },
    { id: 'l1', kind: 'leak', entity: 'binary_sensor.l1', room: 'cellar' }, { id: 'l2', kind: 'leak', entity: 'binary_sensor.l2', room: 'hall' },
  ]);
  const quiet = states({ 'binary_sensor.s': 'off', 'binary_sensor.c': 'off', 'binary_sensor.l1': 'off', 'binary_sensor.l2': 'off' });
  assert.deepEqual([warnings(quiet, all), dangerOf(quiet, all)], [[], null]);
  const leak = states({ 'binary_sensor.s': 'off', 'binary_sensor.c': 'off', 'binary_sensor.l1': 'on', 'binary_sensor.l2': 'unavailable' });
  assert.deepEqual(warnings(leak, all).map(({ level, text }) => [level, text]), [[3, 'Water leak detected · Cellar'], [2, 'Leak detector offline · Hall']]);
  assert.equal(dangerOf(leak, all), null);
  assert.ok(homeFacts(leak, all).some(({ text }) => text === 'Water leak detected · Cellar'));
  const deadly = states({ 'binary_sensor.s': 'on', 'binary_sensor.c': 'on', 'binary_sensor.l1': 'on', 'binary_sensor.l2': 'off' });
  assert.equal(dangerOf(deadly, all)?.text, 'Smoke detected, Carbon monoxide detected');
  assert.deepEqual(detectorsOf(undefined, all).map(({ says }) => says), ['offline', 'offline', 'offline', 'offline']);
});

test('an open door is a warning, unless it is one inside', () => {
  const doors = home([{ id: 'f', kind: 'door', name: 'Front door', entity: 'binary_sensor.f' }, { id: 'c', kind: 'door', name: 'Closet', entity: 'binary_sensor.c', inside: true }]);
  const open = states({ 'binary_sensor.f': 'on', 'binary_sensor.c': 'on' });
  assert.deepEqual(warnings(open, doors).map(({ text }) => text), ['Front door open']);
  assert.deepEqual(homeFacts(open, doors).map(({ text }) => text).filter((text) => text.endsWith(' open')), ['Front door open']);
});

test('covers and heaters are called what they are', () => {
  const hass = { states: { a: { state: 'open', attributes: { device_class: 'blind' } }, b: { state: 'open', attributes: { device_class: 'shutter' } }, c: { state: 'open' } } };
  assert.deepEqual([coversName(hass, ['a']), coversName(hass, ['a', 'b']), coversName(hass, ['c'])], ['Blinds', 'Covers', 'Curtains']);
  assert.deepEqual([heaterIcon({ entity: 'water_heater.a' }), heaterIcon({ entity: 'switch.tub' }), heaterIcon({ entity: 'switch.tub', icon: 'mdi:sauna' })], ['mdi:water-boiler', 'mdi:hot-tub', 'mdi:sauna']);
});

test('one without a name in the settings is called what it is too', () => {
  const hass = { states: { 'cover.a': { state: 'open', attributes: { device_class: 'blind' } }, 'cover.b': { state: 'open' } } };
  const covers = home([{ id: 'a', kind: 'cover', entity: 'cover.a' }, { id: 'b', kind: 'cover', entity: 'cover.b' }, { id: 'c', kind: 'cover', name: 'Skylight', entity: 'cover.a' }]);
  assert.deepEqual(devicesOf(covers, 'cover').map((cover) => coverName(hass, cover)), ['Blind', 'Curtain', 'Skylight']);
  const heaters = home([{ id: 'a', kind: 'heater', entity: 'water_heater.a' }, { id: 'b', kind: 'heater', entity: 'switch.b' }, { id: 'c', kind: 'heater', name: 'Sauna', entity: 'switch.c' }]);
  assert.deepEqual(devicesOf(heaters, 'heater').map(({ name }) => name), ['Water heater', 'Hot tub', 'Sauna']);
});
