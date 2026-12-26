import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outsideReading } from '../../src/home/rooms.ts';
import { device, exampleHome } from '../example.mts';
import { ShowerSteam, FALL_WAIT } from '../../src/features/floorplan/shower.ts';
import { Pending } from '../../src/core/pending.ts';
import { VacuumControl } from '../../src/devices/vacuum/index.ts';
import { ThermostatTargets } from '../../src/devices/climate/thermostat.ts';
import type { HassState } from '../../src/core/ha.ts';

const home = exampleHome((s) => {
  Object.assign(s.rooms.balcony!, { temperature: 'sensor.temp', humidity: 'sensor.hum' });
  s.home!.weather = 'weather.w';
});

test('balcony values expire independently and an unchanged fresh report restores the temperature', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 18) });
  const temp: HassState = { state: '-2', last_updated: new Date().toISOString() };
  const hum: HassState = { state: '58', last_changed: temp.last_updated! };
  const weather = { state: 'cloudy', attributes: { temperature: 4, humidity: 81 } };
  const read = () => outsideReading({ states: { 'sensor.temp': temp, 'sensor.hum': hum, 'weather.w': weather } }, home);
  t.mock.timers.tick(6 * 3600_000);
  assert.equal(read().temp, -2);
  hum.last_updated = new Date().toISOString();
  t.mock.timers.tick(1);
  assert.deepEqual(read(), { temp: 4, fallback: true, humidity: 58 });
  temp.last_reported = new Date().toISOString();
  hum.state = 'unavailable';
  assert.deepEqual(read(), { temp: -2, fallback: false, humidity: 81 });
});

test('no sensor or forecast produces no invented temperature', () => {
  assert.equal(outsideReading({ states: {} }, home).temp, null);
});

test('redrawing the same sample cannot restart steam after a sustained fall', () => {
  const steam = new ShowerSteam();
  steam.update(40, 40, 0);
  assert.ok(steam.update(70, 40, 10000));
  const end = 20000 + FALL_WAIT;
  assert.ok(steam.update(64, 40, 20000, end - 1));
  assert.equal(steam.deadline, end);
  for (let i = 0; i < 10; i++) assert.equal(steam.update(64, 40, 20000, end + i), 0);
  assert.equal(steam.deadline, null);
  assert.ok(steam.update(69, 40, end + 1000));
});

test('a late rejection cannot cancel a newer selection, even if the value is identical', async () => {
  const choices = new Pending();
  const card = { redraw: () => assert.fail('unexpected rollback') };
  choices.set('cycle', 'cotton');
  const earlier = choices.track(card, 'cycle', Promise.resolve(false));
  choices.set('cycle', 'cotton');
  await earlier;
  assert.equal(choices.get('cycle'), 'cotton');
  await choices.track({ redraw() {} }, 'cycle', Promise.resolve(false));
  assert.equal(choices.get('cycle'), undefined);
});

test('rejected vacuum and heating actions clear pending indicators immediately', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const robot = device(home, 'vacuum');
  const card = { home, hass: { states: { [robot.entity]: { state: 'cleaning' } } }, isConnected: true, call: async () => false, redraw() {}, toast() {} };
  const vacuum = new VacuumControl(card);
  const targets = new ThermostatTargets(card);
  targets.set('office', 23);
  const request = vacuum.run(robot, { do: 'home' });
  assert.ok(vacuum.busy(robot));
  assert.equal(await request, false);
  assert.equal(vacuum.busy(robot), '');
  assert.equal(targets.get('office'), null);
});
