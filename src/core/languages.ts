// Which languages the cards speak, and every text they have. The texts are in English in the code, and in languages/ in every
// other language, a file for each (languages/README.md). say.ts puts them on the screen.

import german from '../../languages/de.json' with { type: 'json' };
import french from '../../languages/fr.json' with { type: 'json' };
import icelandic from '../../languages/is.json' with { type: 'json' };

/** What a text is in a language: the same for every number, or one for each form it has (Intl.PluralRules). */
export type Wording = string | Readonly<Record<string, string | undefined>>;
export interface LanguageFile {
  /** As its speakers call it. */
  name: string;
  /** 12 or 24 hours, and what is between 21 and 5. A browser may not know the language: Chrome knows no Icelandic. */
  clock: string;
  decimal: string;
  /** Names and words keep their capital in the middle of a line, for a language that writes nouns with one. */
  keepCase?: boolean;
  /** By where they show, for whoever reads the file. */
  texts: Readonly<Record<string, Readonly<Record<string, Wording>>>>;
}
/** By the language's code in Home Assistant. A new one is a file and a line here. */
const files = { is: icelandic, fr: french, de: german };
export const FILES: ReadonlyMap<string, LanguageFile> = new Map(Object.entries(files));
/** The file for "is", also for "is-IS". */
export const languageFor = (language: string) => [language, language.split('-')[0]!].map((id) => ({ id, file: FILES.get(id) })).find(({ file }) => file);

/** Every language that a home can choose. */
export const LANGUAGES: readonly { id: string; name: string }[] = [{ id: 'en', name: 'English' }, ...[...FILES].map(([id, { name }]) => ({ id, name }))];

type Groups = (typeof files)[keyof typeof files]['texts'];
/** Where the texts show. A name is a text too, for the page that corrects them. */
export type Group = keyof Groups;
/** Every text of the cards. TypeScript refuses one that isn't in the file: a new text is written in every language at once. */
export type Text = { [G in keyof Groups]: keyof Groups[G] }[keyof Groups];
/** One that goes with a number, with both English forms: "{n} light on|{n} lights on". */
export type Counted = Extract<Text, `${string}|${string}`>;
/** What a text is filled in with: "name" for "{name} is offline". */
export type Holes<T extends string> = T extends `${string}{${infer Hole}}${infer Rest}`
  ? (Hole extends `${infer Name}:${string}` ? Name : Hole) | Holes<Rest> : never;
/** A text that stands for itself, for tables of words. */
export type Word = { [T in Text]: T extends `${string}{${string}` | Counted ? never : T }[Text];

/** Tells apart what is one word only in English: "Open [button]" and "Open". Nobody sees it. */
export const NOTE = / \[[a-z ]+\]$/;
/** What is filled in: `{room}`, or `{room:lower}` for the same in small letters. */
export const HOLE = /\{(\w+)(?::(\w+))?\}/g;
