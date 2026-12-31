import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { problems, sources } from '../structure.mts';

test('every icon in the source is one that Home Assistant has: another name shows nothing', async () => {
  const known = { ...await import('@mdi/js') } as unknown as Record<string, string>;
  const names = sources().flatMap(({ text }) => [...text.matchAll(/\bmdi:([a-z0-9]+(?:-[a-z0-9]+)*)(?![a-z0-9-]*\$|-)/g)].map(([, name]) => name!));
  const isThere = (name: string) => `mdi${name.split('-').map((word) => word[0]!.toUpperCase() + word.slice(1)).join('')}` in known;
  assert.ok(names.length > 150);
  assert.deepEqual([...new Set(names)].filter((name) => !isThere(name)), []);
});

test('the source keeps to its structure, apart from the listed exceptions', () => {
  const known: string[] = JSON.parse(readFileSync('test/structure-exceptions.json', 'utf8'));
  const found = problems(sources());
  assert.deepEqual(found.filter((problem) => !known.includes(problem)), [], 'new problems: see docs/architecture.md');
  assert.deepEqual(known.filter((problem) => !found.includes(problem)), [], 'solved: take these out of structure-exceptions.json');
});

test('runtime cycles include re-exports but exclude types, comments and lazy imports', () => {
  const edges = (text: string) => problems([{ path: 'core/a.ts', text }, { path: 'core/b.ts', text: "export * from './a.ts';" }]);
  assert.match(edges("import './b.ts';")[0]!, /runtime import cycle/);
  assert.match(edges("import { type A, b } from './b.ts';")[0]!, /runtime import cycle/);
  assert.deepEqual(edges("// import '../ui/x.ts';\nimport { type B } from './b.ts';\nexport type * from './b.ts';\nvoid import('./b.ts');"), []);
  assert.match(edges("type A = import('../ui/x.ts').X;")[0]!, /must not import/);
  assert.match(edges("void import('../ui/x.ts');")[0]!, /must not import/);
});

test('each rule is noticed when it is broken', () => {
  const found = (path: string, text = '') => problems([{ path, text }]);
  assert.deepEqual(found('features/music/deck.ts', "import { u } from '../../ui/styles.ts';\nimport { x } from './model.ts';"), []);
  assert.match(found('shared/thing.ts')[0]!, /in no layer/);
  assert.match(found('core/ha.ts', "import '../ui/styles.ts';")[0]!, /core must not import ui/);
  assert.match(found('ui/dial.ts', "import type { Home } from '../features/x/y.ts';")[0]!, /ui must not import/);
  assert.match(found('features/music/a.ts', "import { b } from '../films/b.ts';")[0]!, /neighbour features\/films\/b\.ts/);
  assert.match(found('cards/one/index.ts', "import '../two/index.ts';")[0]!, /neighbour/);
  assert.match(found('devices/vacuum/general.ts', "import type { A } from '../cover.ts';")[0]!, /neighbour/);
  assert.match(found('devices/cover.ts', "import './vacuum/general.ts';")[0]!, /neighbour/);
  assert.deepEqual(found('devices/vacuum/general.ts', "import { moduleFinder } from '../registry.ts';"), []);
  assert.match(found('cards/one/index.ts', "const id = 'xiaomi_miot.call';")[0]!, /brand/);
  assert.match(found('cards/one/index.ts', "void this.call('light', 'turn_on', { entity_id: id });")[0]!, /command to a device/);
  assert.match(found('features/test/a.ts', "call(...['cover', 'open_cover', {}]);")[0]!, /command to a device/);
  assert.match(found('features/test/a.ts', "const data = { brightness_pct: 80 };")[0]!, /command to a device/);
  assert.deepEqual(found('cards/one/index.ts', "void this.call(...lightCall(id, { brightness: 80 }));\nthis.call('input_text', 'set_value', {});"), []);
  assert.match(found('features/music/card.ts', "import { BaseCard, defineCard } from '../../ui/base-card.ts';")[0]!, /registers a card/);
  assert.deepEqual(found('cards/music/index.ts', "import { defineCard } from '../../ui/base-card.ts';"), []);
  assert.deepEqual(found('devices/vacuum/xiaomi.ts', "const id = 'xiaomi_miot.call';"), []);
  assert.deepEqual(found('ui/dial.ts', '// drawn like a Hue lamp\nconst hue = 3;'), []);
  assert.match(found('features/music/deck.ts', "import { html } from 'lit-html';")[0]!, /imports lit-html/);
  assert.match(found('features/music/deck.ts', "import { live } from 'lit-html/directives/live.js';")[0]!, /imports lit-html/);
  assert.deepEqual(found('ui/html.ts', "import { html } from 'lit-html';"), []);
  assert.match(found('cards/one/index.ts', "this.shadowRoot.innerHTML = '';")[0]!, /not with draw/);
  assert.match(found('cards/one/index.ts', "list.insertAdjacentHTML('beforeend', item);")[0]!, /not with draw/);
  assert.match(found('cards/one/index.ts', 'const name = `<b>${room.name}</b>`;')[0]!, /HTML in a string/);
  assert.match(found('cards/one/index.ts', "const line = '<hr>';")[0]!, /HTML in a string/);
  assert.deepEqual(found('cards/one/index.ts', 'const name = html`<b title="a">${on ? \'x\' : svg`<g/>`}</b>`;\n// `<b>`\nconst less = a < b;'), []);
  assert.deepEqual(found('features/floorplan/tv.ts', "const screen = '<path d=\"M0 0\"/>';"), [], 'a drawing');
  assert.match(found('core/ha.ts', '\n'.repeat(401))[0]!, /longer than 400/);
  assert.match(found('core/ha.ts', `\n${'x'.repeat(161)}`)[0]!, /line 2 is longer than 160/);
});
