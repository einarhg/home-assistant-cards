// The languages: that every file has all there is to say, and that the texts, numbers and dates come out right. What a language
// says is compared with its file, so a better translation breaks no test.
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { readSettings } from '../../config/load.mts';
import { FILES, HOLE, LANGUAGES, languageFor } from '../../src/core/languages.ts';
import type { Text } from '../../src/core/languages.ts';
import { oneDecimal } from '../../src/core/num.ts';
import { say, sayCount, sayList, sayParts, sayWord, speak, spoken } from '../../src/core/say.ts';
import { humanize } from '../../src/core/text.ts';
import { clock, dateText, durationText, timeText } from '../../src/core/time.ts';
import { unitsOf } from '../../src/core/units.ts';
import { readHome } from '../../src/home/home.ts';
import { flawIn, formsOf } from '../../src/home/own-words.ts';
import { HomeStore, SETTINGS_KEY } from '../../src/home/store.ts';
import { sources } from '../structure.mts';

beforeEach(() => speak('en'));
after(() => speak('en'));

const [first, model] = [...FILES][0]!;
const english = Object.values(model.texts).flatMap((texts) => Object.keys(texts));
const holesIn = (words: string) => [...new Set([...words.matchAll(HOLE)].map(([, name]) => name!))].sort();
/** What the file says, for a number of this form. */
function translation(id: string, text: Text, form = 'other') {
  const wording = Object.values(FILES.get(id)!.texts).find((texts) => text in texts)![text]!;
  return typeof wording === 'string' ? wording : wording[form]!;
}
const icelandic = (text: Text, form?: string) => translation('is', text, form);

test('every file in languages/ is a language, and a home can choose it', () => {
  assert.deepEqual(readdirSync('languages').filter((name) => name.endsWith('.json')).sort(), [...FILES.keys()].map((id) => `${id}.json`).sort());
  assert.deepEqual(LANGUAGES.map(({ id }) => id), ['en', ...FILES.keys()]);
  for (const [id, { name, clock, decimal }] of FILES) {
    assert.ok(name.trim() && ['12', '24'].includes(clock) && ['.', ','].includes(decimal), id);
    assert.deepEqual(Intl.PluralRules.supportedLocalesOf(id), [id], `${id} is a language that browsers can count in`);
  }
});

test('the English texts are each written once, and have no loose braces', () => {
  const twice = english.filter((text, i) => english.indexOf(text) !== i);
  assert.deepEqual(twice, []);
  for (const text of english) for (const part of text.split('|')) assert.equal(flawIn(part, text), undefined, text);
});

for (const [id, { texts }] of FILES) {
  test(`${id}.json has every text, each with all that fills it in`, () => {
    const keys = (from: typeof texts) => Object.fromEntries(Object.entries(from).map(([group, all]) => [group, Object.keys(all).sort()]));
    assert.deepEqual(keys(texts), keys(model.texts), `the same texts as ${first}.json, in the same groups`);
    const wrong = Object.values(texts).flatMap(Object.entries).flatMap(([text, wording]) => {
      const forms = typeof wording === 'string' ? { '': wording } : wording as Record<string, string>;
      if (typeof wording !== 'string' && Object.keys(forms).sort().join() !== [...formsOf(id)].sort().join()) return [`${text}: needs ${formsOf(id).join(', ')}`];
      if (typeof wording !== 'string' && !text.includes('|')) return [`${text}: has no number, so only one wording`];
      return Object.values(forms).flatMap((words) => {
        const flaw = flawIn(words, text);
        if (flaw) return [`${text}: ${flaw}`];
        // "One light on" needs no number.
        const lost = holesIn(text).filter((hole) => !holesIn(words).includes(hole) && !(hole === 'n' && text.includes('|')));
        return [...(lost.length ? [`${text}: leaves out ${lost.join(', ')}`] : []), ...(words !== words.trim() ? [`${text}: has a space at an end`] : [])];
      });
    });
    assert.deepEqual(wrong, []);
  });
}

test('every text is used, so nobody translates what never shows', () => {
  const code = sources().map(({ text }) => text).join('\n');
  // Home Assistant and devices say these. The names of the groups are on the page that corrects the texts.
  const heard = new Set([...Object.keys(model.texts['What Home Assistant and devices say']!), ...Object.keys(model.texts)]);
  assert.deepEqual(english.filter((text) => !heard.has(text) && !code.includes(`'${text}'`)), []);
});

