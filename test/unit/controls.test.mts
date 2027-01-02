import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import type { HassServices, HassState } from '../../src/core/ha.ts';
import { dialScale, readThermostat, targetTemperature, targetText, ThermostatTargets } from '../../src/devices/climate/thermostat.ts';
import { roomReadings } from '../../src/home/rooms.ts';
import { dragBrightness } from '../../src/devices/light/brightness.ts';
import { bindHold } from '../../src/ui/hold.ts';
import { ConfirmTap } from '../../src/ui/confirm-tap.ts';
import { VacuumControl, readVacuum } from '../../src/devices/vacuum/index.ts';
import { device, exampleHome } from '../example.mts';

function setup(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls: Parameters<HassServices['callService']>[] = [];
  const a = { state: 'heat', attributes: { temperature: 20, target_temp_step: 0.5 } };
  const b = { state: 'heat', attributes: { temperature: 21, target_temp_step: 0.1 } };
  const states: Record<string, HassState> = { a, b };
  const card = {
    home: exampleHome(),
    hass: { states },
    isConnected: true,
    async call(...args: Parameters<HassServices['callService']>) {
      calls.push(args);
      return true;
    },
    redraw() {},
    toast() {},
  };
  return { card, states, calls, a, tick: (ms: number) => t.mock.timers.tick(ms) };
}

test('rapid thermostat taps combine within each room and never cancel another room', (t) => {
  const { card, calls, a, tick } = setup(t);
  const targets = new ThermostatTargets(card);
  targets.step('a', 1);
  targets.step('a', 1);
  tick(100);
  targets.step('b', -1);
  tick(300);
  assert.deepEqual(calls, [['climate', 'set_temperature', { entity_id: 'a', temperature: 21 }]]);
  tick(100);
  assert.deepEqual(calls[1], ['climate', 'set_temperature', { entity_id: 'b', temperature: 20.9 }]);
  a.attributes.temperature = 21;
  assert.equal(targets.get('a'), null);
  assert.equal(targets.get('b'), 20.9);
  tick(5000);
  assert.equal(targets.get('b'), null);
});

test('a dial release supersedes queued taps and an older timeout cannot erase a newer target', (t) => {
  const { card, calls, tick } = setup(t);
  const targets = new ThermostatTargets(card);
  targets.step('a', 1);
  targets.set('a', 22);
  tick(4800);
  assert.equal(calls.length, 1);
  targets.step('a', 1);
  tick(400);
  assert.equal(targets.get('a'), 22.5);
  assert.equal(calls.length, 2);
  targets.step('missing', -1);
  assert.equal(targets.get('missing'), null);
});

test('cancelling a thermostat configuration retires both delayed sends and expiry timers', (t) => {
  const { card, calls, tick } = setup(t);
  const targets = new ThermostatTargets(card);
  targets.step('a', 1);
  targets.set('b', 22);
  tick(200);
  targets.cancel();
  assert.equal(targets.get('a'), null);
  assert.equal(targets.get('b'), null);
  targets.step('b', -1);
  tick(4800);
  assert.deepEqual(calls.map(([, , data]) => data), [
    { entity_id: 'b', temperature: 22 },
    { entity_id: 'b', temperature: 20.9 },
  ]);
  assert.equal(targets.get('b'), 20.9);
});

test('a card leaving the page sends the taps still waiting, once', (t) => {
  const { card, calls, tick } = setup(t);
  const targets = new ThermostatTargets(card);
  targets.set('b', 22);
  targets.step('a', 1);
  targets.step('a', 1);
  targets.flush();
  targets.flush();
  tick(1000);
  assert.deepEqual(calls.map(([, , data]) => data), [
    { entity_id: 'b', temperature: 22 },
    { entity_id: 'a', temperature: 21 },
  ]);
  assert.equal(targets.get('a'), 21);
});

test('a thermostat that keeps a range moves both ends, and stops where one can go no further', (t) => {
  const { card, calls, states, tick } = setup(t);
  const attributes: Record<string, unknown> = { temperature: null, target_temp_low: 20, target_temp_high: 23, max_temp: 24, target_temp_step: 0.5 };
  states.range = { state: 'heat_cool', attributes };
  const targets = new ThermostatTargets(card);
  for (let i = 0; i < 5; i++) targets.step('range', 1);
  assert.deepEqual(targets.get('range'), [21, 24]);
  tick(400);
  assert.deepEqual(calls, [['climate', 'set_temperature', { entity_id: 'range', target_temp_low: 21, target_temp_high: 24 }]]);
  Object.assign(attributes, { target_temp_low: 21, target_temp_high: 24 });
  assert.equal(targets.get('range'), null, 'the thermostat has it now');
  Object.assign(attributes, { target_temp_low: null, target_temp_high: null });
  targets.step('range', 1);
  assert.equal(targets.get('range'), null, 'one that aims for nothing has nothing to step');
});

