// The counts on Security, and the warnings by how urgent they are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { HassStates } from '../../src/core/ha.ts';
import { detectorsOf } from '../../src/devices/detector.ts';
import { guards, isAtRest } from '../../src/features/warnings/guards.ts';
import { summaryLine } from '../../src/features/warnings/summary.ts';
import { byUrgency, isCalm, warnings } from '../../src/features/warnings/warnings.ts';
import { readHome } from '../../src/home/home.ts';

const home = (devices: unknown[]) => {
  const { home, problems } = readHome({ version: 2, rooms: { hall: { name: 'Hall', light: 'light.hall' }, cellar: { name: 'Cellar', light: 'light.cellar' } }, devices });
  assert.deepEqual(problems, []);
  return home!;
};
const states = (all: Record<string, string | [string, Record<string, unknown>]>): HassStates => ({
  states: Object.fromEntries(Object.entries(all).map(([id, one]) => {
    const [state, attributes] = typeof one === 'string' ? [one, {}] : one;
    return [id, { state, attributes, last_changed: '2026-12-01T00:00:00Z' }];
  })),
});
const said = (hass: HassStates, all: ReturnType<typeof home>) => guards(hass, all.devices).map(({ name, parts }) => `${name}: ${parts.map(({ text }) => text).join(', ')}`);

test('a detector says where it is once there is danger or it is silent, also a single one, and nothing is made up without a room', () => {
  const one = home([{ id: 's', kind: 'smoke', entity: 'binary_sensor.s', room: 'hall' }, { id: 'g', kind: 'gas', entity: 'binary_sensor.g' }]);
  const text = (state: string) => detectorsOf(states({ 'binary_sensor.s': state, 'binary_sensor.g': state }), one).map((detector) => detector.text);
  assert.deepEqual(text('on'), ['Smoke detected · Hall', 'Gas detected']);
  assert.deepEqual(text('unavailable'), ['Smoke detector offline · Hall', 'Gas detector offline']);
  assert.deepEqual(text('off'), ['No smoke detected', 'No gas detected']);
});

test('Security counts what each device says, the worst group first, and one without an answer is only unavailable', () => {
  const all = home([
    { id: 'a', kind: 'lock', name: 'Front', entity: 'lock.a' }, { id: 'b', kind: 'lock', name: 'Back', entity: 'lock.b' }, { id: 'c', kind: 'lock', name: 'Side', entity: 'lock.c' },
    { id: 'door', kind: 'door', name: 'Entry', entity: 'binary_sensor.d' }, { id: 'window', kind: 'other', name: 'Window', tab: 'security', entity: 'binary_sensor.w' },
    { id: 'gate', kind: 'other', name: 'Gate', tab: 'security', entity: 'cover.g' }, { id: 'smoke', kind: 'smoke', entity: 'binary_sensor.s' },
    { id: 'panel', kind: 'other', name: 'House alarm', tab: 'security', entity: 'alarm_control_panel.a' }, { id: 'camera', kind: 'other', name: 'Camera', tab: 'security', entity: 'camera.c' },
  ]);
  const window = (state: string): [string, Record<string, unknown>] => [state, { device_class: 'window' }];
  const quiet = { 'lock.a': 'locked', 'lock.b': 'locked', 'lock.c': 'unavailable', 'binary_sensor.d': 'off', 'binary_sensor.w': window('off'), 'cover.g': 'closing',
    'binary_sensor.s': 'off', 'alarm_control_panel.a': 'armed_away', 'camera.c': 'idle' };
  assert.deepEqual(said(states(quiet), all), ['Locks: 1 unavailable, 2 locked', 'House alarm: Armed away', 'Doors and windows: 1 moving, 2 closed', 'Detectors: 1 clear']);
  const bad = states({ ...quiet, 'lock.a': 'jammed', 'binary_sensor.w': window('unavailable'), 'binary_sensor.s': 'on', 'alarm_control_panel.a': 'pending', 'camera.c': 'unavailable' });
  assert.deepEqual(said(bad, all), ['House alarm: Pending', 'Locks: 1 jammed, 1 unavailable, 1 locked', 'Detectors: 1 in alarm', 'Doors and windows: 1 unavailable, 1 moving, 1 closed',
    'Other devices: 1 unavailable']);
  // Without any state nobody is told that something is closed, locked or clear.
  assert.deepEqual(said({ states: {} }, all).filter((line) => /locked|closed|clear|Armed/.test(line)), []);
  const rest = all.devices.filter((device) => !isAtRest(states(quiet), device)).map(({ id }) => id);
  assert.deepEqual(rest, ['c', 'gate']);
  assert.deepEqual(guards(states(quiet), []), []);
});

test('the warnings are told apart by urgency, in their own order, and what is in the settings twice counts once', () => {
  const all = home([
    { id: 's', kind: 'smoke', entity: 'binary_sensor.s', room: 'hall' }, { id: 'l', kind: 'leak', entity: 'binary_sensor.l', room: 'cellar' },
    { id: 'd', kind: 'door', name: 'Entry', entity: 'binary_sensor.d' }, { id: 'd2', kind: 'door', name: 'Entry', entity: 'binary_sensor.d' },
    { id: 'w', kind: 'appliance', type: 'washer', name: 'Washer', entity: 'sensor.w', waiting: 'input_boolean.w' },
  ]);
  const found = warnings(states({ 'binary_sensor.s': 'on', 'binary_sensor.l': 'unavailable', 'binary_sensor.d': 'on', 'sensor.w': 'inactive', 'input_boolean.w': 'on' }), all);
  const groups = byUrgency(found).map(({ title, items }) => [title, items.map(({ text }) => text)]);
  assert.deepEqual(groups.map(([title]) => title), ['Danger', 'Needs attention', 'Not answering', 'Reminders']);
  assert.deepEqual(groups[1]![1], ['Entry open']);
  assert.equal(found.length, byUrgency(found).reduce((sum, { items }) => sum + items.length, 0));
  assert.equal(byUrgency(found)[0]!.items[0], found[0], 'the first one is that of the headline');
  assert.deepEqual(byUrgency([]), []);
});

test('nobody is told that all is quiet while a garage door on Security isn’t closed, whichever kind it is. A curtain may be open', () => {
  for (const kind of ['cover', 'other']) {
    for (const [tab, states_] of [['security', ['open', 'opening', 'closing', 'unavailable', 'unknown', undefined]], [undefined, kind === 'cover' ? [] : ['open']]] as const) {
      const all = home([{ id: 'lock', kind: 'lock', name: 'Front', entity: 'lock.a' }, { id: 'garage', kind, name: 'Garage', entity: 'cover.g', ...(tab && { tab }) }]);
      const at = (state?: string) => states({ 'lock.a': 'locked', ...(state && { 'cover.g': state }) });
      const greets = (state?: string) => summaryLine(at(state), all, { hour: 14, lights: 0, forecast: [], maintenance: 0, warnings: [], roomOf: () => undefined } as never).text;
      assert.match(greets('closed'), /All quiet/);
      for (const state of states_) {
        assert.doesNotMatch(greets(state), /All quiet/, `${kind} ${state}`);
        assert.doesNotMatch(said(at(state), all).join(), /1 closed/);
      }
    }
  }
  const curtain = home([{ id: 'curtain', kind: 'cover', name: 'Curtain', entity: 'cover.c', room: 'hall' }]);
  assert.equal(isCalm(states({ 'cover.c': 'open' }), curtain), true);
});
