import assert from 'node:assert/strict';
import test from 'node:test';
import { ConflictReview } from '../../src/features/setup/page/conflicts.ts';

const settings = (name: string) => ({ version: 2, rooms: { den: { name } } });
const edit = { kind: 'document', base: settings('Den'), mine: settings('Library') } as const;

for (const keep of ['mine', 'theirs'] as const) {
  test('only a reviewed conflict can be resolved with ' + keep, () => {
    const review = new ConflictReview();
    assert.equal(review.resolve(edit, settings('Office'), keep).kind, 'review');
    const theirs = { ...settings('Study'), texts: { en: { hello: 'Hello' } } };
    assert.equal(review.resolve(edit, theirs, keep).kind, 'review');
    assert.deepEqual(review.conflicts, [{ path: 'rooms.den.name', mine: 'Library', theirs: 'Study' }]);
    assert.deepEqual(review.resolve(edit, structuredClone(theirs), keep), {
      kind: 'merged', settings: { ...theirs, rooms: keep === 'mine' ? edit.mine.rooms : theirs.rooms },
    });
    assert.deepEqual(review.conflicts, []);
    assert.equal(review.resolve(edit, theirs, keep).kind, 'review');
  });
}

test('local changes and invalid JSON retire an outstanding decision', () => {
  const review = new ConflictReview(), theirs = settings('Office');
  review.resolve(edit, theirs);
  review.outdated();
  assert.equal(review.resolve({ ...edit, mine: settings('Study') }, theirs, 'theirs').kind, 'review');
  assert.equal(review.resolve({ ...edit, mine: undefined }, theirs).kind, 'invalid');
  assert.deepEqual(review.conflicts, []);
  assert.deepEqual(review.resolve(edit, edit.base), { kind: 'merged', settings: edit.mine });
});

test('form merging receives a choice only for the remote version shown', () => {
  const review = new ConflictReview(), choices: unknown[] = [];
  const form = { kind: 'form', form: { startFrom(source: unknown, keep?: string) {
    choices.push([source, keep]);
    return keep ? [] : [{ path: 'rooms', mine: {}, theirs: source }];
  } } } as const;
  assert.equal(review.resolve(form, undefined).kind, 'review');
  const theirs = settings('Office');
  assert.equal(review.resolve(form, theirs, 'mine').kind, 'review');
  assert.equal(review.resolve(form, theirs, 'theirs').kind, 'form');
  assert.deepEqual(choices, [[{ version: 2, rooms: {} }, undefined], [theirs, undefined], [theirs, 'theirs']]);
});
