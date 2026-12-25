// A room's name that can go on in a second line where it is narrow: on the plan, or as a title on a phone with larger text.

import { html } from './html.ts';
import type { Html } from './html.ts';

/** Shorter words have room, or nearly. */
const LONG = 9;
/** An ending is a word of its own once this many names have it, and has at least this many letters, with this many before it. */
const SHARED = 3, ENDING = 4, BEFORE = 3;

const lastWord = (name: string) => /[^\s-]*$/.exec(name.toLowerCase())![0];

/**
 * Where a long word at the end of a name is made of two: before the ending that most of the home's names share, such as Schlaf|zimmer beside
 * Badezimmer and Wohnzimmer. No dictionary, so it works in any language that writes such names as one word. 0: nowhere.
 */
export function splitAt(name: string, names: readonly string[]) {
  const word = lastWord(name);
  if (word.length < LONG) return 0;
  const words = [...new Set(names.map(lastWord))];
  let best = 0, most = SHARED - 1;
  // From the longest ending to the shortest: of those that as many share, the longest is the word.
  for (let length = word.length - BEFORE; length >= ENDING; length--) {
    const shared = words.filter((other) => other.endsWith(word.slice(-length))).length;
    if (shared > most) [best, most] = [name.length - length, shared];
  }
  return best;
}

/** The name of one of these rooms for the page, with splitCss. One with a soft hyphen of its own is split there and nowhere else. */
export function nameHtml(name: string, rooms: readonly { name: string }[]): Html | string {
  const at = name.includes('\u00ad') ? 0 : splitAt(name, rooms.map((room) => room.name));
  return at ? html`<span>${name.slice(0, at)}<i class="split"></i>${name.slice(at)}</span>` : name;
}

/** A hyphen that only shows where the line ends there. It isn't in the text, which stays the name. */
export const splitCss = '.split::before{content:"\\ad"}';
