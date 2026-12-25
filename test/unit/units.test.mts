// Numbers and times look the way Home Assistant shows them, and colours mean the same warmth in both units.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clock, dateText, hourText, timeText } from '../../src/core/time.ts';
import { areaText, celsius, unitsOf } from '../../src/core/units.ts';
import { isStrongWind, rainText } from '../../src/devices/weather.ts';
import { readThermostat } from '../../src/devices/climate/thermostat.ts';
import { dialAngle, dialTicks } from '../../src/features/climate/dial.ts';

const american = { config: { unit_system: { temperature: '°F', length: 'mi' } }, locale: { language: 'en-US', time_format: 'language' } };
const at = Date.parse('2026-12-20T20:05:00Z');

test('units and clock come from Home Assistant, and the home may ask for another clock', () => {
  assert.deepEqual(unitsOf(american), { temperature: '°F', area: 'ft²', language: 'en-US', hour12: true });
  assert.deepEqual(unitsOf({ locale: { language: 'de', time_format: 'language' } }), { temperature: '°C', area: 'm²', language: 'de', hour12: false });
  assert.deepEqual(unitsOf({ locale: { language: 'en', time_format: 'language' } }, { clock: '24' }), { temperature: '°C', area: 'm²', language: 'en-GB', hour12: false });
  assert.equal(unitsOf({ locale: { language: 'de', time_format: '12' } }).hour12, true);
  assert.equal(unitsOf().hour12, false);
});

test('times are written in the home’s time zone, with 12 or 24 hours', () => {
  const [day, twelve] = [{ timeZone: 'Europe/Paris', units: unitsOf() }, { timeZone: 'America/New_York', units: unitsOf(american) }];
  assert.deepEqual([timeText(at, day), hourText(at, day), dateText(at, day)], ['21:05', '21', 'Sunday 20 December']);
  assert.deepEqual([timeText(at, twelve), hourText(at, twelve), dateText(at, twelve)].map((t) => t.replace(/\s/g, ' ')), ['3:05 PM', '3 PM', 'Sunday, December 20']);
  assert.equal(timeText('nonsense', day), '');
  assert.ok(clock(day).hour >= 0);
});

test('areas and temperatures are converted', () => {
  assert.equal(areaText(18.3, { area: 'm²' }), '18.3 m²');
  assert.equal(areaText(18.3, { area: 'ft²' }), '197 ft²');
  assert.equal(celsius(68, { temperature: '°F' }), 20);
  assert.equal(celsius(20, { temperature: '°C' }), 20);
});

test('rain shows in its own unit, also when it is little in inches', () => {
  assert.deepEqual([[2, 'mm'], [0.04, 'mm'], [1.25, 'mm'], [0.08, 'in'], [0.004, 'in'], [null, 'in'], [3, undefined]].map(([amount, unit]) => rainText(amount as number | null, unit)), ['2', '', '1.3', '0.08', '', '', '3']);
});

test('wind is strong from the same speed in every unit', () => {
  const strong = ([speed, unit]: readonly [number, string | undefined]) => isStrongWind(speed, unit);
  assert.deepEqual(([[15, 'm/s'], [15, undefined], [55, 'km/h'], [34, 'mph'], [30, 'kn'], [50, 'ft/s']] as const).map(strong), [true, true, true, true, true, true]);
  assert.deepEqual(([[14.9, 'm/s'], [53, 'km/h'], [33, 'mph'], [29, 'kn'], [49, 'ft/s']] as const).map(strong), [false, false, false, false, false]);
});

test('the same warmth has the same colour and place on the dial in both units', () => {
  const read = (t: number, temperature: '°C' | '°F') => readThermostat({ states: { c: { state: 'heat', attributes: { current_temperature: t } } } }, 'c', { units: { ...unitsOf(), temperature }, climateModes: [] });
  const [c, f] = [read(22, '°C'), read(71.6, '°F')];
  assert.equal(c.color, f.color);
  assert.ok(Math.abs(dialAngle(22, c.scale) - dialAngle(71.6, f.scale)) < 0.001);
  for (const { scale } of [c, f]) {
    const ticks = dialTicks(scale);
    assert.deepEqual([ticks[0]!.angle, ticks.at(-1)!.angle, ticks.filter(({ major }) => major).length], [-130, 130, 3]);
  }
});
