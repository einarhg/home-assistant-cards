// Rules for settings. Each rule checks a value and says what is wrong with it in words, and describes itself as a JSON
// Schema, so the check, the TypeScript type, the schema for editors and the reference in docs/settings.md are one thing.

export interface Problem {
  /** Where, such as rooms.kitchen.light */
  path: string;
  message: string;
}
type Schema = Record<string, unknown>;

export interface Rule<T> {
  /** Only for TypeScript: what a checked value is. */
  readonly type?: T;
  readonly schema: Schema;
  readonly optional?: true;
  readonly about?: string;
  check(value: unknown, path: string, problems: Problem[]): void;
}
type Optional<T> = Rule<T> & { readonly optional: true };
export type Of<R> = R extends Rule<infer T> ? T : never;
type Fields = Record<string, Rule<unknown>>;
export type Shape<F extends Fields> = {
  [K in keyof F as F[K] extends Optional<unknown> ? never : K]: Of<F[K]>;
} & {
  [K in keyof F as F[K] extends Optional<unknown> ? K : never]?: Of<F[K]> | undefined;
};

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A value as it is shown in a message, cut short. */
function shown(value: unknown) {
  if (value === undefined) return 'nothing';
  const text = JSON.stringify(value) ?? String(value);
  return text.length > 60 ? text.slice(0, 57) + '…' : text;
}

/** A rule for a single value. `expected` finishes the sentence "expected …". */
function rule<T>(expected: string, schema: Schema, fits: (value: unknown) => boolean): Rule<T> {
  return {
    schema,
    check(value, path, problems) {
      if (!fits(value)) problems.push({ path, message: `expected ${expected}, got ${shown(value)}` });
    },
  };
}

export const text = rule<string>('some text', { type: 'string', minLength: 1 }, (v) => typeof v === 'string' && v.trim() !== '');
export const number = rule<number>('a number', { type: 'number' }, (v) => typeof v === 'number' && Number.isFinite(v));
export const positive = rule<number>('a number above 0', { type: 'number', exclusiveMinimum: 0 }, (v) => typeof v === 'number' && v > 0 && Number.isFinite(v));
export const percent = rule<number>('a whole number from 0 to 100', { type: 'integer', minimum: 0, maximum: 100 },
  (v) => Number.isInteger(v) && Number(v) >= 0 && Number(v) <= 100);
export const flag = rule<boolean>('true or false', { type: 'boolean' }, (v) => typeof v === 'boolean');
/** Text of one form. */
const written = (says: string, form: RegExp) =>
  rule<string>(says, { type: 'string', pattern: form.source }, (v) => typeof v === 'string' && form.test(v));
