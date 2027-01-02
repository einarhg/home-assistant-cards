// Every text on the screen goes through `say`, in the language of the page.
//
// Unlike the home, the language isn't handed in. It is one for the whole page, there is one before there is a home, and every text
// needs it. home/store.ts sets it: what whoever is signed in has chosen in Home Assistant, unless the home wants another one.

import { HOLE, NOTE, languageFor } from './languages.ts';
import type { Counted, Holes, Text, Wording } from './languages.ts';

type Value = string | number;
type Values = Readonly<Record<string, Value | undefined>>;
type Texts = Readonly<Record<string, Wording | undefined>>;
interface Page { id: string; decimal: string; texts: Texts; own: Texts; rules: Intl.PluralRules }
let page: Page = { id: 'en', decimal: '.', texts: {}, own: {}, rules: new Intl.PluralRules('en') };

/** From now on the page speaks this language, or English when the cards don't. `own`: the home's own words in place of the cards'. */
export function speak(language: string | undefined, own: (id: string) => Texts = () => ({})) {
  const { id, file } = languageFor(language || 'en') ?? { id: 'en', file: undefined };
  page = {
    id, decimal: file?.decimal ?? '.', texts: Object.assign({}, ...Object.values(file?.texts ?? {})) as Texts, own: own(id), rules: new Intl.PluralRules(id),
  };
}
/** The language of the page. */
export const spoken = () => page.id;

const fill = (words: string, values: Values = {}) => words.replace(NOTE, '').replace(HOLE, (hole, name: string, how?: string) => {
  const value = values[name];
  return value === undefined ? hole : how === 'lower' ? String(value).toLowerCase() : String(value);
});

type Filled<T extends string> = [Holes<T>] extends [never] ? [] : [values: Readonly<Record<Holes<T>, Value>>];
const wordsFor = (text: string) => {
  const wording = page.own[text] ?? page.texts[text];
  return typeof wording === 'string' ? wording : text;
};
/** say('Close'), or say('{name} is offline', { name }). */
export function say<T extends Exclude<Text, Counted>>(text: T, ...[values]: Filled<T>) {
  return fill(wordsFor(text), values);
}

/** What `make` says without the home's own words: for a text that leaves the home. */
export function saidPlainly<T>(make: () => T): T {
  const before = page;
  page = { ...before, own: {} };
  try { return make(); } finally { page = before; }
}

/** The parts of a text that is filled in with more than words, such as a link. For a template: ${sayParts('Read {guide}.', { guide: link })}. */
export function sayParts<T extends Exclude<Text, Counted>>(text: T, values: Readonly<Record<Holes<T>, unknown>>): unknown[] {
  const given: Readonly<Record<string, unknown>> = values;
  return wordsFor(text).replace(NOTE, '').split(/(\{\w+\})/).map((part) => (part.startsWith('{') ? given[part.slice(1, -1)] ?? part : part));
}

/** sayCount(3, '{n} light on|{n} lights on'). `values`: what else fills it in, or how the number looks. */
export function sayCount<T extends Counted>(n: number, text: T, values?: Readonly<Record<Exclude<Holes<T>, 'n'>, Value> & { n?: Value }>) {
  const form = page.rules.select(n);
  const words = (wording: Wording | undefined) => (typeof wording === 'string' ? wording : wording?.[form]);
  const [one = '', many = ''] = text.split('|');
  return fill(words(page.own[text]) ?? words(page.texts[text]) ?? (n === 1 ? one : many), { n, ...values });
}

/** What doesn't stand first in its line, so in small letters. German keeps them as they are: its nouns have a capital anywhere. */
export const midLine = (words: string) => (languageFor(page.id)?.file?.keepCase ? words : words.toLowerCase());

/** "Kitchen, hallway and office". */
export function sayList(names: readonly string[]) {
  const words = names.map((name, i) => (i ? midLine(name) : name));
  const last = words.pop() ?? '';
  return words.length ? say('{list} and {last}', { list: words.join(', '), last }) : last;
}

/** What Home Assistant or a device says, such as "Docked": in the page's language when the cards or the home know the word, else as it is. */
export const sayWord = wordsFor;

/** A number as the page's language writes it: "21.5", or "21,5". */
export const numberText = (number: number | string) => String(number).replace('.', page.decimal);
