import assert from 'node:assert/strict';
import test from 'node:test';
import { pageAction } from '../../src/features/setup/page/action.ts';

test('settings navigation distinguishes adding, opening and committing', () => {
  assert.deepEqual(pageAction({ a: 'visit', task: 'new-device' }), { kind: 'launch', a: 'devices', first: [{ do: 'add' }] });
  assert.deepEqual(pageAction({ a: 'devices' }), { kind: 'launch', a: 'devices', first: [] });
  assert.deepEqual(pageAction({ a: 'draw' }), { kind: 'launch', a: 'plan', first: [] });
  assert.deepEqual(pageAction({ a: 'save' }), { kind: 'button', a: 'save' });
  for (const task of ['save', 'discard', 'apply', 'constructor', '__proto__', 'unmake-yes']) {
    assert.equal(pageAction({ a: 'visit', task }), undefined);
  }
});

test('invalid settings actions cannot select the first change, change a room or resolve a conflict', () => {
  for (const n of ['', ' ', '1.2', '-1', '1e2', '9007199254740992']) {
    assert.equal(pageAction({ a: 'revert', n }), undefined);
  }
  assert.deepEqual(pageAction({ a: 'revert', n: '0' }), { kind: 'index', a: 'revert', index: 0 });
  assert.equal(pageAction({ a: 'merge', keep: 'both' }), undefined);
  assert.equal(pageAction({ a: 'room', room: '../outside' }), undefined);
  const link = { a: 'link', id: 'study', lights: 'light.one,switch.two', linked: 'false' };
  assert.deepEqual(pageAction(link), { kind: 'link', a: 'link', room: 'study', lights: ['light.one', 'switch.two'], linked: false });
  assert.equal(pageAction({ ...link, lights: 'light.one,lock.front' }), undefined);
});
