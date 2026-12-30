// The cards' texts, and what somebody wants them to say instead: for whoever finds a translation wrong, or says it differently at
// home. What is typed stays here until it goes into the settings (`texts`). texts-view.ts draws it.

import type { Group, Wording } from '../../core/languages.ts';
import { spoken } from '../../core/say.ts';
import { cardWords, flawIn, formsOf, ownWordsIn } from '../../home/own-words.ts';
import { isRecord } from '../../home/rules.ts';
import type { Problem } from '../../home/rules.ts';
import type { Settings } from '../../home/settings.ts';

/** One for each form that the language has for a number, and one without a name for any other text. */
interface Box {
  form: string;
  /** What the cards say, and what is in the box now. */
  cards: string;
  words: string;
}
export interface TextRow {
  text: string;
  /** Where it shows. A word that only a device says has no group. */
  group: Group | undefined;
  /** The home has its own words for it. */
  own: boolean;
  boxes: Box[];
}

/** A text as people read it. */
export const english = (text: string) => text.replace('|', ' / ');
const inForm = (wording: Wording | undefined, form: string) => (typeof wording === 'object' ? wording[form] : wording);
const tidy = (words: string) => words.replace(/\s*\n\s*/g, ' ').trim();
/** Small letters without their accents, so "lysing" finds "Lýsing". */
export const plain = (words: string) => words.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export class HomeTexts {
  language = spoken();
  query = '';
  /** The groups that are open on the page. */
  readonly opened = new Set<string>();
  private readonly settings: () => unknown;
  /** By box: what somebody typed. */
  private readonly typed = new Map<string, { language: string; text: string; words: string }>();

  /** A group was opened or closed on the page. False when that is known already. */
  toggle(group: string | undefined, open: boolean) {
    if (group === undefined || open === this.opened.has(group)) return false;
    if (open) this.opened.add(group);
    else this.opened.delete(group);
    return true;
  }

  /** `settings`: the home's, as they are now. */
  constructor(settings: () => unknown) {
    this.settings = settings;
  }

  private boxOf(language: string, text: string, form: string) {
    return this.typed.get(JSON.stringify([language, text, form]));
  }

  /** Every text in a language, with what is in its boxes. First the words that only devices say. */
  rows(language = this.language): TextRow[] {
    const settings = this.settings();
    const own = new Map(Object.entries(ownWordsIn(isRecord(settings) ? settings.texts : undefined, language)));
    const cards = cardWords(language).flatMap(({ group, texts }) => texts.map(([text, wording]) => ({ text, wording, group })));
    const known = new Set(cards.map(({ text }) => text));
    const added = [...this.typed.values()].filter((typed) => typed.language === language).map(({ text }) => text);
    const said = [...new Set([...own.keys(), ...added])].filter((text) => !known.has(text)).map((text) => ({ text, wording: text, group: undefined }));
    return [...said, ...cards].map(({ text, wording, group }) => ({
      text, group, own: own.has(text) || !group,
      boxes: (text.includes('|') ? formsOf(language) : ['']).map((form) => {
        const theirs = inForm(wording, form) ?? '';
        return { form, cards: theirs, words: this.boxOf(language, text, form)?.words ?? inForm(own.get(text), form) ?? theirs };
      }),
    }));
  }

  /**
   * What the search finds, the closest first. People type what the screen says, also a name or a number that a text is filled in
   * with. So the texts with most of the words count, not only those with all.
   */
  found(): TextRow[] {
    const query = plain(this.query.trim());
    const wanted = query.split(/\s+/).filter(Boolean);
    const rated = this.rows().map((row) => {
      const all = [row.text, ...row.boxes.flatMap(({ cards, words }) => [cards, words])].map(plain);
      return {
        row, hits: wanted.filter((word) => all.some((words) => words.includes(word))).length,
        far: Math.min(...all.map((words) => Math.abs(words.length - query.length))),
      };
    });
    const most = Math.max(...rated.map(({ hits }) => hits));
    return most ? rated.filter(({ hits }) => hits === most).sort((a, b) => a.far - b.far).map(({ row }) => row) : [];
  }

  /** Whether there is a text that is just what the search says. If not, a device may say it. */
  get known() {
    const query = this.query.trim();
    return this.rows().some(({ text, boxes }) => text === query || boxes.some(({ words }) => words === query));
  }

  type(text: string, form: string, words: string) {
    const { language } = this;
    this.typed.set(JSON.stringify([language, text, form]), { language, text, words });
  }

  /** Gives a box to what the search says: a word of a device that the cards don't know. */
  add() { this.type(this.query.trim(), '', ''); }

  get changed() { return this.typed.size > 0; }
  get problems(): Problem[] {
    return [...this.typed.values()].flatMap(({ text, words }) => {
      const message = tidy(words) && flawIn(tidy(words), text);
      return message ? [{ path: english(text), code: 'wording', message }] : [];
    });
  }

  /** Puts what was typed into the settings. Where a box is empty, or says what the cards say, nothing is left there. */
  putIn(settings: Settings) {
    const typed = [...this.typed.values()];
    const texts = { ...settings.texts };
    for (const language of new Set(typed.map((one) => one.language))) {
      const changed = new Set(typed.filter((one) => one.language === language).map(({ text }) => text));
      const own = Object.entries(texts[language] ?? {}).filter(([text]) => !changed.has(text));
      for (const { text, boxes } of this.rows(language)) {
        const words = boxes.map(({ form, cards, words }) => [form, tidy(words), cards] as const).filter(([, words, cards]) => words && words !== cards);
        if (changed.has(text) && words.length) own.push([text, words[0]![0] ? Object.fromEntries(words) : words[0]![1]]);
      }
      if (own.length) texts[language] = Object.fromEntries(own);
      else delete texts[language];
    }
    if (Object.keys(texts).length) settings.texts = texts;
    else delete settings.texts;
  }
}
