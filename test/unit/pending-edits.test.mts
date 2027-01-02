import assert from 'node:assert/strict';
import test from 'node:test';
import type { Settings } from '../../src/home/settings.ts';
import { PendingEdits } from '../../src/features/setup/page/pending.ts';

const settings = (name: string): Settings => ({ version: 2, rooms: { den: { name } } });

test('switching forms keeps the original edit base until a resolved merge', () => {
  const edits = new PendingEdits();
  const base = settings('Den'), mine = settings('Library'), theirs = settings('Study');
  edits.begin(base);
  edits.stage(mine, 'den');
  edits.begin(theirs);
  edits.stage(mine);
  assert.equal(edits.from, base);
  assert.equal(edits.pending, mine);
  assert.equal(edits.savedRoom, 'den');
  edits.rebase(theirs, mine);
  assert.equal(edits.from, theirs);
  assert.equal(edits.pending, mine);
  edits.stage(settings('Study'));
  assert.equal(edits.pending, undefined);
  edits.discard();
  assert.equal(edits.savedRoom, undefined);
});

test('an unsaved first version survives form changes until discarded', () => {
  const edits = new PendingEdits(), first = settings('Den');
  edits.firstVersion(first);
  edits.begin(settings('Another'));
  assert.equal(edits.from, undefined);
  assert.equal(edits.pending, first);
  edits.discard();
  edits.begin(first);
  assert.equal(edits.from, first);
  assert.equal(edits.pending, undefined);
});
