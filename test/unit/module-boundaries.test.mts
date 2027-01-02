import assert from 'node:assert/strict';
import test from 'node:test';
import { bindModules, modulesFor, syntaxIssue } from '../../src/home/modules.ts';
import { libraryOf } from '../../src/devices/player/index.ts';

test('validating a module parses it without running its initializer', async () => {
  const code = 'throw "not paired"; export default () => ({});';
  const settings = { devices: [{ module: 'speaker' }], modules: { speaker: code } };
  assert.equal(await syntaxIssue(settings), undefined);
  assert.equal((await modulesFor(settings)).get('speaker')?.trouble, 'not paired');
  const issue = await syntaxIssue({ modules: { speaker: 'export default (' } });
  assert.equal(issue?.id, 'speaker');
  assert.ok(issue?.trouble);
});

test('a private library with an invalid folder or speaker fails locally', async t => {
  const reports: string[] = [];
  t.mock.method(console, 'error', (text: string) => reports.push(text));
  for (const [field, reason] of [
    ['folders: []', 'expected library folders'],
    ['folders: [{name: "Albums"}]', 'expected library folders'],
    ['speakers: () => ["media_player.one", null]', 'invalid speakers'],
  ] as const) {
    const device = { module: 'custom' };
    const modules = await modulesFor({ devices: [device], home: { adapters: [
      { id: 'custom', kind: 'player', base: 'music-assistant' },
    ] }, modules: { custom: 'export default () => ({' + field + '});' } });
    bindModules({ devices: [device] }, modules);
    const library = libraryOf(device);
    if (field.startsWith('speakers')) assert.deepEqual(library?.speakers(undefined), []);
    assert.equal(modules.get('custom')?.trouble, reason);
    assert.ok(libraryOf({ module: 'music-assistant' }));
  }
  assert.equal(reports.length, 3);
});

test('an adapter for a different device kind cannot override a player', async () => {
  const device = { module: 'custom' };
  const modules = await modulesFor({ devices: [device], home: { adapters: [{ id: 'custom', kind: 'appliance' }] },
    modules: { custom: 'export default () => { throw new Error("wrong kind"); };' } });
  bindModules({ devices: [device] }, modules);
  assert.equal(libraryOf(device), undefined);
  assert.equal(modules.get('custom')?.trouble, undefined);
});

test('recovery mode skips even a selected private module while normal mode loads it', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'location');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'location', original);
    else Reflect.deleteProperty(globalThis, 'location');
  });
  const location = new URL('https://example.test/?disable_home_modules');
  Object.defineProperty(globalThis, 'location', { configurable: true, value: location });
  const settings = { devices: [{ module: 'custom' }], modules: { custom: 'export default () => ({});' } };
  assert.equal((await modulesFor(settings)).size, 0);
  location.search = '';
  assert.ok((await modulesFor(settings)).get('custom')?.make);
  assert.equal(await syntaxIssue({ version: 2, rooms: {} }), undefined);
});
