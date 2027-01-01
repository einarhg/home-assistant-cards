import assert from 'node:assert/strict';
import test from 'node:test';
import { idFrom, withIds } from '../../src/features/setup/draft.ts';
import { differences, merge, revert } from '../../src/features/setup/merge.ts';
import { print } from '../../src/home/print.ts';
import { readHome } from '../../src/home/home.ts';

function cases(name: string, seed: number, check: (pick: (limit: number) => number) => void) {
  test(name, () => {
    let state = seed;
    const pick = (limit: number) => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return Math.floor((state / 2 ** 32) * limit);
    };
    for (let n = 0; n < 160; n++) {
      try { check(pick); }
      catch (cause) { throw new Error(name + ' seed=' + seed + ' case=' + n, { cause }); }
    }
  });
}

cases('room and device edits compose, with a choice only at a shared field', 20270101, pick => {
  const count = 2 + pick(8), left = pick(count), right = pick(count);
  const rooms = Object.fromEntries(Array.from({ length: count }, (_, i) => ['r' + i, { name: 'Room ' + pick(100) }]));
  const devices = Array.from({ length: count }, (_, i) => ({
    id: 'blind-' + i, kind: 'cover', entity: 'cover.demo_' + i, name: 'Blind ' + i, room: 'r' + i,
  }));
  const base = { version: 2, rooms, devices };
  assert.deepEqual(readHome(base).problems, []);
  const mine = structuredClone(base), theirs = structuredClone(base);
  mine.rooms['r' + left]!.name = 'Mine';
  theirs.rooms['r' + right]!.name = 'Theirs';
  mine.devices[left]!.name = 'Reading';
  const other = (left + 1 + pick(count - 1)) % count;
  theirs.devices[other]!.name = 'Desk';
  const original = structuredClone([base, mine, theirs]);
  for (const side of ['mine', 'theirs'] as const) {
    const result = merge(base, mine, theirs, side);
    const expected = structuredClone(mine);
    if (left !== right || side === 'theirs') expected.rooms['r' + right]!.name = 'Theirs';
    expected.devices[other]!.name = 'Desk';
    assert.deepEqual(result.settings, expected);
    assert.deepEqual(result.conflicts.map(c => c.path), left === right ? ['rooms.r' + left + '.name'] : []);
    assert.deepEqual(merge(base, theirs, mine, side === 'mine' ? 'theirs' : 'mine').settings, expected);
  }
  assert.deepEqual([base, mine, theirs], original);
  const change = differences(base, mine).find(d => d.path === 'devices.blind-' + left + '.name');
  assert.ok(change);
  assert.deepEqual(revert(base, mine, change), { ...mine, devices });
});

cases('normalizing IDs keeps references, avoids collisions and survives a JSON round trip', 7154793, pick => {
  const names = ['Hall', 'HÁLL', '2nd floor', 'Ægir', 'Kitchen', 'Łódź', '厨房', 'A / B', 'A-B', '  ?', 'Straße', 'Room "A"'];
  const reserved = ['hall', 'hall-2', 'item', 'kitchen'];
  const rows: { name: string; id?: string }[] = Array.from({ length: 3 + pick(15) }, () => ({ name: names[pick(names.length)]! }));
  rows.push({ name: 'Renamed', id: 'a-b' });
  const original = structuredClone(rows);
  const normalized = withIds(rows, reserved);
  const ids = normalized.map(row => row.id!);
  assert.equal(new Set([...reserved, ...ids]).size, reserved.length + rows.length);
  assert.equal(ids.at(-1), 'a-b');
  assert.deepEqual(rows, original);
  assert.deepEqual(withIds(normalized, reserved), normalized);
  for (const id of ids) {
    assert.match(id, /^[a-z][a-z0-9-]*$/);
    assert.equal(idFrom(id), id);
  }
  const rooms = Object.fromEntries(normalized.map(({ id, name }) => [id, { name }]));
  const settings = { version: 2, rooms, home: { main_room: ids[pick(ids.length)] } };
  const json = print(settings), restored: unknown = JSON.parse(json);
  assert.deepEqual(restored, settings);
  assert.equal(print(restored), json);
  const result = readHome(restored);
  assert.deepEqual(result.problems, []);
  assert.equal(result.home?.main?.id, settings.home.main_room);
});

test('an existing transliterated ID stays reserved when an equivalent name is added', () => {
  assert.deepEqual(withIds([{ name: 'Straße' }, { name: 'Strasse' }], ['strasse']), [
    { name: 'Straße', id: 'strasse-2' }, { name: 'Strasse', id: 'strasse-3' },
  ]);
});