test('a thermostat says what it does and what it aims for, and nothing it did not say', () => {
  const read = (state: string, attributes: Record<string, unknown> = {}, pending?: number) =>
    readThermostat({ states: { c: { state, attributes } } }, 'c', { units: exampleHome().units, climateModes: ['off', 'heat'] }, pending);
  assert.deepEqual([
    read('heat', { hvac_action: 'heating' }), read('cool', { hvac_action: 'cooling' }), read('heat', { hvac_action: 'off' }),
    read('off', { hvac_action: 'off' }), read('heat_cool'), read('unavailable'),
  ].map(({ word }) => word), ['Heating', 'Cooling', 'Idle', 'Off', 'Heat/cool', 'Offline']);
  assert.deepEqual([
    read('heat', { temperature: 21.5 }), read('heat_cool', { temperature: null, target_temp_low: 20, target_temp_high: 23.5 }),
    read('off', { temperature: null }), read('heat', { temperature: 21.5 }, 22),
  ].map(({ target }) => targetText(target)), ['21.5°', '20.0–23.5°', '–', '22.0°']);
  assert.deepEqual(read('heat', { hvac_modes: ['heat', 'sleep', 'off'] }).modes, ['heat', 'off'], 'only the modes this home has a button for');
  assert.deepEqual([read('unknown').off, read('unknown').modes], [true, []]);
});

test('dial and buttons respect the thermostat range and step', () => {
  const attrs = { min_temp: 5, max_temp: 26, target_temp_step: 0.5 };
  const scale = dialScale({ temperature: '°C' });
  assert.equal(targetTemperature(attrs, 22.3, scale), 22.5);
  assert.equal(targetTemperature(attrs, 2, scale), 5);
  assert.equal(targetTemperature(attrs, 2, scale, true), 10);
  assert.equal(targetTemperature(attrs, 30, scale, true), 26);
  assert.equal(targetTemperature(attrs, NaN, scale), null);
  const fahrenheit = dialScale({ temperature: '°F' });
  assert.equal(targetTemperature({}, 71.6, fahrenheit), 72);
  assert.equal(targetTemperature({ min_temp: 45, max_temp: 95 }, 120, fahrenheit, true), 86);
});

test('temperature and humidity fall back independently, preserving real zeroes', () => {
  const room = exampleHome().rooms.find(({ id }) => id === 'office');
  assert.ok(room?.climate && room.temperature && room.humidity);
  const states = {
    [room.climate]: { state: 'heat', attributes: { current_temperature: 22, current_humidity: 42 } },
    [room.temperature]: { state: '0' },
    [room.humidity]: { state: 'unknown' },
  };
  assert.deepEqual(roomReadings({ states }, room), { temp: 0, humidity: 42 });
  states[room.temperature]!.state = 'unavailable';
  states[room.humidity]!.state = '39';
  assert.deepEqual(roomReadings({ states }, room), { temp: 22, humidity: 39 });
  assert.deepEqual(roomReadings({}, room), { temp: null, humidity: null });
});

test('brightness previews during the drag, sends only on release, and cancels cleanly', (t) => {
  const { card, calls, states } = setup(t);
  states['light.a'] = { state: 'on', attributes: { supported_color_modes: ['brightness'] } };
  const bar = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => ({ left: 0, width: 100 }),
    style: { setProperty() {} },
    classList: { toggle() {}, add() {}, remove() {} },
    setAttribute() {},
    querySelector: () => null,
  });
  const pointer = (type: string, clientX: number) => Object.assign(new Event(type), { pointerId: 1, clientX });
  const retired = dragBrightness(bar, pointer('pointerdown', 45), card, 'light.a', {
    finish: () => assert.fail('a retired drag must not schedule release feedback'),
  });
  assert.ok(retired);
  retired();
  retired();
  bar.dispatchEvent(pointer('pointerup', 80));
  assert.deepEqual(calls, []);
  for (const x of [0, 1, 2, 67]) {
    dragBrightness(bar, pointer('pointerdown', 45), card, 'light.a');
    bar.dispatchEvent(pointer('pointermove', 50));
    bar.dispatchEvent(pointer(x === 0 ? 'pointercancel' : 'pointerup', x));
  }
  assert.deepEqual(calls, [
    ['light', 'turn_off', { entity_id: 'light.a' }],
    ['light', 'turn_on', { entity_id: 'light.a', brightness_pct: 2 }],
    ['light', 'turn_on', { entity_id: 'light.a', brightness_pct: 67 }],
  ]);
});

