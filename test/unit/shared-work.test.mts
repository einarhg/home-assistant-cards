// Work that runs once for everybody who wants it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SharedWork, sharedBy } from '../../src/core/shared-work.ts';

test('work runs once until the last one leaves, and leaving twice counts once', () => {
  const ended: number[] = [], shared = new SharedWork<number>((work) => ended.push(work));
  let started = 0;
  const join = () => shared.join('a', () => ++started);
  const [first, second] = [join(), join()];
  assert.deepEqual([first.work, second.work, first.joined, second.joined], [1, 1, false, true]);
  first.leave();
  first.leave();
  assert.deepEqual(ended, []);
  second.leave();
  assert.deepEqual(ended, [1]);
  assert.equal(join().work, 2);
  assert.equal(shared.join('b', () => ++started).work, 3);
});

test('what is over, dropped or too old is started anew, and the one before it goes on for those who have it', () => {
  const ended: number[] = [], shared = new SharedWork<number>((work) => ended.push(work)), wanted: (() => boolean)[] = [], over: (() => void)[] = [];
  const join = (usable?: (work: number) => boolean) => shared.join('a', (share) => {
    over.push(share.over);
    return wanted.push(share.wanted);
  }, usable);
  const first = join();
  over[0]!();
  const second = join(), also = join();
  second.drop();
  const third = join(), fourth = join((work) => work !== 3);
  assert.deepEqual([first, second, also, third, fourth].map(({ work }) => work), [1, 2, 2, 3, 4]);
  assert.deepEqual(wanted.map((ask) => ask()), [true, true, true, true]);
  over[0]!();
  third.leave();
  assert.equal(join().work, 4, 'an older one that ends takes nothing away from the newest');
  also.leave();
  first.leave();
  assert.deepEqual([wanted.map((ask) => ask()), ended], [[false, false, false, true], [3, 2, 1]]);
});

test('work that can’t start leaves nothing behind, and each owner has its own', () => {
  const of = sharedBy<number>(), one = {}, other = {};
  assert.throws(() => of(one).join('a', () => { throw new Error('offline'); }), /offline/);
  assert.equal(of(one).join('a', () => 1).joined, false);
  assert.equal(of(one).join('a', () => 2).work, 1);
  assert.equal(of(other).join('a', () => 3).work, 3);
});
