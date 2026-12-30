import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pictureUrl } from '../../src/core/ha.ts';
import type { HassState } from '../../src/core/ha.ts';
import { say, speak } from '../../src/core/say.ts';
import { cssUrl } from '../../src/core/text.ts';
import { greetedName, homeFacts } from '../../src/features/warnings/facts.ts';
import { summaryLine } from '../../src/features/warnings/summary.ts';
import type { Home } from '../../src/home/home.ts';
import { device, exampleHome } from '../example.mts';

const facts = (home: Home, states: Record<string, Partial<HassState>>) =>
  homeFacts({ states: Object.fromEntries(Object.entries(states).map(([id, s]) => [id, { state: '', attributes: {}, ...s }])) }, home);

test('a lock says what it does, and only an unlocked one is locked by a tap', () => {
  const home = exampleHome();
  const { entity } = device(home, 'lock');
  const lock = (state: string) => facts(home, { [entity]: { state } })[1]!;
  assert.deepEqual(['locked', 'unlocked', 'locking', 'jammed', 'open', 'unavailable'].map((state) => lock(state).text),
    ['Door locked', 'Door unlocked', 'Locking…', 'Lock jammed', 'Door open', 'Lock offline']);
  assert.deepEqual(['locked', 'unlocked', 'locking', 'jammed', 'open', 'unavailable'].filter((state) => lock(state).tap?.do === 'lock'), ['unlocked']);
});

test('several locks and people go by their names, and only somebody alone is greeted', () => {
  const alone = exampleHome((settings) => { for (const device of settings.devices!) if (device.kind === 'person') delete device.name; });
  const person = device(alone, 'person');
  const more = exampleHome((settings) => {
    const locks = settings.devices!.filter(({ kind }) => kind === 'lock');
    const people = settings.devices!.filter(({ kind }) => kind === 'person');
    settings.devices!.push({ ...locks[0]!, id: 'back_door', entity: 'lock.back', name: 'Back door' }, { ...people[0]!, id: 'guest', entity: 'person.guest', name: 'Robin' });
  });
  const states = { [person.entity]: { state: 'home', attributes: { friendly_name: 'Alex Example' } }, 'lock.back': { state: 'unlocked' }, 'person.guest': { state: 'not_home' } };
  assert.equal(facts(alone, states).at(-1)?.text, 'Home');
  const texts = facts(more, states).map(({ text }) => text);
  assert.ok(texts.includes('Back door unlocked'), texts.join());
  assert.ok(texts.includes('Robin · away'), texts.join());
  const hass = { states: { [person.entity]: states[person.entity]! } } as { states: Record<string, HassState> };
  assert.equal(greetedName(hass, alone), 'Alex');
  assert.equal(greetedName(hass, more), '');
  speak('de');
  try {
    assert.ok(facts(more, states).some(({ text }) => text === `Robin · ${say('Away')}`), 'German keeps the capital of a noun');
  } finally { speak('en'); }
});

test('the weather of the morning is a sentence, with a temperature or without', () => {
  const home = exampleHome((settings) => { settings.home = { weather: 'weather.x' }; delete settings.devices; });
  const line = (attributes: object) => summaryLine({ states: { 'weather.x': { state: 'partlycloudy', attributes: { ...attributes } } } }, home,
    { hour: 9, warnings: [], lights: 0, forecast: [], roomOf: () => '' }).text;
  assert.equal(line({}), 'Good morning. Partly cloudy.');
  assert.equal(line({ temperature: 4 }), 'Good morning. 4° forecast and partly cloudy.');
});

test('a picture comes from Home Assistant’s own address, and its name can hold any character', () => {
  const hass = { hassUrl: (path: string) => 'http://ha.test' + path };
  assert.equal(pictureUrl(hass, '/api/cover'), 'http://ha.test/api/cover');
  assert.equal(pictureUrl(hass, 'https://covers.test/1'), 'https://covers.test/1');
  assert.equal(pictureUrl(undefined, '/api/cover'), '/api/cover');
  assert.equal(pictureUrl(hass, undefined), '');
  assert.equal(cssUrl('/Rock ’n’ "Roll" (it\'s)'), 'url("/Rock ’n’ %22Roll%22 (it\'s)")');
});
