import assert from 'node:assert/strict';
import test from 'node:test';
import { brief, differences as found, merge, revert } from '../../src/features/setup/merge.ts';
import { checkBase, differences as inFiles } from '../../tools/settings.mts';

test('removing the last override merges changes in other languages, labels and plural forms', () => {
  const base = { texts: { en: { count: { one: 'One' } } } };
  const other = { texts: { en: { count: { one: 'One', other: 'Many' }, Lights: 'Lamps' }, fr: { Lights: 'Lampes' } } };
  assert.deepEqual(merge(base, {}, other), {
    settings: { texts: { en: { count: { other: 'Many' }, Lights: 'Lamps' }, fr: { Lights: 'Lampes' } } }, conflicts: [],
  });
  const changed = { texts: { en: { count: { one: 'Single' } } } };
  const result = merge(base, {}, changed);
  assert.deepEqual(result.settings, {});
  assert.deepEqual(result.conflicts.map(({ path }) => path), ['texts.en.count.one']);
  assert.deepEqual(merge(base, {}, changed, 'theirs').settings, changed);
});

test('revert one change in a draft by key, preserving unrelated edits, dots and list order', () => {
  const before = { actions: [{ run: 'script.first', name: 'One' }, { run: 'script.next', name: 'Two' }], lamps: ['a', 'b'] };
  const after = { actions: [{ run: 'script.first', name: 'New' }, { run: 'script.more', name: 'Three' }], lamps: ['a', 'c'] };
  const undo = (path: string) => revert(before, after, found(before, after).find(item => item.path === path)!);
  assert.deepEqual(undo('actions.script.first.name').actions, [before.actions[0], after.actions[1]]);
  assert.deepEqual(undo('actions.script.next').actions, [after.actions[0], before.actions[1], after.actions[1]]);
  assert.deepEqual(undo('actions.script.more').actions, [after.actions[0]]);
  assert.deepEqual(undo('lamps[1]'), { ...after, lamps: before.lamps });
  const reversed = { ...after, actions: [...after.actions].reverse() };
  assert.deepEqual(revert(after, reversed, found(after, reversed)[0]!), after);
  assert.equal(after.actions[0]!.name, 'New');
});

/** Without the parts of each path: they say the same as the path. */
const differences = (before: unknown, after: unknown) => found(before, after).map(({ steps: _, ...one }) => one);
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

type Button = { name: string; run: string; confirm?: boolean };
const buttons: Button[] = [{ name: 'Night', run: 'script.night' }, { name: 'Read', run: 'script.read' }, { name: 'Off', run: 'lights-off' }];
const press = (change: (all: Button[]) => Button[] | void) => {
  const actions = structuredClone(buttons);
  return { actions: change(actions) ?? actions };
};

test('buttons are told apart by what they run, so a new name for one takes nothing from another', () => {
  const mine = press((all) => { all[0]!.name = 'Wind down'; });
  const theirs = press((all) => { all[1]!.confirm = true; all[2]!.name = 'Dark'; });
  assert.deepEqual(merge({ actions: buttons }, mine, theirs), { conflicts: [], settings: { actions: [
    { name: 'Wind down', run: 'script.night' }, { name: 'Read', run: 'script.read', confirm: true }, { name: 'Dark', run: 'lights-off' },
  ] } });
  assert.deepEqual(differences({ actions: buttons }, press((all) => { all.splice(1, 1); })), [{ path: 'actions.script.read', before: buttons[1], after: undefined }]);
  // Both added one.
  const added = merge({ actions: buttons }, press((all) => [...all, { name: 'Mine', run: 'script.mine' }]), press((all) => [...all, { name: 'Theirs', run: 'script.theirs' }]));
  assert.deepEqual([added.conflicts, (added.settings as { actions: Button[] }).actions.length], [[], 5]);
});

