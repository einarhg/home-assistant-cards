// Makes the reference of the settings from their rules (src/home/settings.ts): docs/settings.md for people and LLMs, and
// config/settings.schema.json for editors. A test fails when they are out of date.
//
//   npm run reference

import { writeFileSync } from 'node:fs';
import { CODES } from '../src/home/diagnostics.ts';
import { settings } from '../src/home/settings.ts';
import { isRecord } from '../src/home/rules.ts';
import { applianceModules } from '../src/devices/appliance/index.ts';
import type { Described } from '../src/devices/facts.ts';
import { otherModules } from '../src/devices/other/index.ts';
import { playerModules } from '../src/devices/player/index.ts';
import { vacuumModules } from '../src/devices/vacuum/index.ts';
import { SYMBOLS } from '../src/features/floorplan/furniture/index.ts';

type Schema = Record<string, unknown>;

export const schema = () => JSON.stringify({ $schema: 'https://json-schema.org/draft/2020-12/schema', title: 'Settings of the Home Assistant cards', ...settings.schema }, null, 2) + '\n';

const NAMES: [pattern: RegExp, name: string][] = [
  [/^\^\(\?:([a-z_|]+)\)\\\./, ''], [/^\^\(\?:\[a-z_\]\+\)/, 'any entity'], [/mdi|\[a-z\]\+:/, 'icon, like `mdi:sofa`'], [/#\[0-9/, 'colour, like `#fb923c`'], [/\(\?!\/\)/, 'page, like `/home-map/home`'], [/a-z0-9_-/, 'ID'],
];
/** What a value is, in a few words. */
function kindOf(s: Schema): string {
  if (Array.isArray(s.enum)) return s.enum.map((v) => `\`${v}\``).join(', ');
  if (Array.isArray(s.oneOf)) return 'one of the kinds below';
  if (typeof s.pattern === 'string') {
    const { pattern } = s;
    const [match, name] = NAMES.find(([re]) => re.test(pattern)) ?? [/$^/, 'text'];
    return name || pattern.match(match)![1]!.split('|').map((d) => `\`${d}.…\``).join(', ');
  }
  if (s.type === 'array') {
    if (s.minItems === s.maxItems && s.maxItems) return `${s.maxItems} numbers`;
    return `list of ${kindOf(s.items as Schema)}`;
  }
  if (s.type === 'object') return isRecord(s.properties) ? 'fields below' : `by name: ${kindOf(s.additionalProperties as Schema)}`;
  if (s.type === 'boolean') return '`true` or `false`';
  if (s.type === 'integer') return `whole number, ${s.minimum}–${s.maximum}`;
  return s.type === 'number' ? ('exclusiveMinimum' in s ? 'number above 0' : 'number') : 'text';
}
/** The object with fields inside a value, if there is one. */
function inner(s: Schema): Schema | undefined {
  if (isRecord(s.properties)) return s;
  const next = s.items ?? s.additionalProperties;
  return isRecord(next) ? inner(next) : undefined;
}

function table(s: Schema, path: string, level: number): string[] {
  const properties = s.properties as Record<string, Schema>;
  const required = s.required as string[];
  const rows = Object.entries(properties).map(([name, p]) => `| \`${name}\`${required.includes(name) ? ' *' : ''} | ${kindOf(p)} | ${String(p.description ?? '').replaceAll('|', '\\|')} |`);
  const below = Object.entries(properties).flatMap(([name, p]) => {
    if (Array.isArray((p.items as Schema | undefined)?.oneOf)) return kinds((p.items as { oneOf: Schema[] }).oneOf, level + 1);
    const object = inner(p);
    const step = p.type === 'array' ? '[]' : isRecord(p.additionalProperties) ? `.<${name === 'rooms' ? 'room' : 'name'}>` : '';
    return object ? section(object, `${path ? path + '.' : ''}${name}${step}`, level + 1) : [];
  });
  return ['| Field | Value | Description |', '|---|---|---|', ...rows, '', ...below];
}
const section = (s: Schema, path: string, level: number) => [`${'#'.repeat(Math.min(level, 4))} \`${path}\``, '', ...table(s, path, level)];

/** Devices: what all kinds share once, then only what each kind adds. */
function kinds(shapes: Schema[], level: number) {
  const names = shapes.map((s) => Object.keys(s.properties as object));
  const common = names[0]!.filter((name) => name !== 'kind' && name !== 'entity' && names.every((other) => other.includes(name)));
  const only = (s: Schema, keep: (name: string) => boolean): Schema => ({ ...s, properties: Object.fromEntries(Object.entries(s.properties as object).filter(([name]) => keep(name))) });
  return [
    `${'#'.repeat(level)} \`devices[]\``, '', 'Use the shared fields below and the fields for the chosen `kind`. Each kind specifies its own `entity` domain.', '',
    ...table(only(shapes[0]!, (name) => common.includes(name)), 'devices[]', level),
    ...shapes.flatMap((s) => [`${'#'.repeat(Math.min(level + 1, 4))} Kind \`${((s.properties as Record<string, Schema>).kind!.enum as string[])[0]}\``, '', ...table(only(s, (name) => name !== 'kind' && !common.includes(name)), 'devices[]', level + 1)]),
  ];
}

const roles = (modules: readonly Described[]) => modules.filter((m) => Object.keys(m.roles).length).flatMap((m) => [
  `**\`${m.id}\`: ${m.name}**`, '', '| Name | Domain | What for |', '|---|---|---|',
  ...Object.entries(m.roles).map(([name, { domain, about }]) => `| \`${name}\` | \`${domain}\` | ${about} |`), '',
]);

export const reference = () => [
  '<!-- Made by npm run reference from src/home/settings.ts and the device modules. Change it there. -->', '',
  '# Settings', '',
  'Use this reference for the `home_cards` object in the [settings dashboard](../config/README.md#where-it-lives).',
  'For `settings.json`, keep artwork and modules in [separate files](../config/README.md#folders).',
  'Keep `version` at `2`. It identifies the settings format, independent of the card release. An asterisk marks a required field.', '',
  '[Home](#home) · [Collections](#homecollections) · [Photos](#homephotos) · [Rooms](#roomsroom) · [Devices](#devices) ·',
  '[Buttons](#actions) · [Floor plan](#plan) · [Films](#films) · [Texts](#texts)', '',
  '[Entity roles](#entities-of-a-device-by-module) · [Diagnostics](#diagnostics) · [Furniture](#symbols-for-furniture) ·',
  '[JSON Schema](../config/settings.schema.json) · [Worked example](../config/README.md#example)', '',
  ...table(settings.schema, '', 1),
  '## Entities of a device, by module', '',
  'Use these names as keys in `entities`. Verify the suggested matches against the device in Home Assistant.', '',
  ...roles([...vacuumModules, ...applianceModules, ...playerModules, ...otherModules]),
  '## Diagnostics', '',
  'What an [inspection](../config/README.md#inspect-before-saving) says about settings, by `code`. The names stay the same in every language and version.', '',
  '| Code | What to do |', '|---|---|', ...Object.entries(CODES).map(([code, fix]) => `| \`${code}\` | ${fix} |`), '',
  '## Symbols for furniture', '',
  'Seen from above, with the back at the top, and left and right as seen from the front. The size is used when `size` is left out.',
  'Before 2.3.0 there were fewer of them. What the cards don\'t know isn\'t drawn.', '',
  '| Symbol | Usual size, metres | |', '|---|---|---|',
  ...Object.entries(SYMBOLS).map(([name, { size, about }]) => `| \`${name}\` | ${size.join(' × ')} | ${about ?? ''} |`), '',
].join('\n');

if (/reference\.mts$/.test(process.argv[1] || '')) {
  writeFileSync('docs/settings.md', reference());
  writeFileSync('config/settings.schema.json', schema());
  console.log('wrote docs/settings.md and config/settings.schema.json');
}
