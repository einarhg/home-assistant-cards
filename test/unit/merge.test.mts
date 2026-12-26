import assert from 'node:assert/strict';
import test from 'node:test';
import { brief, differences, merge } from '../../src/features/setup/merge.ts';

const base = {
  version: 2, rooms: { den: { name: 'Den', light: 'light.den' }, hall: { name: 'Hall' } },
  devices: [{ id: 'robot', kind: 'vacuum', name: 'Robot' }, { id: 'lock', kind: 'lock' }], actions: [{ name: 'Off', run: 'lights-off' }],
};
const changed = (change: (settings: typeof base & Record<string, unknown>) => void) => {
  const settings = structuredClone(base);
  change(settings);
  return settings;
};

test('what two people changed in different places goes together', () => {
  const mine = changed((s) => { s.rooms.den.name = 'Study'; s.devices[1]!.kind = 'door'; });
  const theirs = changed((s) => { s.rooms.den.light = 'light.new'; Object.assign(s.rooms, { attic: { name: 'Attic' } }); s.devices[0]!.name = 'Dusty'; });
  const { settings, conflicts } = merge(base, mine, theirs);
  assert.deepEqual(conflicts, []);
  assert.deepEqual(settings, {
    version: 2, rooms: { den: { name: 'Study', light: 'light.new' }, hall: { name: 'Hall' }, attic: { name: 'Attic' } },
    devices: [{ id: 'robot', kind: 'vacuum', name: 'Dusty' }, { id: 'lock', kind: 'door' }], actions: base.actions,
  });
});

test('only a place that both changed to something else is to be decided, and either answer keeps the rest', () => {
  const mine = changed((s) => { s.rooms.den.name = 'Study'; s.rooms.hall.name = 'Entry'; });
  const theirs = changed((s) => { s.rooms.den.name = 'Library'; s.version = 3; });
  const { conflicts, settings } = merge(base, mine, theirs);
  assert.deepEqual(conflicts, [{ path: 'rooms.den.name', mine: 'Study', theirs: 'Library' }]);
  assert.deepEqual(settings, { ...mine, version: 3 });
  assert.deepEqual(merge(base, mine, theirs, 'theirs').settings, { ...mine, version: 3, rooms: { ...mine.rooms, den: { name: 'Library', light: 'light.den' } } });
});

test('what one deleted stays deleted, unless the other changed it', () => {
  const without = changed((s) => { delete (s.rooms as Partial<typeof s.rooms>).hall; s.devices.pop(); });
  assert.deepEqual(merge(base, without, changed((s) => { s.rooms.den.name = 'Study'; })).settings, { ...without, rooms: { den: { name: 'Study', light: 'light.den' } } });
  const { conflicts } = merge(base, without, changed((s) => { s.rooms.hall.name = 'Entry'; }));
  assert.deepEqual(conflicts, [{ path: 'rooms.hall', mine: undefined, theirs: { name: 'Entry' } }]);
});

test('a list without IDs counts as one value, and nothing is lost without a word', () => {
  const mine = changed((s) => { s.actions.push({ name: 'Mine', run: 'script.mine' }); });
  const theirs = changed((s) => { s.actions.push({ name: 'Theirs', run: 'script.theirs' }); });
  assert.deepEqual(merge(base, mine, theirs).conflicts.map(({ path }) => path), ['actions']);
});

test('a save names the places that change, and nothing else', () => {
  const after = changed((s) => { s.rooms.den.name = 'Study'; s.devices.pop(); });
  assert.deepEqual(differences(base, after), [
    { path: 'rooms.den.name', before: 'Den', after: 'Study' }, { path: 'devices.lock', before: { id: 'lock', kind: 'lock' }, after: undefined },
  ]);
  assert.deepEqual(differences(base, structuredClone(base)), []);
  assert.deepEqual(differences({ list: ['b', 'a'] }, { list: ['a', 'b'] }).map(({ path }) => path), ['list'], 'its order');
  const lamps = (light: string) => ({ lamps: [{ name: 'One', lights: ['light.a'] }, { name: 'Two', lights: ['light.b', light] }] });
  assert.deepEqual(differences(lamps('light.c'), lamps('light.d')), [{ path: 'lamps[1].lights[1]', before: 'light.c', after: 'light.d' }], 'the one lamp of a list');
  assert.equal(brief('x'.repeat(99)).length, 58);
});