test('another order stays when somebody else changed one of the things, and two orders are to be decided', () => {
  const runs = (settings: unknown) => (settings as { actions: Button[] }).actions.map(({ run }) => run);
  const turned = press((all) => all.reverse());
  const named = press((all) => { all[0]!.name = 'Wind down'; });
  for (const { settings, conflicts } of [merge({ actions: buttons }, turned, named), merge({ actions: buttons }, named, turned)]) {
    assert.deepEqual([conflicts, runs(settings)], [[], ['lights-off', 'script.read', 'script.night']]);
    assert.equal((settings as { actions: Button[] }).actions[2]!.name, 'Wind down');
  }
  const other = press(([night, read, off]) => [read!, night!, off!]);
  assert.deepEqual(merge({ actions: buttons }, turned, other).conflicts.map(({ path }) => path), ['actions']);
  assert.deepEqual(runs(merge({ actions: buttons }, turned, other, 'theirs').settings), ['script.read', 'script.night', 'lights-off']);
  // One that somebody deleted meanwhile, and one that was changed here before it was.
  const less = press((all) => all.slice(1));
  assert.deepEqual(runs(merge({ actions: buttons }, turned, less).settings), ['lights-off', 'script.read']);
  assert.deepEqual(merge({ actions: buttons }, named, less).conflicts.map(({ path }) => path), ['actions.script.night']);
});

test('a list whose items can’t be told apart counts as one value, and nothing is lost without a word', () => {
  const twice = [...buttons, { name: 'Night again', run: 'script.night' }];
  const mine = structuredClone(twice), theirs = structuredClone(twice);
  mine[0]!.name = 'Wind down';
  theirs[1]!.confirm = true;
  assert.deepEqual(merge({ actions: twice }, { actions: mine }, { actions: theirs }).conflicts, [{ path: 'actions', mine, theirs }]);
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

test('the parts of a path are apart, also where one of them has dots in it', () => {
  const before = { actions: [{ name: 'Off', run: 'script.off' }], list: [{ a: 1 }, { a: 2 }] }, after = structuredClone(before);
  after.actions[0]!.name = 'Night';
  after.list[1]!.a = 3;
  assert.deepEqual(found(before, after).map(({ path, steps }) => [path, steps]), [['actions.script.off.name', ['actions', 'script.off', 'name']], ['list[1].a', ['list', '1', 'a']]]);
});

test('a room inserted between two others retains its position alongside an independent edit', () => {
  const den = { name: 'Den' }, hall = { name: 'Hall' }, study = { name: 'Study' };
  const base = { rooms: { den, hall } };
  const mine = { rooms: { den: { name: 'Library' }, hall } };
  const theirs = { rooms: { den, study, hall } };
  const result = merge(base, mine, theirs);
  assert.deepEqual(result.conflicts, []);
  assert.deepEqual(result.settings, { rooms: { den: mine.rooms.den, study, hall } });
  assert.ok(result.settings && typeof result.settings === 'object' && 'rooms' in result.settings);
  assert.deepEqual(Object.keys(result.settings.rooms ?? {}), ['den', 'study', 'hall']);
});

test('the order of a device’s controls is on the screen, and survives a change of something else by somebody else', () => {
  const made = (controls: object, more: object = {}) => ({ devices: [{ id: 'fan', controls, ...more }] });
  const base = made({ speed: 'number.a', light: 'switch.b' }), turned = made({ light: 'switch.b', speed: 'number.a' }), mine = made({ speed: 'number.c', light: 'switch.b' });
  const orderOf = (settings: unknown) => Object.keys((settings as typeof base).devices[0]!.controls);
  for (const result of [merge(base, mine, turned), merge(base, turned, mine)]) {
    assert.deepEqual([orderOf(result.settings), result.conflicts], [['light', 'speed'], []]);
    assert.equal((result.settings as { devices: { controls: { speed: string } }[] }).devices[0]!.controls.speed, 'number.c');
  }
  const both = made({ light: 'switch.b', speed: 'number.c' }), changes = found(base, both);
  assert.deepEqual(changes.map(({ path, order }) => [path, !!order]), [['devices.fan.controls.speed', false], ['devices.fan.controls', true]]);
  assert.deepEqual(orderOf(revert(base, both, changes[1]!)), ['speed', 'light']);
  // What the tool on the command line compares, by the place in the list.
  assert.deepEqual(inFiles(base, turned), ['devices.0.controls']);
  assert.throws(() => checkBase(turned, base), /devices\.0\.controls/);
  assert.deepEqual(inFiles({ home: { clock: '12', language: 'en' } }, { home: { language: 'en', clock: '12' } }), []);
});
