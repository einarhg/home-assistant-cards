// The home's own words for the cards' texts: `texts` in its settings, by language and then by the English text. For whoever finds a
// translation wrong, or says it differently at home. They win over the cards' own (core/say.ts), as soon as they are saved.

import { FILES, HOLE, NOTE } from '../core/languages.ts';
import type { Group, Wording } from '../core/languages.ts';
import { say } from '../core/say.ts';
import { isRecord, mistake } from './rules.ts';
import type { Problem, Rule } from './rules.ts';

export type OwnWords = Record<string, Wording>;

/** The forms that a language has for a number: "one" and "other" in English and Icelandic. */
export const formsOf = (language: string) => new Intl.PluralRules(language).resolvedOptions().pluralCategories as readonly string[];
const holesIn = (words: string) => [...new Set([...words.matchAll(HOLE)].map(([, name]) => name!))];

/** What is wrong with some words for a text: they go into HTML as they are, and can only have braces that the text has too. */
export function flawIn(words: string, text: string): string | undefined {
  if (!words.trim()) return say('is empty');
  if (/[<>"]|&(?! )/.test(words)) return say('can’t have {signs} in it', { signs: '< > " &' });
  const known = holesIn(text);
  // What is left of the braces once the right ones are out.
  const rest = words.replace(HOLE, (hole, name: string, how = 'lower') => (known.includes(name) && how === 'lower' ? '' : hole));
  const [braces] = /[{}][^{}]*[{}]?/.exec(rest) ?? [];
  if (!braces) return undefined;
  return known.length ? say('has {braces}, which nothing fills in. Known here: {names}', { braces, names: known.map((name) => `{${name}}`).join(', ') })
    : say('has {braces}, which nothing fills in', { braces });
}

function flawsIn(wording: unknown, text: string, language: string, path: string): Problem[] {
  const look = (words: unknown, at: string): Problem[] => {
    const message = typeof words === 'string' && flawIn(words, text);
    return typeof words !== 'string' ? [mistake(at, say('some text'), words)] : message ? [{ path: at, message }] : [];
  };
  if (!isRecord(wording) || !text.includes('|')) return look(wording, path);
  const forms = formsOf(language);
  return Object.entries(wording).flatMap(([form, words]) => (forms.includes(form) ? look(words, `${path}.${form}`)
    : [{ path: `${path}.${form}`, message: say('is not a setting. Known here: {names}', { names: forms.join(', ') }) }]));
}

/** A text that the cards don't have is no mistake: an older version had it, or a device says it. */
export const ownWords = (language: string): Rule<OwnWords> => ({
  schema: {
    type: 'object',
    additionalProperties: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'object', additionalProperties: { type: 'string', minLength: 1 } }] },
  },
  check(value, path, problems) {
    if (!isRecord(value)) return void problems.push(mistake(path, say('named entries'), value));
    for (const [text, wording] of Object.entries(value)) problems.push(...flawsIn(wording, text, language, `${path}.${text}`));
  },
});

/** The ones for a language, from settings that may have mistakes. */
export const ownWordsIn = (texts: unknown, language: string): OwnWords => Object.fromEntries(
  Object.entries(isRecord(texts) && isRecord(texts[language]) ? texts[language] : {})
    .filter((entry): entry is [string, Wording] => !flawsIn(entry[1], entry[0], language, '').length),
);

/** Every text with the cards' own words for it, by where it shows. In English these are the text itself. */
export function cardWords(language: string): { group: Group; texts: [text: string, wording: Wording][] }[] {
  const file = FILES.get(language);
  const [any] = FILES.values();
  return Object.entries((file ?? any)!.texts).map(([group, texts]) => ({
    group: group as Group,
    texts: Object.entries(texts).map(([text, wording]): [string, Wording] => {
      const [one = '', other] = text.split('|');
      return [text, file ? wording : other === undefined ? text.replace(NOTE, '') : { one, other }];
    }),
  }));
}
