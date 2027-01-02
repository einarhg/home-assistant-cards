import assert from 'node:assert/strict';
import test from 'node:test';
import { behaviorPages, longestWaitFirst, shardOf, splitCards, textWorkers } from '../scheduling.mts';

test('busy cards can use their share of the pages without raising the global limit or breaking Firefox focus', () => {
  assert.equal(behaviorPages(16, 45, 100), 7);
  assert.equal(behaviorPages(16, 10, 100), 3);
  assert.equal(behaviorPages(2, 45, 100), 2);
  assert.equal(behaviorPages(1, 100, 100), 1);
});

test('schedule slow setups early without changing fixture order, dropping groups or reordering ties', () => {
  const quick = { name: 'quick', states: {} };
  const slow = { name: 'slow', states: {}, prep: [{ wait: 400 }, { click: 'button' }, { wait: 400 }] };
  const jobs = [quick, { name: 'medium', states: {}, prep: [{ wait: 600 }] }, slow, slow, quick]
    .map((sc, index) => ({ sc, index }));
  const pending = longestWaitFirst(jobs, (job) => job.sc);
  assert.deepEqual(pending.map((job) => job.index), [2, 3, 1, 0, 4]);
  assert.deepEqual(jobs.map((job) => job.index), [0, 1, 2, 3, 4]);
});

test('small machines run one text sweep at a time and large ones cap the number of pages', () => {
  assert.deepEqual(textWorkers(2), { pages: 2, parallel: false });
  assert.deepEqual(textWorkers(8), { pages: 2, parallel: false });
  assert.deepEqual(textWorkers(12), { pages: 3, parallel: true });
  assert.deepEqual(textWorkers(64), { pages: 8, parallel: true });
});

test('both CI halves cover every card once, including cards without behaviour checks', () => {
  const cards = ['a', 'b', 'c', 'd', 'e'];
  const weight = (name: string) => ({ a: 9, b: 6, c: 3, d: 0, e: 0 })[name]!;
  const halves = splitCards(cards, weight);
  assert.deepEqual(halves, { 1: ['a', 'd'], 2: ['b', 'c', 'e'] });
  assert.deepEqual(splitCards(cards.toReversed(), weight)[1].sort(), halves[1]);
  assert.equal(shardOf([]), undefined);
  assert.equal(shardOf(['--behavior', '--shard=1/2']), 1);
  assert.equal(shardOf(['--shard=2/2']), 2);
  assert.throws(() => shardOf(['--shard=1/3']));
  assert.throws(() => shardOf(['--shard=1/2', '--shard=2/2']));
});
