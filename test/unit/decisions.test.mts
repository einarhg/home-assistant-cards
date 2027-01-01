import { test } from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { count } from '../decisions.mts';

test('each decision counts once, and those of a function inside are its own', () => {
  const of = (code: string) => count(ts.createSourceFile('a.ts', code, ts.ScriptTarget.Latest, true));
  assert.equal(of('a && b || c ?? d;'), 3);
  assert.equal(of('if (a && b) { for (const x of y) z(); } else if (c) d(); const e = f ? 1 : 2; a + b;'), 5);
  assert.equal(of('if (a) b(() => c && d ? 1 : 2);'), 1);
});