test('right-click invokes hold immediately and touch menus do not repeat it', (t) => {
  const { tick } = setup(t);
  const el = Object.assign(new EventTarget(), {
    closest: (): EventTarget => el,
    contains: () => true,
    isConnected: true,
  });
  let holds = 0;
  bindHold(el, '.tile', () => holds++);
  const menu = (pointerType: string) => el.dispatchEvent(Object.assign(
    new Event('contextmenu', { cancelable: true }), { button: 2, pointerType },
  ));
  assert.equal(menu('mouse'), false);
  assert.equal(holds, 1);
  el.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerId: 1, button: 0 }));
  assert.equal(menu('touch'), false);
  tick(600);
  assert.equal(holds, 2);
});

test('a hold or scroll consumes its click, a new tap still works', (t) => {
  const { tick } = setup(t);
  const el = Object.assign(new EventTarget(), {
    closest: (): EventTarget => el,
    contains: (target: Node | EventTarget | null) => target === el,
    isConnected: true,
  });
  const actions: string[] = [];
  bindHold(el, '.tile', () => actions.push('hold'));
  el.addEventListener('click', () => actions.push('tap'));
  const fire = (type: string, clientY = 0) => el.dispatchEvent(Object.assign(new Event(type), { clientX: 0, clientY, pointerId: 1, button: 0 }));
  for (const action of ['hold', 'scroll', 'tap', 'cancel']) {
    fire('pointerdown');
    if (action === 'scroll') fire('pointermove', 15);
    if (action === 'cancel') fire('pointercancel');
    tick(action === 'tap' ? 50 : 600);
    if (action !== 'cancel') {
      fire('pointerup');
      fire('click');
    }
  }
  assert.deepEqual(actions, ['hold', 'tap']);
});

test('the robot cleans one room or everywhere, returns home during a job and expire', (t) => {
  const { card, calls, states } = setup(t);
  const control = new VacuumControl(card);
  const robot = device(exampleHome(), 'vacuum');
  const status = states[robot.entities!.status!] = { state: 'drying' };
  states[robot.entity] = { state: 'docked' };
  const confirm = new ConfirmTap(() => {});
  void control.toggle(robot, [], confirm);
  assert.deepEqual(calls, [], 'everywhere takes a second tap');
  void control.toggle(robot, [], confirm);
  assert.deepEqual(calls[0], ['vacuum', 'start', { entity_id: robot.entity }]);
  void control.toggle(robot, ['8'], confirm);
  assert.deepEqual(calls[1], ['xiaomi_miot', 'call_action', { entity_id: robot.entity, siid: 2, aiid: 16, params: ['8'] }]);
  status.state = 'multitaskrecharge';
  assert.equal(readVacuum(card.hass, robot).cleaning, true);
  void control.toggle(robot, ['8'], confirm);
  assert.deepEqual(calls[2], ['vacuum', 'return_to_base', { entity_id: robot.entity }]);
  assert.equal(control.busy(robot), 'Heading home…');
  assert.equal(control.busy({ ...robot, id: 'another' }), '');
  states[robot.entity] = { state: 'returning' };
  status.state = 'gocharging';
  assert.equal(control.busy(robot), '', 'it does something');
});

test('a robot that takes a command and does nothing is late, until it does something', async (t) => {
  const { card, states, tick } = setup(t);
  const control = new VacuumControl(card);
  const robot = device(exampleHome(), 'vacuum');
  states[robot.entities!.status!] = { state: 'charging' };
  states[robot.entity] = { state: 'docked' };
  await control.run(robot, { do: 'rooms', zones: ['8'] });
  tick(40_000);
  assert.deepEqual([control.busy(robot), control.isLate(robot)], ['Starting…', false], 'Home Assistant may not have asked it yet');
  tick(5_000);
  assert.deepEqual([control.busy(robot), control.isLate(robot)], ['No reaction yet', true]);
  states[robot.entity] = { state: 'cleaning' };
  states[robot.entities!.status!] = { state: 'sweeping' };
  assert.deepEqual([control.busy(robot), control.isLate(robot)], ['', false]);
  await control.run(robot, { do: 'home' });
  tick(45_000);
  assert.ok(control.isLate(robot));
  tick(5 * 60_000);
  assert.equal(control.busy(robot), '', 'old news');
});
