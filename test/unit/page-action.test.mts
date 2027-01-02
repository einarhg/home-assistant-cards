import assert from 'node:assert/strict';
import test from 'node:test';
import { navigation } from '../../src/features/setup/page/navigation.ts';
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

test('room details inherit the topic and return path only when opened from rooms', () => {
  const input = { a: 'room', room: 'study', topic: 'general' };
  const action = pageAction(input)!;
  const viaRooms = navigation(action, input, true, 'lights');
  assert.equal(viaRooms.target.topic, 'lights');
  assert.equal(viaRooms.active, 'rooms');
  assert.equal(viaRooms.fromRooms, true);
  const direct = navigation(action, input, false, 'lights');
  assert.equal(direct.target.topic, 'general');
  assert.equal(direct.fromRooms, false);
  const order = navigation(pageAction({ a: 'order' })!, {}, true);
  assert.equal(order.active, 'rooms');
  assert.equal(order.fromRooms, true);
});

test('opening a form selects the requested list entry or floor without changing the input', () => {
  const go = (input: DOMStringMap) => navigation(pageAction(input)!, input, false);
  assert.deepEqual(go({ a: 'visit', task: 'new-device' }).first, [{ do: 'add' }]);
  assert.deepEqual(go({ a: 'devices', n: '0' }).list, { do: 'reveal', n: '0' });
  assert.deepEqual(go({ a: 'devices', n: '2', swap: 'yes' }).list, { do: 'swap', n: '2' });
  assert.equal(go({ a: 'draw', level: '0' }).floor, undefined);
  assert.deepEqual(go({ a: 'draw', level: '2' }).floor, { do: 'floor', floor: '2' });
  assert.equal(pageAction({ a: 'draw', level: '-1' }), undefined);
  assert.equal(pageAction({ a: 'devices', n: '1e1' }), undefined);
  assert.equal(pageAction({ a: 'devices', entity: 'broken' }), undefined);
});

test('settings navigation and review accept only explicit options', () => {
  for (const task of ['overview', 'request', 'search', 'menu']) {
    assert.deepEqual(pageAction({ a: 'visit', task }), { kind: 'visit', a: task });
  }
  for (const keep of [undefined, 'mine', 'theirs']) {
    assert.deepEqual(pageAction({ a: 'merge', keep }), { kind: 'merge', a: 'merge', keep });
  }
  for (const list of [true, false]) {
    assert.deepEqual(pageAction({ a: 'view', list: String(list) }), { kind: 'view', a: 'view', list });
  }
  assert.equal(pageAction({ a: 'view', list: 'yes' }), undefined);
  assert.equal(pageAction({}), undefined);
  assert.deepEqual(pageAction({ a: 'level', level: '0' }), { kind: 'index', a: 'level', index: 0 });
});
