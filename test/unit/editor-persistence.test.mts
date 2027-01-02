import assert from 'node:assert/strict';
import test from 'node:test';
import { persist } from '../../src/features/setup/page/persistence.ts';
import { SETTINGS_KEY, SETTINGS_PAGE } from '../../src/home/settings-io.ts';
import type { Ask } from '../../src/home/settings-io.ts';

const settings = (name: string) => ({ version: 2, rooms: { den: { name } } });
function fixture() {
  let document: unknown = { [SETTINGS_KEY]: settings('Den') };
  const events: string[] = [];
  const ask: Ask = async message => {
    events.push(message.type);
    if (message.type === 'lovelace/dashboards/list') return [{ url_path: SETTINGS_PAGE }];
    if (message.type === 'lovelace/config') return document;
    assert.equal(message.type, 'lovelace/config/save');
    document = message.config;
    return {};
  };
  const writer = { ask, current: () => true, reload: async () => { events.push('reload'); } };
  return { writer, events };
}

test('save validates a snapshot, preserves the edit base and undo reverses only that write', async () => {
  const { writer, events } = fixture();
  const base = settings('Den'), draft = settings('Study');
  const saving = persist({ kind: 'save', base, draft, checkModules: true }, writer);
  base.rooms.den.name = 'Changed';
  draft.rooms.den.name = 'Changed';
  const result = await saving;
  assert.ok(result);
  assert.deepEqual(result.before, settings('Den'));
  assert.deepEqual(result.after, settings('Study'));
  assert.equal(events.at(-1), 'reload');
  const undone = await persist({ kind: 'undo', ...result }, writer);
  assert.deepEqual(undone?.after, settings('Den'));
  assert.equal(events.filter(event => event === 'lovelace/config/save').length, 2);
});

test('an intervening remote edit blocks undo before issuing a write', async () => {
  const { writer, events } = fixture();
  await assert.rejects(persist({ kind: 'undo', before: settings('Library'), after: settings('Study') }, writer));
  assert.ok(!events.includes('lovelace/config/save'));
  assert.ok(!events.includes('reload'));
});

test('retiring during module validation prevents any request', async () => {
  const { writer, events } = fixture();
  const saving = persist({ kind: 'save', base: settings('Den'), draft: settings('Study'), checkModules: true }, writer);
  writer.current = () => false;
  assert.equal(await saving, undefined);
  assert.deepEqual(events, []);
});

test('a completed undo cannot refresh or publish for a different viewer', async () => {
  const { writer, events } = fixture();
  const ask = writer.ask;
  writer.ask = async message => {
    const result = await ask(message);
    if (message.type === 'lovelace/config/save') writer.current = () => false;
    return result;
  };
  const result = await persist({ kind: 'undo', before: settings('Library'), after: settings('Den') }, writer);
  assert.equal(result, undefined);
  assert.ok(!events.includes('reload'));
});

test('retiring during reload suppresses success feedback', async () => {
  const { writer } = fixture();
  writer.reload = async () => { writer.current = () => false; };
  assert.equal(await persist({ kind: 'save', base: settings('Den'), draft: settings('Study'), checkModules: false }, writer), undefined);
});

test('an editor retired before save does not validate, write or reload', async () => {
  const { writer, events } = fixture();
  writer.current = () => false;
  const result = await persist({ kind: 'save', base: settings('Den'), draft: settings('Study'), checkModules: true }, writer);
  assert.equal(result, undefined);
  assert.deepEqual(events, []);
});

test('invalid private module syntax blocks the proposed snapshot before any request', async () => {
  const { writer, events } = fixture();
  const draft = { ...settings('Study'), modules: { fictional: 'export const broken = ;' } };
  await assert.rejects(persist({ kind: 'save', base: settings('Den'), draft, checkModules: true }, writer), /fictional/);
  assert.deepEqual(events, []);
});
