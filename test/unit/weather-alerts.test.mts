// Official weather warnings: how weather services write them, and what the Home Map says of them.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Settings } from '../../config/load.mts';
import { weatherAlerts } from '../../src/devices/weather-alerts.ts';
import { summaryLine } from '../../src/features/warnings/summary.ts';
import { warnings } from '../../src/features/warnings/warnings.ts';
import { readHome } from '../../src/home/home.ts';

const NOW = Date.parse('2026-12-17T12:00:00Z');
const later = (hours: number) => new Date(NOW + hours * 3600e3).toISOString();
const ID = 'sensor.warnings';
const hass = (state: string, attributes: Record<string, unknown> = {}) => ({ states: { [ID]: { state, attributes } } });
const list = (...alerts: unknown[]) => hass(String(alerts.length), { alerts });
const home = readHome({ version: 2, home: { time_zone: 'UTC', clock: '24', weather_warnings: ID }, rooms: { hall: { name: 'Hall' } },
  devices: [{ id: 'f', kind: 'door', name: 'Front door', entity: 'binary_sensor.f' }] } as Settings).home!;
const texts = (states: ReturnType<typeof hass>) => warnings(states, { ...home, devices: [] }, NOW).map(({ level, text }) => [level, text]);

test('a warning says what is coming, its colour, and when it starts or ends', () => {
  const storm = { headline: 'Severe gale or storm.', severity: 'Severe', onset: later(6), expires: later(12) };
  assert.deepEqual(texts(list(storm)), [[2, 'Severe gale or storm · orange warning from 18:00']]);
  assert.deepEqual(texts(list({ ...storm, onset: later(-1) })), [[2, 'Severe gale or storm · orange warning until 00:00']]);
  assert.deepEqual(texts(list({ ...storm, onset: later(-1), expires: later(30) })), [[2, 'Severe gale or storm · orange warning until Fri 18:00']], 'later than a day it has its weekday');
  assert.deepEqual(texts(list({ event: 'Heat', severity: 'Moderate' })), [[1, 'Heat · yellow warning']]);
  const named = { headline: 'Red wind warning for the coast', severity: 'Extreme' };
  assert.deepEqual(texts(list(named)), [[2, 'Red wind warning for the coast']], 'a colour once is enough');
  assert.deepEqual(texts(list({ ...named, expires: later(4) })), [[2, 'Red wind warning for the coast · until 16:00']]);
});

test('the worst comes first, and none covers the map like a danger in the home', () => {
  const alerts = ['yellow', 'red', 'orange'].map((color) => ({ headline: color, color, severity: 'Moderate', expires: later(3) }));
  assert.deepEqual(weatherAlerts(list(...alerts), ID, NOW).map(({ colour }) => colour), ['red', 'orange', 'yellow']);
  assert.deepEqual(texts(list(...alerts)).map(([level]) => level), [2, 2, 1]);
  const open = { states: { ...list(...alerts).states, 'binary_sensor.f': { state: 'on', attributes: {} } } };
  assert.equal(warnings(open, home, NOW)[0]?.text, 'Front door open', 'what can be mended now is said before it');
});

test('one that is over, green or more than a day ahead isn’t shown, and neither is what makes no sense', () => {
  const calm = [{ headline: 'Over', expires: later(-1) }, { headline: 'Far ahead', onset: later(25), expires: later(30) }, { headline: 'Nothing', awareness_level: '1; green; Minor' },
    { severity: 'Severe' }, 'storm', null, 7];
  assert.deepEqual(weatherAlerts(list(...calm), ID, NOW), []);
  for (const state of ['unavailable', 'unknown', 'off', '0']) assert.deepEqual(weatherAlerts(hass(state, { headline: 'Storm' }), ID, NOW), []);
  assert.deepEqual([weatherAlerts(undefined, ID, NOW), weatherAlerts(list(), undefined, NOW), weatherAlerts(hass('3', { alerts: 'three' }), ID, NOW)], [[], [], []]);
  assert.equal(weatherAlerts(hass('unknown', { alerts: [{ headline: 'Storm' }] }), ID, NOW).length, 1, 'what is known counts, also when the number of them is not');
});

// The attributes that the documentation of Home Assistant's own integration for Europe gives as its example.
test('an entity that is on while there is a warning has it as its own attributes', () => {
  const fire = { awareness_level: '3; orange; Severe', awareness_type: '8; forest-fire', event: 'Severe forest-fire warning', headline: 'Orange forest-fire for Hedmark, Oppland',
    description: 'High grass and heather fire hazard.', onset: later(-20), expires: later(4), severity: 'Severe', certainty: 'Likely' };
  assert.deepEqual(warnings(hass('on', fire), { ...home, devices: [] }, NOW), [{ level: 2, text: 'Orange forest-fire for Hedmark, Oppland · orange warning until 16:00',
    about: 'High grass and heather fire hazard.', icon: 'mdi:weather-cloudy-alert', entity: ID }]);
  assert.deepEqual(weatherAlerts(hass('off', fire), ID, NOW), []);
});

test('the headline has the warning before what the devices are doing', () => {
  const found = warnings(list({ headline: 'Snow', expires: later(3) }, { headline: 'Storm', severity: 'Extreme', expires: later(3) }), { ...home, devices: [] }, NOW);
  assert.equal(summaryLine(undefined, home, { hour: 12, warnings: found, lights: 0, forecast: [], roomOf: () => '' }).text, 'Storm · red warning until 15:00 (+1 more).');
});
