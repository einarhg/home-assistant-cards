import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import type { HassServices, HassState } from '../../src/shared/ha.ts';
import { targetTemperature, ThermostatTargets } from '../../src/shared/dial.ts';
import { profile } from '../../src/shared/profile.ts';
import { roomReadings } from '../../src/shared/house.ts';
import { dragBrightness } from '../../src/shared/level-bar.ts';
import { bindHold } from '../../src/shared/hold.ts';
import { VacuumControl, cleanedWords, isCleaning, readVacuum, statusWords } from '../../src/shared/vacuum.ts';
import { ROBOT, readRobot } from '../../src/shared/robot.ts';
import { readWasher } from '../../src/shared/washer.ts';

test('the robot says what it is doing in the same words on every screen', () => {
  const robot = { state: 'cleaning', attributes: { 'vacuum.sweep_mop_type': 3 } };
  const hass = { states: { robot, status: { state: 'sweeping', attributes: {} } } };
  assert.equal(statusWords(hass, 'robot', 'BuildingMap'), 'Making a map');
  assert.equal(statusWords(hass, 'robot', 'GoChargeBuildingMap'), 'Going home');
  assert.equal(statusWords(hass, 'robot', 'stationworking'), 'Dock busy');
  assert.equal(statusWords(hass, 'robot', 'charged'), 'Charged');
  assert.equal(readVacuum(hass, 'robot', 'status').text, 'Vacuuming + mopping');
  assert.equal(readVacuum({ states: { robot } }, 'robot', 'status').text, 'Cleaning');
});

test('the robot is on the dock only once it is there, whatever its two sensors say first', () => {
  const c = { ...ROBOT, vacuum: 'robot', status: 'status', battery: 'battery', charging: 'charging', area: 'none', time: 'none' };
  const read = (vac: string, status: string) => {
    const { docked, returning, charging } = readRobot({ states: { robot: { state: vac }, status: { state: status }, battery: { state: '60' }, charging: { state: 'not charging' } } }, c);
    return [docked, returning, charging];
  };
  const [driving, there] = [[false, true, false], [true, false, true]];
  // Pairs the robot reported on 21 and 22 December 2026.
  for (const vac of ['cleaning', 'returning', 'docked']) {
    assert.deepEqual(read(vac, 'go charging'), driving, vac);
    assert.deepEqual(read(vac, 'multitaskrecharge'), driving, vac);
  }
  assert.deepEqual(read('idle', 'gochargebuildingmap'), driving);
  assert.deepEqual(read('returning', 'charging'), there);
  assert.deepEqual(read('docked', 'charged'), there);
  assert.deepEqual(read('docked', 'breakcharging'), there);
  assert.deepEqual(read('returning', 'unknown'), driving);
});

test('area and time cleaned read the same on every card', () => {
  const states = { area: { state: '1830' }, time: { state: '760', attributes: { unit_of_measurement: 'seconds' } }, minutes: { state: '12', attributes: { unit_of_measurement: 'min' } }, none: { state: '0' } };
  assert.deepEqual(cleanedWords({ states }, 'area', 'time', 0.01), ['18.3 m²', '13 min']);
  assert.deepEqual(cleanedWords({ states }, 'area', 'minutes', 1), ['1830.0 m²', '12 min']);
  assert.deepEqual(cleanedWords({ states }, 'none', 'missing'), []);
});

test('a wash at 1 % is not shown as done, and a sensor of fractions still works', () => {
  const progress = (state: string, unit?: string) =>
    readWasher({ states: { op: { state: 'run' }, progress: { state, attributes: unit ? { unit_of_measurement: unit } : {} } } }, { op: 'op', progress: 'progress' }).progress;
  assert.equal(progress('1', '%'), 1);
  assert.equal(progress('0.8'), 80);
  assert.equal(progress('42', '%'), 42);
});

function setup(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls: Parameters<HassServices['callService']>[] = [];
  const a = { state: 'heat', attributes: { temperature: 20, target_temp_step: 0.5 } };
  const b = { state: 'heat', attributes: { temperature: 21, target_temp_step: 0.1 } };
  const states: Record<string, HassState> = { a, b };
  const card = {
    hass: { states },
    config: { vacuum: 'robot', vacuum_status: 'status' },
    isConnected: true,
    async call(...args: Parameters<HassServices['callService']>) {
      calls.push(args);
      return true;
    },
    redraw() {},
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

test('dial and buttons respect the thermostat range and step', () => {
  const attrs = { min_temp: 5, max_temp: 26, target_temp_step: 0.5 };
  assert.equal(targetTemperature(attrs, 22.3), 22.5);
  assert.equal(targetTemperature(attrs, 2), 5);
  assert.equal(targetTemperature(attrs, 2, true), 10);
  assert.equal(targetTemperature(attrs, 30, true), 26);
  assert.equal(targetTemperature(attrs, NaN), null);
});

test('temperature and humidity fall back independently, preserving real zeroes', () => {
  const room = profile.rooms.office;
  assert.ok(room && room.climate && room.temp && room.humidity);
  const states = {
    [room.climate]: { state: 'heat', attributes: { current_temperature: 22, current_humidity: 42 } },
    [room.temp]: { state: '0' },
    [room.humidity]: { state: 'unknown' },
  };
  assert.deepEqual(roomReadings({ states }, room), { temp: 0, humidity: 42 });
  states[room.temp]!.state = 'unavailable';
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

test('vacuum commands retain area and Xiaomi room targeting, return home during a job and expire', (t) => {
  const { card, calls, states, tick } = setup(t);
  const control = new VacuumControl(card);
  states.robot = { state: 'docked' };
  states.status = { state: 'drying' };
  control.toggle('living_room');
  assert.deepEqual(calls[0], ['vacuum', 'start', {}, { area_id: 'living_room' }]);
  control.run('go', { room: 8 });
  assert.deepEqual(calls[1], ['xiaomi_miot', 'call_action', { entity_id: 'robot', siid: 2, aiid: 16, params: ['8'] }]);
  states.status.state = 'multitaskrecharge';
  assert.equal(isCleaning(card.hass, 'robot', 'status'), true);
  control.toggle('living_room');
  assert.deepEqual(calls[2], ['vacuum', 'return_to_base', { entity_id: 'robot' }]);
  assert.equal(control.busy, 'Heading home…');
  tick(6000);
  assert.equal(control.busy, '');
});
