import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs, { existsSync, rmSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { folderOf, readSettings, writeSettings } from '../../config/load.mts';
import { checkBase } from '../../tools/settings.mts';

test('push respects the last pull, including creation and deletion', () => {
  const old = { rooms: { entry: { name: 'Entry' } } };
  assert.doesNotThrow(() => checkBase(undefined, undefined));
  assert.throws(() => checkBase({ rooms: { a: {}, b: {} } }, { rooms: { b: {}, a: {} } }), /rooms/);
  assert.doesNotThrow(() => checkBase(structuredClone(old), old));
  assert.throws(() => checkBase({ rooms: {} }, old), /rooms.entry/);
  assert.throws(() => checkBase(old, undefined), /pull again/);
  assert.throws(() => checkBase(undefined, old), /pull again/);
});

test('a floor and a menu keep separate art and a failed pull changes neither', (t) => {
  const name = 'drawings-' + process.pid, dir = folderOf(name);
  assert.ok(!existsSync(dir));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const plan = { floors: [{ id: 'films', artwork: '<svg>plan</svg>' }] };
  const good = { plan, films: { artwork: '<svg>menu</svg>' } };
  writeSettings(name, { plan, films: {} });
  assert.deepEqual(readSettings(name), { plan, films: {} });
  writeSettings(name, good);
  assert.deepEqual(readSettings(name), good);
  for (const invalid of [
    { ...good, films: {}, modules: { broken: 5 } },
    { plan: { floors: [{ id: 'a/b' }] } },
    { plan: { floors: [...plan.floors, ...plan.floors] } },
  ]) {
    assert.throws(() => writeSettings(name, invalid));
    assert.deepEqual(readSettings(name), good);
  }
});

test('a late failure replacing settings restores drawings and modules too', (t) => {
  const name = 'rollback-' + process.pid, dir = folderOf(name);
  assert.ok(!existsSync(dir));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const before = { films: { artwork: '<svg>old</svg>' }, modules: { one: 'export default () => ({})' } };
  writeSettings(name, before);
  const rename = fs.renameSync;
  const fault = t.mock.method(fs, 'renameSync', (source: string, destination: string) => {
    if (source.includes('/new') && destination === dir + 'settings.json') throw new Error('Write interrupted');
    rename(source, destination);
  });
  syncBuiltinESMExports();
  try {
    assert.throws(() => writeSettings(name, { films: { artwork: '<svg>new</svg>' } }), /Write interrupted/);
  } finally {
    fault.mock.restore();
    syncBuiltinESMExports();
  }
  assert.deepEqual(readSettings(name), before);
});