export const icon = written('an icon like mdi:sofa', /^[a-z]+:[a-z0-9-]+$/);
export const colour = written('a colour like #fb923c', /^#[0-9a-fA-F]{6}$/);
export const id = written('an ID of small letters, digits and dashes, starting with a letter', /^[a-z][a-z0-9_-]*$/);
const SHAPES = new Set(('svg g path rect circle ellipse line polyline polygon text tspan textpath defs lineargradient radialgradient stop pattern clippath mask'
  + ' marker symbol use image title desc filter animate animatetransform animatemotion mpath set style').split(' '));
/** What a drawing has that could run code or load something, or undefined. Everybody at home sees it with their own rights. */
function unsafe(svg: string) {
  const other = [...svg.matchAll(/<\s*([a-z][\w:-]*)/gi)].map((m) => m[1]!).find((name) => !SHAPES.has(name.toLowerCase()) && !/^fe[a-z]+$/i.test(name));
  if (other) return `<${other}>`;
  return svg.match(/[\s"'/]on[a-z]+\s*=/i)?.[0].slice(1) ?? svg.match(/href\s*=\s*(?!["']?\s*(?:#|data:image\/(?:png|jpeg|gif|webp)[;,]))\S{0,24}/i)?.[0]
    ?? svg.match(/attributeName\s*=\s*["']?\s*(?:xlink:)?href/i)?.[0] ?? svg.match(/url\(\s*(?!(?:["']|&quot;)?#)[^)]{0,24}|@import/i)?.[0];
}
/** An SVG drawing as text. */
export const drawing: Rule<string> = {
  schema: { type: 'string', minLength: 1 },
  check(value, path, problems) {
    text.check(value, path, problems);
    const found = typeof value === 'string' && unsafe(value);
    if (found) problems.push({ path, message: `a drawing may not run code or load anything: ${found}` });
  },
};
/** The code of a device module. It gets all it needs from the cards, so it loads nothing. Whether it works shows when it runs. */
export const code: Rule<string> = {
  schema: { type: 'string', minLength: 1, contentMediaType: 'text/javascript' },
  check(value, path, problems) {
    const say = (message: string) => problems.push({ path, message });
    const bare = typeof value === 'string' ? value.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '') : '';
    if (!/\bexport\s+default\b/.test(bare)) say(`expected the code of a device module, with \`export default\`, got ${shown(value)}`);
    else if (/^\s*import\b|\bimport\s*\(/m.test(bare)) say('a device module can\'t import anything: it is given `base` and helpers');
  },
};
/** Home Assistant makes these. They may start with a digit: "2nd_floor", or random letters and digits in an old home. */
export const areaId = written('the ID of an area in Home Assistant', /^[a-z0-9][a-z0-9_-]*$/);
/** A page of this Home Assistant, never another site. */
export const isDashboardPath = (v: unknown): v is string => typeof v === 'string' && /^\/(?!\/)[\w/-]+$/.test(v);
export const page = rule<string>('a page like /home-map/home', { type: 'string', pattern: '^/(?!/)[\\w/-]+$' }, isDashboardPath);

const numbers = (count: number) => (v: unknown) => Array.isArray(v) && v.length === count && v.every((n) => typeof n === 'number' && Number.isFinite(n));
const tuple = <T>(expected: string, count: number) =>
  rule<T>(expected, { type: 'array', items: { type: 'number' }, minItems: count, maxItems: count }, numbers(count));
export type Point = readonly [number, number];
export const point = tuple<Point>('a place [x, y]', 2);
export const line = tuple<readonly [number, number, number, number]>('a line [x1, y1, x2, y2]', 4);
export const box = tuple<readonly [number, number, number, number]>('a box [x, y, width, height]', 4);
export const matrix = tuple<readonly [number, number, number, number, number, number]>('six numbers [a, b, c, d, e, f]', 6);

/** An entity ID, of one of the given domains if any are given. */
export function entity(...domains: string[]): Rule<string> {
  const example = `${domains[0] ?? 'sensor'}.kitchen`;
  const pattern = `^(?:${domains.length ? domains.join('|') : '[a-z_]+'})\\.[a-z0-9_]+$`;
  const expected = domains.length > 1 ? `an entity ID that starts with ${domains.map((d) => d + '.').join(' or ')}` : `an entity ID like ${example}`;
  return rule(expected, { type: 'string', pattern }, (v) => typeof v === 'string' && new RegExp(pattern).test(v));
}

export function oneOf<T extends string | number>(...values: T[]): Rule<T> {
  return rule(values.length > 1 ? `one of ${values.map(shown).join(', ')}` : shown(values[0]), { enum: values }, (v) => values.includes(v as T));
}

/** Also accepts values that older settings may have. They do nothing any more, so the reference and the schema leave them out. */
export const formerly = <T>(field: Rule<T>, ...values: readonly string[]): Rule<T> => ({
  schema: field.schema,
  check(value, path, problems) {
    if (!values.some((old) => old === value)) field.check(value, path, problems);
  },
});

export function list<T>(item: Rule<T>, least = 0): Rule<T[]> {
  return {
    schema: { type: 'array', items: item.schema, ...(least && { minItems: least }) },
    check(value, path, problems) {
      if (Array.isArray(value) && value.length >= least) value.forEach((v, i) => item.check(v, `${path}[${i}]`, problems));
      else problems.push({ path, message: `expected a list${least ? ` of at least ${least}` : ''}, got ${shown(value)}` });
    },
  };
}

/** Named entries, such as the rooms by their ID. */
export function byName<T>(item: Rule<T>, key: Rule<string> = id): Rule<Record<string, T>> {
  return {
    schema: { type: 'object', additionalProperties: item.schema, ...(key.schema.pattern ? { propertyNames: { pattern: key.schema.pattern } } : {}) },
    check(value, path, problems) {
      if (!isRecord(value)) return void problems.push({ path, message: `expected named entries, got ${shown(value)}` });
      for (const [name, v] of Object.entries(value)) {
        key.check(name, `the name of ${path}.${name}`, problems);
        item.check(v, `${path}.${name}`, problems);
      }
    },
  };
}

/** Fixed fields. A field that isn't known is a mistake, so a wrong name never goes unnoticed. */
export function object<F extends Fields>(fields: F): Rule<Shape<F>> {
  const names = Object.keys(fields);
  const known = (name: string) => Object.prototype.hasOwnProperty.call(fields, name);
  return {
    get schema() {
      return {
        type: 'object', additionalProperties: false,
        properties: Object.fromEntries(Object.entries(fields).map(([name, { schema, about }]) => [name, { ...schema, ...(about && { description: about }) }])),
        required: names.filter((name) => !fields[name]!.optional),
      };
    },
    check(value, path, problems) {
      if (!isRecord(value)) return void problems.push({ path, message: `expected ${names.slice(0, 3).join(', ')}…, got ${shown(value)}` });
      const at = (name: string) => (path ? `${path}.${name}` : name);
      for (const name of Object.keys(value)) {
        if (!known(name)) problems.push({ path: at(name), message: `is not a setting. Known here: ${names.join(', ')}` });
      }
      for (const [name, field] of Object.entries(fields)) {
        if (value[name] !== undefined) field.check(value[name], at(name), problems);
        else if (!field.optional) problems.push({ path: at(name), message: 'is missing' });
      }
    },
  };
}

/** One of several shapes, told apart by the value of `key`. */
export function variants<V extends Record<string, Rule<object>>>(key: string, shapes: V): Rule<Of<V[keyof V]>> {
  const kinds = Object.keys(shapes);
  return {
    get schema() {
      return { oneOf: kinds.map((kind) => shapes[kind]!.schema) };
    },
    check(value, path, problems) {
      const kind = isRecord(value) ? value[key] : undefined;
      const shape = typeof kind === 'string' && kinds.includes(kind) ? shapes[kind] : undefined;
      if (shape) shape.check(value, path, problems);
      else problems.push({ path: `${path}.${key}`, message: `expected one of ${kinds.join(', ')}, got ${shown(kind)}` });
    },
  };
}

/** A field that may be left out. */
export const maybe = <T>(field: Rule<T>): Optional<T> => Object.defineProperties({}, {
  ...Object.getOwnPropertyDescriptors(field), optional: { value: true, enumerable: true },
}) as Optional<T>;

/** What a field is for, in the settings reference. */
export const about = <R extends Rule<unknown>>(words: string, field: R): R => Object.defineProperties({}, {
  ...Object.getOwnPropertyDescriptors(field), about: { value: words, enumerable: true },
}) as R;
