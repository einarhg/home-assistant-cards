// A template as text, for tests without a browser: what is written in it, and between that what fills it in. Nothing is made safe here.
// That is up to lit-html, and test/names.mts sees that it does.

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

export function textOf(value: unknown): string {
  if (Array.isArray(value)) return value.map(textOf).join('');
  if (!isRecord(value)) return typeof value === 'symbol' ? '' : String(value ?? '');
  const { strings, values } = value;
  if (!Array.isArray(strings) || !Array.isArray(values)) return textOf(values); // raw(…), and what else isn't a template
  return strings.map((text, i) => String(text) + textOf(values[i])).join('');
}
