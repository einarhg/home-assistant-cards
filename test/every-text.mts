// Every text of the cards in other words, for the drawings that look at how texts show.

import { FILES, NOTE } from '../src/core/languages.ts';
import type { Wording } from '../src/core/languages.ts';

const [first] = FILES.values();
/** Every text, as it is asked for: in English, some with a note in brackets or a second form for several. */
export const TEXTS = Object.values(first!.texts).flatMap((group) => Object.keys(group));

/** A home's own words for each of them. `words` makes them from the English ones. */
export const everyText = (words: (english: string) => string): Record<string, Wording> => Object.fromEntries(TEXTS.map((text) => {
  const [one = '', other] = text.split('|').map((form) => words(form.replace(NOTE, '')));
  return [text, other === undefined ? one : { one, other }];
}));
