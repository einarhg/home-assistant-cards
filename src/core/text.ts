// Small text helpers for building HTML strings.

import { sayWord } from './say.ts';

/** Escapes text for use inside HTML or an attribute value. Use it on everything that comes from HA. */
export const esc = (s: unknown) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => htmlEntities[c] ?? c);

const htmlEntities: Readonly<Record<string, string | undefined>> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
};

/** An address for a style: a quote or a line break in it would end it too early. In HTML it still needs `esc`. */
export const cssUrl = (address: string) => `url("${address.replace(/["\\\n]/g, encodeURIComponent)}")`;

/** First letter upper case. */
export const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** An HA state value as words: "go_charging" becomes "Go charging", or what that is in the page's language. */
export const humanize = (s: unknown) => sayWord(cap(String(s).replace(/_/g, ' ')));
