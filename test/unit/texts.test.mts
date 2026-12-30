// Correcting the cards' texts: finding one by what the screen says, and what that leaves in the settings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HomeTexts } from '../../src/features/setup/texts.ts';
import type { Settings } from '../../src/home/settings.ts';

const LIGHTS = '{n} light on|{n} lights on';
/** Somebody corrects the Icelandic of a home that has these words of its own. */
function correcting(texts?: Settings['texts']) {
  const settings: Settings = { version: 2, rooms: {}, ...(texts && { texts }) };
  const page = new HomeTexts(() => settings);
  page.language = 'is';
  const saved = () => {
    const next = structuredClone(settings);
    page.putIn(next);
    return next.texts;
  };
  const find = (query: string) => {
    page.query = query;
    return page.found().map(({ text }) => text);
  };
  return { page, saved, find };
}

test('a text is found by what the screen says, in either language, with a name or a number in it, and without accents', () => {
  const { find, page } = correcting({ is: { Close: 'Loka þessu', Radio: 'Útvarpið', '{name} is offline': '{name} næst ekki', [LIGHTS]: { other: '{n} perur lýsa' } } });
  for (const [query, text] of [
    ['Loka þessu', 'Close'], ['close', 'Close'], ['utvarpid', undefined], ['utvarpið', 'Radio'], ['Stofa næst ekki', '{name} is offline'], ['3 perur lýsa', LIGHTS],
  ] as const) assert.equal(find(query)[0], text, query);
  page.query = 'Loka þessu';
  assert.ok(page.known);
  page.query = 'Stationworking';
  assert.ok(!page.known, 'a device may say it');
});

/** What the cards say themselves. */
const theirs = (page: HomeTexts, text: string, form = '') => page.rows().find((row) => row.text === text)!.boxes.find((box) => box.form === form)!.cards;

test('a correction goes into the settings, and one that says what the cards say leaves nothing there', () => {
  const { page, saved } = correcting({ en: { Close: 'Shut' }, is: { Back: 'Aftur á bak', Save: 'Geyma' } });
  assert.equal(page.changed, false);
  page.type('Close', '', ' Loka\n þessu ');
  page.type('Back', '', theirs(page, 'Back'));
  page.type('Save', '', '');
  assert.deepEqual([page.changed, saved()], [true, { en: { Close: 'Shut' }, is: { Close: 'Loka þessu' } }]);
  page.type('Close', '', '');
  assert.deepEqual(saved(), { en: { Close: 'Shut' } });
  page.language = 'en';
  page.type('Close', '', 'Close');
  assert.equal(saved(), undefined, 'nothing empty stays behind');
});

test('each form of a number is corrected on its own', () => {
  const { page, saved, find } = correcting({ is: { [LIGHTS]: { other: '{n} perur lýsa' } } });
  find('perur lýsa');
  const [one, other] = ['one', 'other'].map((form) => theirs(page, LIGHTS, form));
  assert.deepEqual(page.found()[0]?.boxes, [{ form: 'one', cards: one, words: one }, { form: 'other', cards: other, words: '{n} perur lýsa' }]);
  page.type(LIGHTS, 'one', 'Ein pera lýsir');
  assert.deepEqual(saved(), { is: { [LIGHTS]: { one: 'Ein pera lýsir', other: '{n} perur lýsa' } } });
});

test('a word that only a device says can be added, and is gone again when its box is empty', () => {
  const { page, saved } = correcting();
  page.query = ' Stationworking ';
  page.add();
  assert.deepEqual(page.found()[0], { text: 'Stationworking', group: undefined, own: true, boxes: [{ form: '', cards: 'Stationworking', words: '' }] });
  assert.equal(saved(), undefined);
  page.type('Stationworking', '', 'Tæmir');
  assert.deepEqual(saved(), { is: { Stationworking: 'Tæmir' } });
});

test('what would break a card is named, with the text it is in', () => {
  const { page } = correcting();
  page.type('Close', '', 'Loka {n}');
  page.type(LIGHTS, 'one', '{m} ljós');
  page.type('Back', '', '');
  assert.deepEqual(page.problems, [
    { path: 'Close', code: 'wording', message: 'has {n}, which nothing fills in' },
    { path: '{n} light on / {n} lights on', code: 'wording', message: 'has {m}, which nothing fills in. Known here: {n}' },
  ]);
});
