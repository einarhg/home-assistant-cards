// Private modules that are written in source/, where they can share code, and made into one text each.
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { folderOf, readSettings, writeSettings } from '../../config/load.mts';
import type { Settings } from '../../config/load.mts';
import { readOther } from '../../src/devices/other/index.ts';
import type { Other } from '../../src/devices/other/index.ts';
import { readHome } from '../../src/home/home.ts';
import { loadModules, bindModules } from '../../src/home/modules.ts';
import { isUntouched, makeModules, startFolder } from '../../tools/modules.mts';

let n = 0;
/** A home in a folder of its own, with a bowl that uses the module `bowl` and a robot whose module is a file in modules/. */
function folder(t: TestContext) {
  const name = `test-source-${process.pid}-${n++}`, path = folderOf(name);
  assert.ok(!existsSync(path));
  // Windows may still look at a new file, and refuses for a moment.
  t.after(() => rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  writeSettings(name, {
    version: 2, rooms: {}, modules: { robot: 'export default () => ({});' },
    home: { adapters: [{ id: 'bowl', kind: 'other', parameters: [{ id: 'empty' }] }] },
    devices: [{ id: 'bowl', kind: 'other', name: 'Bowl', entity: 'sensor.bowl', module: 'bowl', parameters: [{ id: 'empty', value: 80 }] },
      { id: 'robot', kind: 'vacuum', name: 'Robot', entity: 'vacuum.robot', module: 'robot' }],
  });
  mkdirSync(path + 'source/shared', { recursive: true });
  const write = (file: string, text: string) => writeFileSync(path + file, text);
  write('source/shared/words.js', 'export const empty = "Tóm – núna";\nexport const unused = 1;\n');
  write('source/bowl.js', `import { empty } from './shared/words.js';
export default ({ base, numberOf }) => ({
  read: (hass, bowl) => ({ ...base.read(hass, bowl), ...((numberOf(hass, bowl.entity) ?? 0) < bowl.parameters[0].value && { says: empty }) }),
});`);
  return { name, path, write, read: (file: string) => readFileSync(path + file, 'utf8') };
}

test('a module and what it shares become one text that the cards take and run', async (t) => {
  const { name, read, write } = folder(t);
  write('source/draft.js', 'this is not ready');
  assert.deepEqual(await makeModules(name), { made: ['bowl'], left: ['draft'] });
  const code = read('modules/bowl.js'), settings = readSettings(name) as Settings;
  assert.match(code, /^\/\/ @ts-nocheck\n\/\/ Made from source\/bowl\.js, [0-9a-f]{12}\./);
  assert.match(code, /\nexport default \w+;\n$/, 'in the words that older cards look for');
  assert.ok(!code.includes('unused'));
  assert.deepEqual(Object.keys(settings.modules!), ['bowl', 'robot'], 'one without a source stays');
  assert.deepEqual(readHome(settings).problems, []);
  bindModules({ devices: settings.devices! }, await loadModules(settings.modules));
  const says = (state: string) => readOther({ states: { 'sensor.bowl': { state, attributes: {} } } } as never, settings.devices![0] as unknown as Other).says;
  assert.deepEqual([says('60'), says('90')], ['Tóm – núna', '90']);
});

test('the outgoing document omits obsolete generated code and keeps contracts and manual modules', async (t) => {
  const { name, write, read } = folder(t);
  const settings = JSON.parse(read('settings.json')) as Settings;
  await makeModules(name);
  const payload = () => Object.keys((readSettings(name) as Settings).modules!);
  write('settings.json', JSON.stringify({ ...settings, devices: [] }));
  assert.deepEqual((await makeModules(name)).made, ['bowl']);
  assert.deepEqual(payload(), ['bowl', 'robot']);
  write('settings.json', JSON.stringify({ ...settings, home: {}, devices: [] }));
  assert.deepEqual((await makeModules(name)).left, ['bowl']);
  assert.deepEqual(payload(), ['robot']);
  assert.ok(isUntouched(read('modules/bowl.js')));
  write('settings.json', JSON.stringify(settings));
  await makeModules(name);
  assert.deepEqual(payload(), ['bowl', 'robot']);
});

test('made again it is the same, and only a change in source/ changes it', async (t) => {
  const { name, read, write } = folder(t);
  await makeModules(name);
  const first = read('modules/bowl.js');
  write('modules/bowl.js', first.replace(/\n/g, '\r\n'));
  await makeModules(name);
  assert.equal(read('modules/bowl.js'), first, 'Git may change the ends of the lines');
  write('source/shared/words.js', 'export const empty = "Empty";\n');
  await makeModules(name);
  assert.match(read('modules/bowl.js'), /"Empty"/);
  writeSettings(name, readSettings(name));
  assert.ok(isUntouched(read('modules/bowl.js')), 'after a pull too');
});

test('what somebody wrote or changed in modules/ is never replaced', async (t) => {
  const { name, read, write } = folder(t);
  await makeModules(name);
  for (const text of [read('modules/bowl.js') + '// changed on the page\n', 'export default () => ({});\n']) {
    write('modules/bowl.js', text);
    await assert.rejects(makeModules(name), /modules\/bowl\.js isn't as source\/bowl\.js made it/);
    assert.equal(read('modules/bowl.js'), text);
  }
});

test('one that can’t be made says why, and then none is written', async (t) => {
  const { name, path, write } = folder(t);
  write('source/robot.js', 'export default () => ({});');
  rmSync(path + 'modules/robot.js');
  for (const [text, why] of [["import { a } from './nowhere.js';\nexport default () => a;", /nowhere\.js/],
    ['export const a = 1;\nexport default () => ({});', /source\/bowl\.js has to export its module/], ['const a = 1;', /has to export its module/]] as const) {
    write('source/bowl.js', text);
    await assert.rejects(makeModules(name), why);
    assert.ok(!existsSync(path + 'modules/robot.js'));
  }
});

test('a home without source/ stays as it is', async (t) => {
  const { name, path } = folder(t);
  rmSync(path + 'source', { recursive: true });
  const before = readSettings(name);
  assert.deepEqual(await makeModules(name), { made: [], left: [] });
  assert.deepEqual(readSettings(name), before);
});

test('init starts a folder with a sample that works, and never replaces a file', async (t) => {
  const { name, path, read, write } = folder(t);
  rmSync(path + 'source', { recursive: true });
  write('.gitignore', 'mine\n');
  assert.deepEqual(startFolder(name), ['.gitattributes', 'source/shared/settings.js', 'source/sample.js']);
  assert.equal(read('.gitignore'), 'mine\n');
  assert.deepEqual(await makeModules(name), { made: [], left: ['sample'] }, 'it goes nowhere until a device asks for it');
  const settings = readSettings(name) as Settings;
  Object.assign(settings.devices![0]!, { module: 'sample' });
  settings.home!.adapters![0]!.id = 'sample';
  writeSettings(name, settings);
  assert.deepEqual((await makeModules(name)).made, ['sample']);
  assert.deepEqual(readHome(readSettings(name)).problems, []);
  rmSync(path + 'source/sample.js');
  assert.deepEqual(startFolder(name), [], 'the sample stays away');
});
