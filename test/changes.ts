// What a tap changes on the screen: the elements that went, and those that came. A snapshot then says what a button does, and stays
// as it is when something else on the card changes.

/** So many of them are written out, each up to this length. For all of them stands a number. */
const SHOWN = 4;
const LENGTH = 160;

const hash = (text: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h.toString(16).padStart(8, '0');
};

/** A card's elements in order, each with its text. Like the recorded HTML (run.mts) without the CSS and the spaces between them. */
export const elementsOf = (html: string) => html
  .replace(/<style>[\s\S]*?<\/style>/g, '')
  .replace(/"data:([\w/+.-]+);base64,[^"]*"/g, (picture, type) => `"data:${type} ${hash(picture)}"`)
  .replace(/\s+/g, ' ').replace(/> </g, '><').split(/(?=<(?!\/))/);

/** What is in one list and not in the other, in order: “- ” went, “+ ” came. What moved did both. */
function difference(before: string[], after: string[]) {
  let start = 0, end = 0;
  while (start < Math.min(before.length, after.length) && before[start] === after[start]) start++;
  while (end < Math.min(before.length, after.length) - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  const a = before.slice(start, before.length - end), b = after.slice(start, after.length - end);
  /** How many elements the two have in common from there on. */
  const common = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) common[i]![j] = a[i] === b[j] ? common[i + 1]![j + 1]! + 1 : Math.max(common[i + 1]![j]!, common[i]![j + 1]!);
  }
  const lines: string[] = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (i < a.length && j < b.length && a[i] === b[j]) { i++; j++; }
    else if (j === b.length || (i < a.length && common[i + 1]![j]! >= common[i]![j + 1]!)) lines.push(`- ${a[i++]}`);
    else lines.push(`+ ${b[j++]}`);
  }
  return lines;
}

/** For a snapshot: how many elements went and came, and the first of them. Empty when nothing changed. */
export function changes(before: string[], after: string[]) {
  const lines = difference(before, after);
  if (!lines.length) return '';
  const gone = lines.filter((line) => line.startsWith('- ')).length;
  const shown = lines.slice(0, SHOWN).map((line) => (line.length > LENGTH ? `${line.slice(0, LENGTH)}…` : line));
  // What isn't written out is in the number, so no change goes unnoticed.
  const rest = shown.join() === lines.join() ? '' : ` ${hash(lines.join('\n'))}`;
  return [`html -${gone} +${lines.length - gone}${rest}`, ...shown].join('\n    ');
}
