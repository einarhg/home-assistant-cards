// A device of no kind: when something was or will be, and what a home lets its cards set on it.

import assert from 'node:assert/strict';
import test from 'node:test';
import { momentText } from '../../src/core/time.ts';
import { controlsOf, readOther, setCall, timedReadings } from '../../src/devices/other/index.ts';
import type { Other } from '../../src/devices/other/index.ts';
import { DeviceControls } from '../../src/features/device-list/actions.ts';
import { deviceSections } from '../../src/features/device-list/rows.ts';
import { readHome } from '../../src/home/home.ts';
import { ConfirmTap } from '../../src/ui/confirm-tap.ts';
import { textOf } from './text-of.mts';

const WHEN = { timeZone: 'Atlantic/Reykjavik', units: { language: 'en', hour12: false } };
const NOW = Date.parse('2026-12-20T12:00:00Z');
const device = (about: object) => ({ id: 'one', kind: 'other', name: 'One', ...about }) as unknown as Other;
const is = (state: string, attributes: object = {}) => ({ state, attributes });

test('a time is said as people do: only the clock today, with its day this week, and later its date', () => {
  const said = (at: string) => momentText(at, WHEN, NOW);
  assert.deepEqual(['2026-12-20T05:40:00Z', '2026-12-21T05:40:00Z', '2026-12-16T22:10:00Z', '2027-01-15T08:00:00Z', 'never'].map(said),
    ['05:40', 'Mon 05:40', 'Wed 22:10', 'Fri, January 15', '']);
  assert.equal(momentText('2026-12-20T23:30:00Z', { ...WHEN, timeZone: 'Europe/Copenhagen' }, NOW), 'Mon 00:30', 'the day of the home, and not of the server');
});

test('a time is among the facts, and what only tells when something happens says when it last did', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const hass = { states: {
    'sensor.status': is('charging'), 'sensor.full': is('2026-12-20T15:30:00Z', { device_class: 'timestamp' }), 'sensor.since': is('2026-12-18T09:00:00Z', { device_class: 'timestamp' }),
    'event.bell': is('2026-12-20T11:48:00Z', { event_type: 'ring' }), 'event.never': is('unknown'), 'event.gone': is('unavailable'),
  } } as never;
  const facts = { entity: 'sensor.status', entities: { full: 'sensor.full', plugged_in: 'sensor.since' } };
  assert.deepEqual(readOther(hass, device(facts), WHEN).facts, ['Full at 15:30', 'Plugged in Fri 09:00']);
  assert.deepEqual(readOther(hass, device(facts)).facts, [], 'as before for who doesn’t say how times are written');
  const says = (entity: string) => { const { says, offline } = readOther(hass, device({ entity }), WHEN); return [says, offline]; };
  assert.deepEqual([says('event.bell'), says('event.never'), says('event.gone')], [['Ring at 11:48', false], ['Nothing yet', false], ['Offline', true]]);
  assert.deepEqual(says('sensor.full'), ['15:30', false]);
});

const states = {
  'sensor.status': is('charging'), 'switch.on': is('on'), 'number.limit': is('16', { min: 6, max: 32, step: 1, unit_of_measurement: 'A' }),
  'number.fine': is('0.5', { min: 0, max: 1, step: 0.05 }), 'select.mode': is('fast', { options: ['fast', 'solar_only'] }), 'switch.away': is('unavailable'),
};
const charger = device({ entity: 'sensor.status', controls: { charging: 'switch.on', limit: 'number.limit', fine: 'number.fine', mode: 'select.mode', away: 'switch.away' } });

test('only what the settings name can be set, within its bounds and to one of its choices', () => {
  const hass = { states } as never, [, limit, fine, , away] = controlsOf(hass, charger);
  assert.deepEqual(limit, { id: 'limit', name: 'Limit', entity: 'number.limit', offline: false, is: 'number', down: '14', up: '18', says: '16 A' }, 'two of its steps a tap, or it would take 26');
  assert.deepEqual(fine!.is === 'number' && [fine!.down, fine!.up, fine!.says], ['0.45', '0.55', '0.5']);
  assert.deepEqual([away!.offline, away!.says], [true, 'Offline']);
  const at = (value: string) => controlsOf({ states: { ...states, 'number.limit': { ...states['number.limit'], state: value } } } as never, charger)[1]!;
  const [low, high] = [at('6'), at('31')];
  assert.deepEqual([low.is === 'number' && low.down, high.is === 'number' && high.up], [undefined, '32'], 'never over its end');
  const call = (id: string, to: string) => setCall(hass, charger, id, to);
  assert.deepEqual(call('charging', 'off'), ['switch', 'turn_off', { entity_id: 'switch.on' }]);
  assert.deepEqual(call('limit', '18'), ['number', 'set_value', { entity_id: 'number.limit', value: 18 }]);
  assert.deepEqual(call('mode', 'solar_only'), ['select', 'select_option', { entity_id: 'select.mode', option: 'solar_only' }]);
  for (const [id, to] of [['charging', 'toggle'], ['limit', '33'], ['limit', ''], ['limit', 'x'], ['mode', 'turbo'], ['away', 'on'], ['other', 'on']] as const) assert.equal(call(id, to), undefined, `${id} ${to}`);
  const { problems } = readHome({ version: 2, rooms: {}, devices: [{ id: 'one', kind: 'other', entity: 'sensor.status', controls: { door: 'lock.door', guard: 'alarm_control_panel.house', limit: 'number.limit' } }] });
  assert.deepEqual(problems.map(({ path }) => path), ['devices[0].controls.door', 'devices[0].controls.guard'], 'the rules keep a lock and an alarm system out');
  // Were one there all the same, nothing could be sent.
  assert.equal(setCall({ states: { 'lock.door': is('locked') } } as never, device({ controls: { door: 'lock.door' } }), 'door', 'unlocked'), undefined);
});

