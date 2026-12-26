/** Settings as JSON for people: what fits on a line stays on it. */
export function print(value: unknown, indent = ''): string {
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);
  const line = JSON.stringify(value, null, 1).replace(/\[\n\s*/g, '[').replace(/\n\s*\]/g, ']').replace(/\n\s*/g, ' ');
  if (indent && line.length + indent.length <= 118) return line;
  const inner = indent + '  ';
  const [open, items, close] = Array.isArray(value) ? ['[', value.map((v) => print(v, inner)), ']'] as const
    : ['{', Object.entries(value).map(([key, v]) => `${JSON.stringify(key)}: ${print(v, inner)}`), '}'] as const;
  return items.length ? `${open}\n${items.map((item) => inner + item).join(',\n')}\n${indent}${close}` : open + close;
}
