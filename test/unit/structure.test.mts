import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { problems, sources } from '../structure.mts';

test('the source keeps to its structure, apart from the listed exceptions', () => {
  const known: string[] = JSON.parse(readFileSync('test/structure-exceptions.json', 'utf8'));
  const found = problems(sources());
  assert.deepEqual(found.filter((problem) => !known.includes(problem)), [], 'new problems: see docs/architecture.md');
  assert.deepEqual(known.filter((problem) => !found.includes(problem)), [], 'solved: take these out of structure-exceptions.json');
});

test('each rule is noticed when it is broken', () => {
  const found = (path: string, text = '') => problems([{ path, text }]);
  assert.deepEqual(found('features/music/deck.ts', "import { u } from '../../ui/styles.ts';\nimport { x } from './model.ts';"), []);
  assert.match(found('shared/thing.ts')[0]!, /in no layer/);
  assert.match(found('core/ha.ts', "import '../ui/styles.ts';")[0]!, /core must not import ui/);
  assert.match(found('ui/dial.ts', "import type { Home } from '../features/x/y.ts';")[0]!, /ui must not import/);
  assert.match(found('features/music/a.ts', "import { b } from '../films/b.ts';")[0]!, /neighbour features\/films\/b\.ts/);
  assert.match(found('cards/one/index.ts', "import '../two/index.ts';")[0]!, /neighbour/);
  assert.match(found('cards/one/index.ts', "const id = 'xiaomi_miot.call';")[0]!, /brand/);
  assert.match(found('features/music/card.ts', "import { BaseCard, defineCard } from '../../ui/base-card.ts';")[0]!, /registers a card/);
  assert.deepEqual(found('cards/music/index.ts', "import { defineCard } from '../../ui/base-card.ts';"), []);
  assert.deepEqual(found('devices/vacuum/xiaomi.ts', "const id = 'xiaomi_miot.call';"), []);
  assert.deepEqual(found('ui/dial.ts', '// drawn like a Hue lamp\nconst hue = 3;'), []);
  assert.match(found('core/ha.ts', '\n'.repeat(401))[0]!, /longer than 400/);
  assert.match(found('core/ha.ts', `\n${'x'.repeat(161)}`)[0]!, /line 2 is longer than 160/);
});
