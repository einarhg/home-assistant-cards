// What a hot tub is doing, as its automation says it. How that works it out is tested with it, in test/integration/core.py.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readHeater } from '../../src/devices/heater/heater.ts';
import { phaseNow, recordedSpells, spellsBetween } from '../../src/devices/heater/phase.ts';
import type { Spell } from '../../src/devices/heater/phase.ts';
import { watched } from '../../src/features/device-list/watched.ts';
import { devicesOf, readHome } from '../../src/home/home.ts';
import type { Settings } from '../../config/load.mts';

const HOUR = 3600e3, start = Date.UTC(2026, 11, 1), now = start + 24 * HOUR;
const RECORD = { state: 'input_select.tub', since: 'input_datetime.tub', calendar: 'calendar.tub' };
const tubOf = (more: object = {}) => devicesOf(readHome({ version: 2, rooms: {}, devices: [{ id: 'tub', kind: 'heater', entity: 'switch.tub', power: 'sensor.tub',
  heating_watts: 1500, no_load_watts: 3, use_temperature: 38, standby_temperature: 18, record: RECORD, ...more }] } as Settings).home!, 'heater')[0]!;
const says = (word: string, watts = '40', hours = 3) => ({ states: {
  'switch.tub': { state: 'on' }, 'sensor.tub': { state: watts, last_updated: new Date(now).toISOString() },
  'input_select.tub': { state: word }, 'input_datetime.tub': { state: '', attributes: { timestamp: (now - hours * HOUR) / 1000 } } } });

test('a hot tub is doing what its automation says, in the words and the temperatures of the home', () => {
  const read = (word: string, watts?: string) => {
    const { heating, hot, phase, word: text } = readHeater(says(word, watts), tubOf(), now);
    return [heating, hot, phase?.is, phase?.level, /\d+/.exec(text ?? '')?.[0]];
  };
  assert.deepEqual(read('Ready'), [false, true, 'keeping', 'use', '38'], 'a pause between two bursts is still warm');
  assert.deepEqual(read('Standby', '2000'), [false, false, 'keeping', 'standby', '18'], 'and a burst on standby is no heating up');
  assert.deepEqual(read('Keeping warm'), [false, false, 'keeping', undefined, undefined]);
  assert.deepEqual(read('Heating up', '2000'), [true, true, 'heating', undefined, undefined]);
  assert.deepEqual(read('In use', '2000'), [false, true, 'in-use', undefined, undefined]);
  assert.deepEqual(read('Cooling down'), [false, false, 'cooling', undefined, undefined]);
  assert.equal(phaseNow(says('Ready'), tubOf())?.since, now - 3 * HOUR);
  const { word, short } = readHeater(says('Ready'), tubOf(), now);
  assert.ok(short!.length < word!.length, 'the map has little room');
});

test('without the automation, or a reading that it could go by, a heater only says what its power does', () => {
  for (const word of ['Unknown', 'unavailable', 'Something else']) assert.equal(readHeater(says(word), tubOf(), now).phase, undefined, word);
  const { heating, phase } = readHeater(says('Ready', '2000'), tubOf({ record: undefined }), now);
  assert.deepEqual([heating, phase], [true, undefined]);
  for (const kind of [{}, { manual_reset: true }]) assert.equal(readHeater(says('Ready', 'unavailable'), tubOf(kind), now).phase, undefined, 'no reading');
  assert.equal(readHeater(says('Ready', '0'), tubOf({ manual_reset: true }), now).phase, undefined, 'no power at all');
  const off = says('Ready');
  off.states['switch.tub'].state = 'off';
  assert.equal(readHeater(off, tubOf(), now).phase, undefined);
});

test('a card draws again when the automation says something else', () => {
  for (const id of [RECORD.state, RECORD.since]) assert.ok(watched(tubOf()).includes(id));
});

test('the settings of 2.30.0 with the numbers that only the automation needs are no mistake', () => {
  assert.equal(tubOf({ watts_per_degree: 20, cycle_minutes: 30 }).use_temperature, 38);
});

test('what it was doing comes from its calendar, whatever else is in there', async () => {
  const at = (hours: number) => new Date(start + hours * HOUR).toISOString(), asked: Record<string, unknown>[] = [];
  const events = [{ summary: 'Ready', start: at(10), end: at(20) }, { summary: ' Heating up ', start: at(2), end: at(10) },
    { summary: 'Service', start: at(5), end: at(6) }, { summary: 'In use', start: 'soon', end: at(6) }, null];
  const hass = { callWS: async (message: Record<string, unknown>) => { asked.push(message); return { response: { [RECORD.calendar]: { events } } }; } };
  const spells = await recordedSpells(hass, RECORD.calendar, start, now);
  assert.deepEqual(spells.map(({ from, to, phase }) => [(from - start) / HOUR, (to - start) / HOUR, phase?.is]), [[2, 10, 'heating'], [10, 20, 'keeping']]);
  assert.deepEqual([asked.length, asked[0]!.service, asked[0]!.return_response], [1, 'get_events', true]);
  for (const answer of [undefined, {}, { response: null }]) assert.deepEqual(await recordedSpells({ callWS: async () => answer }, RECORD.calendar, start, now), []);
});

test('what it was doing has no gaps, and goes on until now with what it is doing', () => {
  const spell = (from: number, to: number, is: 'heating' | 'keeping'): Spell => ({ from: start + from * HOUR, to: start + to * HOUR, phase: { is } });
  const told = [spell(2, 10, 'heating'), spell(10, 20, 'keeping')], doing = { is: 'in-use' as const, since: start + 20 * HOUR };
  const between = (from: number, to: number, recorded = told, known = true) => spellsBetween(recorded, known ? doing : undefined, start + from * HOUR, start + to * HOUR)
    .map(({ from: a, to: b, phase }) => [(a - start) / HOUR, (b - start) / HOUR, phase?.is]);
  assert.deepEqual(between(4, 24), [[4, 10, 'heating'], [10, 20, 'keeping'], [20, 24, 'in-use']]);
  assert.deepEqual(between(0, 24), [[0, 2, undefined], [2, 10, 'heating'], [10, 20, 'keeping'], [20, 24, 'in-use']], 'nobody knows what was before');
  assert.deepEqual(between(18, 24, told, false), [[18, 20, 'keeping'], [20, 24, undefined]], 'nor what it does now, when the automation doesn’t');
  assert.deepEqual(between(18, 24, [told[1]!, spell(19, 22, 'heating')]), [[18, 20, 'keeping'], [20, 22, 'heating'], [22, 24, 'in-use']], 'an entry changed by hand may overlap');
  assert.deepEqual(between(21, 24, []), [[21, 24, 'in-use']]);
  assert.deepEqual(between(0, 1, told, false), [], 'nothing at all is known');
});

test('the cards know every word that the automation has', () => {
  const blueprint = readFileSync('home-assistant/hot-tub-record.yaml', 'utf8');
  const words = [...blueprint.match(/\{'heating': [^]*?'Keeping warm'\)/)![0].matchAll(/'([A-Z][a-z ]+)'/g)].map(([, word]) => word!);
  assert.deepEqual(words.filter((word) => !phaseNow(says(word), tubOf())), ['Unknown']);
  assert.equal(words.length, 7);
});
