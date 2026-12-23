import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onlyFor } from '../../src/ui/styles.ts';

test('rules for one state of a card each get its selector, however many lines they take', () => {
  assert.equal(onlyFor(':host([wide])', `
    {height:100%}
    .a{color:red;
      gap:2px}
    .b:is(.c,.d){margin:0}`), ':host([wide]){height:100%}\n:host([wide]) .a{color:red;\n      gap:2px}\n:host([wide]) .b:is(.c,.d){margin:0}');
});
