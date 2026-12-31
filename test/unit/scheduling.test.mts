import assert from 'node:assert/strict';
import test from 'node:test';
import { longestWaitFirst, textWorkers } from '../scheduling.mts';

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
