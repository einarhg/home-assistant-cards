// Small text helpers for building HTML strings.

/** Escapes text for use inside HTML or an attribute value. Use it on everything that comes from HA. */
export const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** First letter upper case. */
export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** An HA state value as words: "go_charging" becomes "Go charging". */
export const humanize = (s) => cap(String(s).replace(/_/g, ' '));