test('a message at the bottom of the screen is never a bare text', () => {
  const bare = sources().flatMap(({ path, text }) => [...text.matchAll(/\btoast\((?:[^()]*\? )?['"`]\w.*|\breport\(.*\), (?:[^()]*\? )?['"`]\w.*/g)]
    .map(([call]) => `${path}: ${call}`));
  assert.deepEqual(bare, []);
});

test('a text comes out in the language of the page, filled in, without the note that tells it apart', () => {
  const some = () => [spoken(), say('Close'), say('Open [button]'), say('{name} is offline', { name: 'TV' }), say('In the {room:lower}', { room: 'Kitchen' })];
  assert.deepEqual(some(), ['en', 'Close', 'Open', 'TV is offline', 'In the kitchen']);
  speak('is');
  assert.deepEqual(some().slice(0, 4), ['is', icelandic('Close'), icelandic('Open [button]'), icelandic('{name} is offline').replace('{name}', 'TV')]);
  assert.ok(say('{name} is offline', { name: '$& {n}' }).includes('$& {n}'), 'a name stays as it is');
});

test('a text that is filled in with more than words comes in parts, in the order of the language', () => {
  const link = { any: 'thing' };
  assert.deepEqual(sayParts('The home has: {list}.', { list: link }), ['The home has: ', link, '.']);
  speak('en', () => ({ 'The home has: {list}.': '{list} is there' }));
  assert.deepEqual(sayParts('The home has: {list}.', { list: link }).filter(Boolean), [link, ' is there']);
});

test('a language of a country is that language, and one that the cards don’t speak is English', () => {
  assert.deepEqual([languageFor('is-IS')?.id, languageFor('en-GB'), languageFor('xx')], ['is', undefined, undefined]);
  for (const [language, close] of [['is-IS', icelandic('Close')], ['en-US', 'Close'], ['xx', 'Close'], ['', 'Close'], [undefined, 'Close']] as const) {
    speak(language);
    assert.equal(say('Close'), close, language);
  }
});

test('a number takes the form that the language has for it', () => {
  const text = '{n} light on|{n} lights on';
  const lights = (n: number) => sayCount(n, text);
  assert.deepEqual([0, 1, 2, 21].map(lights), ['0 lights on', '1 light on', '2 lights on', '21 lights on']);
  speak('is');
  const says = (n: number, form: string) => icelandic(text, form).replace('{n}', String(n));
  assert.deepEqual([0, 1, 2, 11, 21].map(lights), [says(0, 'other'), says(1, 'one'), says(2, 'other'), says(11, 'other'), says(21, 'one')]);
});

test('Icelandic keeps the count when several conflicting edits take the singular form', () => {
  speak('is');
  for (const n of [2, 11, 21, 31]) {
    const heading = sayCount(n, 'You both changed this place:|You both changed these {n} places:');
    assert.ok(heading.includes(String(n)), heading);
  }
});

test('an abbreviated duration at the end of a sentence has no doubled full stop', () => {
  for (const id of FILES.keys()) {
    speak(id);
    for (const minutes of [8, 60, 75]) {
      const time = durationText(minutes * 60000);
      const message = say('Its automation last ran {time} ago.', { time });
      assert.ok(message.includes(time) && !message.endsWith('..'), message);
    }
  }
});

test('French and German profiles use the local clock, decimal mark and number forms', () => {
  const lights = '{n} light on|{n} lights on';
  for (const [language, id, forms] of [
    ['fr-CA', 'fr', ['one', 'one', 'other', 'many']],
    ['de-AT', 'de', ['other', 'one', 'other', 'other']],
  ] as const) {
    speak(language);
    assert.equal(spoken(), id);
    assert.equal(say('Close'), translation(id, 'Close'));
    assert.equal(humanize('docked'), translation(id, 'Docked'));
    assert.equal(oneDecimal(21.5), '21,5');
    assert.equal(unitsOf({ locale: { language, time_format: 'language' } }).hour12, false);
    const counts = [0, 1, 2, 1_000_000];
    assert.deepEqual(counts.map((n) => sayCount(n, lights)), counts.map((n, i) => translation(id, lights, forms[i]).replace('{n}', String(n))));
  }
});

test('German lists keep the capitals of all room names', () => {
  speak('de');
  const rooms = ['Küche', 'Flur', 'Büro'];
  const list = sayList(rooms);
  for (const room of rooms) assert.ok(list.includes(room));
  speak('en');
  assert.equal(sayList(['Kitchen', 'Hall', 'Office']), 'Kitchen, hall and office');
});

test('what a device says is translated when the cards know the word, and else stays', () => {
  speak('is');
  assert.deepEqual([sayWord('Docked'), humanize('docked'), humanize('armed_away'), humanize('deep_clean_7')],
    [icelandic('Docked'), icelandic('Docked'), icelandic('Armed away'), 'Deep clean 7']);
});

test('the home’s own words win, also for one form of a number and for a word that the cards don’t know', () => {
  const lights = '{n} light on|{n} lights on';
  speak('is', (language) => (language === 'is' ? { Close: 'Loka þessu', [lights]: { one: 'Eitt ljós logar' }, Stationworking: 'Tæmir' } : {}));
  assert.deepEqual([say('Close'), say('Back'), sayWord('Stationworking')], ['Loka þessu', icelandic('Back'), 'Tæmir']);
  assert.deepEqual([1, 2].map((n) => sayCount(n, lights)), ['Eitt ljós logar', icelandic(lights).replace('{n}', '2')]);
  speak('en', (language) => (language === 'en' ? { Close: 'Shut' } : {}));
  assert.equal(say('Close'), 'Shut');
});

test('Icelandic has its own days, months, clock and decimals, which not every browser knows', () => {
  const at = Date.parse('2026-12-23T20:05:00Z');
  const units = unitsOf({ locale: { language: 'is', time_format: 'language' } });
  const when = { timeZone: 'Atlantic/Reykjavik', units };
  assert.equal(units.hour12, false);
  speak('is');
  const date = icelandic('{weekday} {day} {month}').replace('{weekday}', icelandic('Wednesday')).replace('{day}', '23').replace('{month}', icelandic('December'));
  assert.deepEqual([dateText(at, when), dateText(at, when, { weekday: 'short' }), dateText(at, when, { weekday: 'short', day: 'numeric' }), timeText(at, when)],
    [date, icelandic('Wed'), `${icelandic('Wed')} 23`, '20:05']);
  assert.deepEqual([oneDecimal(21.5), oneDecimal(-3), oneDecimal(null)], ['21,5', '-3,0', '–']);
  assert.ok(clock(when).date.includes(' '));
  assert.equal(unitsOf({ locale: { language: 'is', time_format: '12' } }).hour12, true, 'whoever reads Icelandic may still want 12 hours');
});

test('a home can choose its language and have its own words, and what is wrong with them is named', () => {
  const problems = (more: object) => readHome({ ...readSettings('studio') as object, ...more }).problems.map(({ path, message }) => `${path}: ${message}`);
  const lights = '{n} light on|{n} lights on';
  const languages = LANGUAGES.map(({ id }) => id);
  for (const language of ['fr', 'de']) {
    assert.deepEqual(problems({ home: { language }, texts: { [language]: { Close: '×' } } }), []);
  }
  assert.deepEqual(problems({ home: { language: 'is' }, texts: { is: { Close: 'Loka', [lights]: { one: 'Eitt ljós', other: '{n} ljós' }, 'Nobody says this': 'any more' } } }), []);
  assert.deepEqual(problems({ home: { language: 'xx' }, texts: { is: { Close: 5, Back: ' ', Save: 'R&B "<3"', Copy: 'Afrita {this}', [lights]: { few: '{n}' } }, xx: {} } }), [
    `home.language: expected one of ${languages.map((id) => JSON.stringify(id)).join(', ')}, got "xx"`,
    `texts.xx: is not a setting. Known here: ${languages.join(', ')}`,
    'texts.is.Close: expected some text, got 5', 'texts.is.Back: is empty',
    'texts.is.Copy: has {this}, which nothing fills in', `texts.is.${lights}.few: is not a setting. Known here: one, other`,
  ]);
});

test('the page speaks the language of whoever is signed in, unless the home wants another, and follows a change of either', async () => {
  const store = new HomeStore();
  const studio = readSettings('studio') as object;
  const connection = {};
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  const signedIn = (language: string) => store.connect({
    connection, locale: { language, time_format: 'language' }, callWS: async () => ({ [SETTINGS_KEY]: studio }),
  });
  signedIn('is');
  assert.equal(spoken(), 'is', 'also while the settings are on their way');
  await settle();
  assert.deepEqual([say('Close'), store.home?.units.language], [icelandic('Close'), 'is']);
  signedIn('en');
  await settle();
  assert.deepEqual([say('Close'), store.home?.units.language], ['Close', 'en']);
  await store.show({ ...studio, home: { language: 'is' }, texts: { is: { Close: 'Loka þessu' }, en: { Close: 'Shut' } } });
  assert.deepEqual([say('Close'), store.home?.units.language], ['Loka þessu', 'is']);
  await store.show({ ...studio, home: { language: 'en', clock: 5 }, texts: { en: { Close: 'Shut' } } });
  assert.deepEqual([store.trouble.kind, say('Close')], ['wrong', 'Loka þessu'], 'with a mistake in them, the settings before count for the words too');
});
