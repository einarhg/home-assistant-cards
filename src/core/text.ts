// Small helpers for texts.

import { sayWord } from './say.ts';

/** An address for a style: a quote or a line break in it would end it too early. */
export const cssUrl = (address: string) => `url("${address.replace(/["\\\n]/g, encodeURIComponent)}")`;

/** First letter upper case. */
export const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** An HA state value as words: "go_charging" becomes "Go charging", or what that is in the page's language. */
export const humanize = (s: unknown) => sayWord(cap(String(s).replace(/_/g, ' ')));