test('a switch waits for a second tap, taps on a number add up before Home Assistant answers, and a refused one goes back', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
  const calls: unknown[] = [];
  let accept = true, redraws = 0;
  const card = {
    home: { devices: [charger], ...WHEN }, hass: { states }, isConnected: true, redraw() { redraws++; }, report: async () => {},
    call: async (...call: unknown[]) => { calls.push(call); return accept; },
  };
  const confirm = new ConfirmTap(() => {}), controls = new DeviceControls(card as never, confirm);
  const limit = () => { const one = controlsOf(card.hass as never, charger, controls.look.state)[1]!; return one.is === 'number' ? one : undefined; };
  controls.set('one', 'charging', 'off');
  assert.deepEqual(calls, [], 'the first tap only asks');
  controls.set('one', 'charging', 'off');
  assert.deepEqual(calls.pop(), ['switch', 'turn_off', { entity_id: 'switch.on' }]);
  controls.set('one', 'limit', limit()!.up);
  controls.set('one', 'limit', limit()!.up);
  assert.deepEqual(calls.splice(0).map((call) => (call as [string, string, { value: number }])[2].value), [18, 20]);
  accept = false;
  controls.set('one', 'limit', limit()!.down);
  assert.equal(limit()!.says, '18 A');
  await new Promise((done) => { setImmediate(done); });
  assert.equal(limit()!.says, '16 A', 'what Home Assistant says counts again');
  accept = true;
  controls.set('one', 'limit', limit()!.up);
  t.mock.timers.tick(5000);
  assert.equal(limit()!.says, '18 A');
  const drawn = redraws;
  t.mock.timers.tick(1200);
  assert.deepEqual([limit()!.says, redraws > drawn], ['16 A', true], 'the device took it and did nothing');
});

test('the rows show the choices, and what the settings don’t name has no control', () => {
  const look = { when: WHEN, armed: null, state: (id: string) => (states as Record<string, { state: string }>)[id]?.state ?? '' };
  const text = textOf(deviceSections({ states } as never, [charger], look));
  assert.match(text, /Charging<\/div><div class="btns">.*<span class="taps"[^>]*><span>On</s);
  assert.match(text, /<output>16 A<\/output>/);
  assert.match(text, /<select[^>]*>.*Fast.*Solar only/s);
  assert.doesNotMatch(textOf(deviceSections({ states } as never, [device({ entity: 'switch.on', entities: { limit: 'number.limit' } })], look)), /data-act=set|<select/);
});

test('a reading older than the home allows is none, and a warning stays', () => {
  const at = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
  const hass = { states: {
    'sensor.solar': { ...is('800', { unit_of_measurement: 'W' }), last_updated: at(30) }, 'sensor.today': is('4', { unit_of_measurement: 'kWh' }),
    'sensor.bad': { ...is('error'), last_updated: at(30) }, 'sensor.renewed': { ...is('5'), last_updated: at(600), last_reported: at(2) }, 'sensor.undated': is('5'),
  } } as never;
  const read = (entity: string, more: object = {}) => {
    const { says, offline, facts } = readOther(hass, device({ entity, entities: { today: 'sensor.today' }, ...more }), undefined, NOW);
    return [says, offline, facts.length];
  };
  assert.deepEqual(read('sensor.solar'), ['800 W', false, 1], 'it counts for good unless the home says how long');
  assert.deepEqual(read('sensor.solar', { report_minutes: 30 }), ['800 W', false, 1]);
  assert.deepEqual(read('sensor.solar', { report_minutes: 29 }), ['No news for 30 min', true, 1], 'the other entities still say what they say');
  const later = (hours: number) => readOther(hass, device({ entity: 'sensor.solar', report_minutes: 29 }), undefined, NOW + (hours - 0.5) * 3_600_000).says;
  assert.deepEqual([later(3.9), later(47), later(75)], ['No news for 3 h', 'No news for 47 h', 'No news for 3 days']);
  assert.deepEqual(read('sensor.bad', { report_minutes: 5 }), ['Error', false, 1]);
  assert.deepEqual([read('sensor.renewed', { report_minutes: 5 }), read('sensor.undated', { report_minutes: 5 })], [['5', false, 1], ['5', false, 1]]);
});

test('a card is drawn again when time alone changed what a device says, and not before', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const hass = { states: { 'sensor.solar': { ...is('800'), last_updated: new Date(NOW).toISOString() }, 'sensor.other': is('1') } } as never;
  const devices = [device({ entity: 'sensor.solar', report_minutes: 10 }), device({ entity: 'sensor.other' })];
  const signature = () => JSON.stringify(timedReadings(hass, devices, WHEN));
  const first = signature();
  assert.equal(timedReadings(hass, devices, WHEN).length, 1, 'only of those that can change by themselves');
  t.mock.timers.setTime(NOW + 9 * 60_000);
  assert.equal(signature(), first);
  t.mock.timers.setTime(NOW + 11 * 60_000);
  assert.notEqual(signature(), first);
});
