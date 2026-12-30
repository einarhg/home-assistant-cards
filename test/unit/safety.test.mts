// What protects a home reads the same on every screen, and nothing that is silent looks safe or open.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coverName, coversName } from '../../src/devices/cover.ts';
import { dangerOf, detectorsOf } from '../../src/devices/detector.ts';
import { heaterIcon } from '../../src/devices/heater/heater.ts';
import { readLock } from '../../src/devices/lock.ts';
import { homeFacts } from '../../src/features/warnings/facts.ts';
import { summaryLine } from '../../src/features/warnings/summary.ts';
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
  assert.equal(dangerOf(deadly, all)?.text, 'Smoke detected · Hall, Carbon monoxide detected');
  assert.deepEqual(detectorsOf(undefined, all).map(({ says }) => says), ['offline', 'offline', 'offline', 'offline']);
});

test('an open door is a warning, unless it is one inside', () => {
  const doors = home([{ id: 'f', kind: 'door', name: 'Front door', entity: 'binary_sensor.f' }, { id: 'c', kind: 'door', name: 'Closet', entity: 'binary_sensor.c', inside: true }]);
  const open = states({ 'binary_sensor.f': 'on', 'binary_sensor.c': 'on' });
  assert.deepEqual(warnings(open, doors).map(({ text }) => text), ['Front door open']);
  assert.deepEqual(homeFacts(open, doors).map(({ text }) => text).filter((text) => text.endsWith(' open')), ['Front door open']);
});

/** A home with everything that guards one, closed and answering. `says`: its headline when some of it is different. */
const guarded = home([
  { id: 'door', kind: 'door', name: 'Entry', entity: 'binary_sensor.d' }, { id: 'lock', kind: 'lock', name: 'Back lock', entity: 'lock.l' }, { id: 'smoke', kind: 'smoke', entity: 'binary_sensor.s' },
  { id: 'panel', kind: 'other', name: 'House alarm', entity: 'alarm_control_panel.a' }, { id: 'garage', kind: 'other', name: 'Garage', entity: 'cover.g' }, { id: 'mower', kind: 'other', name: 'Mower', entity: 'lawn_mower.m' },
]);
const says = (changes: Record<string, string>) => {
  const hass = states({ 'binary_sensor.d': 'off', 'lock.l': 'locked', 'binary_sensor.s': 'off', 'alarm_control_panel.a': 'armed_night', 'cover.g': 'closed', 'lawn_mower.m': 'docked', ...changes });
  return summaryLine(hass, guarded, { hour: 14, warnings: warnings(hass, guarded), lights: 0, forecast: [], roomOf: () => '' }).text;
};

test('an alarm system that goes off, waits for its code or doesn’t answer is said first, before an open door', () => {
  const open = { 'binary_sensor.d': 'on' };
  assert.equal(says({ 'alarm_control_panel.a': 'triggered', ...open }), 'House alarm · Triggered (+1 more).');
  assert.equal(says({ 'alarm_control_panel.a': 'pending', ...open }), 'House alarm · Pending (+1 more).');
  for (const silent of ['unavailable', 'unknown']) assert.equal(says({ 'alarm_control_panel.a': silent }), 'House alarm · Offline.');
  const [danger] = warnings(states({ 'alarm_control_panel.a': 'triggered' }), home([{ id: 'p', kind: 'other', name: 'House alarm', entity: 'alarm_control_panel.a' }]));
  assert.deepEqual([danger?.level, danger?.icon], [3, 'mdi:shield-home'], 'a danger like a leak');
});

test('two dangers at once are both named, and the others counted', () => {
  assert.equal(says({ 'alarm_control_panel.a': 'triggered', 'binary_sensor.s': 'on' }), 'Smoke detected, House alarm · Triggered.');
  assert.equal(says({ 'alarm_control_panel.a': 'triggered', 'binary_sensor.s': 'on', 'binary_sensor.d': 'on' }), 'Smoke detected, House alarm · Triggered (+1 more).');
});

test('a lock that doesn’t answer is a warning at once, as a door’s sensor is', () => {
  for (const silent of ['unavailable', 'unknown']) assert.equal(says({ 'lock.l': silent }), 'Back lock offline.');
});

test('all is quiet only while everything that guards the home answers, and is locked or closed', () => {
  assert.equal(says({}), 'Good afternoon. All quiet.');
  for (const calm of ['disarmed', 'armed_away', 'armed_home', 'armed_vacation']) assert.equal(says({ 'alarm_control_panel.a': calm }), 'Good afternoon. All quiet.');
  assert.equal(says({ 'lawn_mower.m': 'unavailable' }), 'Good afternoon. All quiet.', 'a mower guards nothing');
  for (const changes of [{ 'lock.l': 'unlocked' }, { 'lock.l': 'unlocking' }, { 'cover.g': 'open' }, { 'cover.g': 'opening' }, { 'cover.g': 'unavailable' },
    { 'alarm_control_panel.a': 'arming' }, { 'alarm_control_panel.a': 'disarming' },
    { 'alarm_control_panel.a': 'armed_custom_bypass' }] as Record<string, string>[]) assert.equal(says(changes), 'Good afternoon.', JSON.stringify(changes));
});

test('a window that has to be closed keeps a home from being quiet, and one that only shows in its room doesn’t', () => {
  const line = (tab: object) => {
    const one = home([{ id: 'w', kind: 'other', name: 'Window', entity: 'binary_sensor.w', ...tab }]);
    const hass = { states: { 'binary_sensor.w': { state: 'on', attributes: { device_class: 'window' } } } };
    return summaryLine(hass, one, { hour: 14, warnings: warnings(hass, one), lights: 0, forecast: [], roomOf: () => '' }).text;
  };
  assert.deepEqual([line({}), line({ tab: 'energy' }), line({ tab: 'security' })], ['Good afternoon. All quiet.', 'Good afternoon. All quiet.', 'Good afternoon.']);
});

test('what guards a home and says nothing keeps it from being quiet, also when it is gone from Home Assistant', () => {
  const line = (entity: string, state: object | undefined, about: object = { tab: 'security' }) => {
    const one = home([{ id: 'g', kind: 'other', name: 'Guard', entity, ...about }]), hass = { states: state ? { [entity]: state } : {} } as never;
    return summaryLine(hass, one, { hour: 14, warnings: warnings(hass, one), lights: 0, forecast: [], roomOf: () => '' }).text;
  };
  const window = (state: string) => ({ state, attributes: { device_class: 'window' } }), quiet = 'Good afternoon. All quiet.';
  assert.deepEqual(['off', 'on', 'unavailable', 'unknown'].map((state) => line('binary_sensor.g', window(state))), [quiet, 'Good afternoon.', 'Good afternoon.', 'Good afternoon.']);
  assert.equal(line('binary_sensor.g', undefined), 'Good afternoon.', 'without it nobody knows what it was');
  assert.equal(line('camera.g', { state: 'unavailable', attributes: {} }), 'Good afternoon.');
  assert.equal(line('event.g', { state: 'unknown', attributes: {} }), quiet, 'a bell that nobody has rung is there');
  assert.equal(line('binary_sensor.g', window('unavailable'), {}), quiet, 'one that only shows in its room guards nothing');
  for (const about of [{ tab: 'security' }, {}]) assert.equal(line('siren.g', { state: 'on', attributes: {} }, about), 'Guard · Sounding.', 'a siren is heard wherever it is in the settings');
  assert.equal(line('siren.g', { state: 'off', attributes: {} }), quiet);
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
