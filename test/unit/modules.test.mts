// The home's private device modules: code in the settings, on top of the project's modules. One that fails changes nothing.
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { folderOf, hasHome, readSettings, writeSettings } from '../../config/load.mts';
import type { Settings } from '../../config/load.mts';
import { moduleOf as applianceModule } from '../../src/devices/appliance/index.ts';
import type { Appliance } from '../../src/devices/appliance/index.ts';
import { buttonsOf, callOf, moduleOf as otherModule, readOther } from '../../src/devices/other/index.ts';
import type { Other } from '../../src/devices/other/index.ts';
import { libraryOf } from '../../src/devices/player/index.ts';
import { HELPERS } from '../../src/devices/registry.ts';
import { moduleOf, readVacuum, vacuumModules } from '../../src/devices/vacuum/index.ts';
import type { Vacuum } from '../../src/devices/vacuum/index.ts';
import { general as anyVacuum } from '../../src/devices/vacuum/general.ts';
import { report, reportLines } from '../../src/features/setup/report.ts';
import { draftHome } from '../../src/features/setup/draft-home.ts';
import type { PlanWork } from '../../src/features/setup/plan/mode.ts';
import { RobotMap } from '../../src/features/setup/plan/robot-map.ts';
import { HomeStore, homeStore } from '../../src/home/store.ts';
import { readHome } from '../../src/home/home.ts';
import { loadModules, bindModules, moduleScope } from '../../src/home/modules.ts';
import { townhouse, townhouseStates } from '../townhouse.mts';

const robot: Vacuum = { id: 'any', kind: 'vacuum', name: 'Robot', entity: 'vacuum.any' };

test('same-named modules resolve per home and retired failures cannot redraw a replacement', async t => {
  t.mock.method(console, 'error', () => {});
  const settings = (name: string) => ({
    version: 2, rooms: {}, devices: [{ ...robot, module: 'custom' }],
    modules: { custom: `export default () => ({ name: "${name}", choices() { throw Error("offline") } })` },
  });
  const first = new HomeStore(), second = new HomeStore();
  await first.show(settings('First'));
  const old = first.home!.devices[0] as Vacuum;
  await second.show(settings('Second'));
  assert.equal(moduleOf(old).name, 'First');
  const current = second.home!.devices[0] as Vacuum;
  assert.equal(moduleOf(current).name, 'Second');
  await first.show(settings('Replacement'));
  let redraws = 0;
  first.subscribe(() => redraws++);
  second.subscribe(() => redraws++);
  moduleOf(old).choices(docked, old);
  await Promise.resolve();
  assert.equal(redraws, 0);
  assert.equal(moduleOf(first.home!.devices[0] as Vacuum).name, 'Replacement');
  assert.equal(moduleOf(current).name, 'Second');
  moduleOf(current).choices(docked, current);
  await Promise.resolve();
  assert.equal(redraws, 1);
});

test('a draft of the settings keeps the modules that run, and runs none of its own', async t => {
  const settings = (entity: string) => ({
    version: 2 as const, rooms: {}, devices: [{ ...robot, module: 'custom' }],
    modules: { custom: `export default () => ({ track: () => ({ entity: '${entity}', read: () => ({ x: 1, y: 2 }) }) })` },
  });
  await homeStore.show(settings('camera.saved'));
  t.after(() => { homeStore.home = undefined; });
  const draft = settings('camera.draft'), home = draftHome(draft, {})!, one = home.devices[0] as Vacuum;
  assert.equal(moduleOf(one).track(one)?.entity, 'camera.saved');
  const hass = { states: { 'camera.saved': { state: 'idle', attributes: {} } } };
  const plan = { home, draft, hass, unitsPerMetre: 85, floor: 0 } as unknown as PlanWork;
  assert.notEqual(new RobotMap(plan).html(draft.devices[0] as never, 'devices/0'), '', 'the plan can line up its map');
});

const docked = { states: { 'vacuum.any': { state: 'docked', attributes: { supported_features: 8192 + 32, fan_speed_list: ['quiet', 'max'] } } } };
/** Isolated module fixtures with captured diagnostics. */
async function use(t: TestContext, codes: Record<string, string>, failed?: () => void) {
  const { mock } = t.mock.method(console, 'error', () => {});
  const home = { devices: [] };
  const modules = await loadModules(codes);
  bindModules(home, modules, failed);
  return { scope: moduleScope(home), said: () => mock.calls.map(({ arguments: [text] }) => String(text)) };
}

test('a module only says what it does differently: the rest is the basics, or the project’s module with the same ID', async (t) => {
  const { said, scope } = await use(t, {
    'attic-robot': 'export default ({ base, stateOf }) => ({ read: (hass, robot) => ({ ...base.read(hass, robot), text: `Up here, ${stateOf(hass, robot.entity)}` }) });',
    'xiaomi-miot': 'export default ({ base }) => ({ name: `Mine, on top of ${base.id}` });',
  });
  const attic = { ...scope, ...robot, module: 'attic-robot' };
  assert.deepEqual(readVacuum(docked, attic), { ...anyVacuum.read(docked, robot), text: 'Up here, docked' });
  assert.deepEqual(moduleOf(attic).choices(docked, attic), anyVacuum.choices(docked, robot));
  const mine = moduleOf({ ...scope, ...robot, module: 'xiaomi-miot' }), theirs = vacuumModules.find(({ id }) => id === 'xiaomi-miot')!;
  assert.deepEqual([mine.id, mine.name, mine.track], ['xiaomi-miot', 'Mine, on top of xiaomi-miot', theirs.track]);
  assert.equal(moduleOf(attic), moduleOf(attic), 'made once');
  assert.deepEqual(said(), []);
});

test('a module that is nowhere is named once, however often a card asks, and the basics are a module too', (t) => {
  const { mock } = t.mock.method(console, 'warn', () => {});
  for (let i = 0; i < 3; i++) for (const module of ['nowhere', 'general']) assert.equal(moduleOf({ ...robot, module }), anyVacuum);
  assert.deepEqual(mock.calls.map(({ arguments: [text] }) => text), ['There is no vacuum module "nowhere": using the basics']);
});

test('code that doesn’t run, or gives no module, leaves the device with the basics', async (t) => {
  const { said, scope } = await use(t, {
    slip: 'export default ({ base }) => ({', list: 'export default [];', nothing: 'export default () => {};', throws: 'export default ({ base }) => base.gone.id;',
  });
  for (const module of ['slip', 'list', 'nothing', 'throws']) assert.equal(moduleOf({ ...scope, ...robot, module }), anyVacuum, module);
  assert.equal(said().length, 4);
  assert.match(said().join('\n'), /"list" isn't used: its `export default` is no function[\s\S]*"nothing" isn't used: it gives nothing, expected a module/);
});

test('a module that fails later is put aside as a whole, once, and the cards start over', async (t) => {
  let told = 0;
  const { said, scope } = await use(t, {
    throws: 'export default ({ base }) => ({ read: (hass, robot) => ({ ...base.read(hass, robot), text: hass.states[robot.entity].attributes.job.name }), dockJobs: () => [{ id: "a", name: "A", icon: "mdi:a" }] });',
    'leaves-out': 'export default () => ({ read: () => ({ cleaning: true }) });',
    'no-list': 'export default () => ({ choices: () => undefined, call: () => undefined });',
  }, () => { told++; });
  const module = (id: string) => moduleOf({ ...scope, ...robot, module: id });
  assert.equal(module('throws').dockJobs(docked, robot).length, 1);
  assert.deepEqual(module('throws').read(docked, robot), anyVacuum.read(docked, robot), 'the very answer that failed');
  assert.equal(module('throws'), anyVacuum, 'none of it any more, so nothing it made up reaches the robot');
  assert.deepEqual(module('leaves-out').read(docked, robot), anyVacuum.read(docked, robot));
  assert.equal(module('no-list').call(docked, robot, { do: 'start' }), undefined, 'it may offer less than the basics');
  assert.deepEqual(module('no-list').choices(docked, robot), anyVacuum.choices(docked, robot));
  await Promise.resolve();
  assert.equal(told, 3);
  assert.match(said().join('\n'), /"throws" isn't used: .*name[\s\S]*read\(\) leaves out "paused"[\s\S]*choices\(\) gives nothing, expected a list/);
});

test('a player has no basics to fall back to: without its module there is no library, and its answers are asked for once', async (t) => {
  const { scope } = await use(t, {
    radio: 'export default () => ({ folders: [], speakers: () => { throw new Error("no") }, open: async () => [] });',
    'music-assistant': 'export default () => ({ open: async (hass) => { hass.asked.push(1); return []; } });',
  });
  assert.equal(libraryOf({ ...scope, module: 'radio' }), undefined, 'reject incomplete libraries before exposing them');
  assert.equal(libraryOf({ ...scope, module: 'radio' }), undefined);
  const hass = { asked: [] as number[], callWS: () => { throw new Error('asked twice'); } };
  await libraryOf({ ...scope, module: 'music-assistant' })!.open(hass as never, 'media_player.a', { id: 'a', type: 'b' });
  assert.deepEqual(hass.asked, [1]);
});

test('the examples in the guide to Security and Energy work as they are written there', async (t) => {
  const guide = readFileSync('docs/tabs.md', 'utf8').replace(/\r/g, '');
  const examples = (language: string) => [...guide.matchAll(new RegExp('```' + language + '\\n([\\s\\S]*?)```', 'g'))].map((match) => match[1]!);
  const [settings, windows] = examples('json').map((text) => JSON.parse(text) as Record<string, unknown>);
  const home = { version: 2, rooms: { hall: { name: 'Hall' } }, ...settings, devices: [...settings!.devices as object[], windows] };
  assert.deepEqual(readHome(home).problems, []);
  const { said, scope } = await use(t, { windows: examples('js')[0]! });
  const says = (office: string, bedroom: string) => {
    const hass = { states: Object.fromEntries(Object.entries({ office, bedroom }).map(([room, state]) => [`binary_sensor.${room}_window`, { state, attributes: { device_class: 'window' } }])) };
    const { says, tone, facts } = readOther(hass, { ...scope, ...windows } as unknown as Other);
    return [says, tone, ...facts];
  };
  assert.deepEqual(says('off', 'off'), ['All closed', 'good', 'Office closed', 'Bedroom closed']);
  assert.deepEqual(says('on', 'off'), ['1 open', 'active', 'Office open', 'Bedroom closed']);
  assert.deepEqual(says('on', 'unavailable'), ['1 open, 1 not answering', 'attention', 'Office open']);
  assert.deepEqual(said(), []);
});

test('a device of no kind says and offers what its module makes of it, and no button ever unlocks or disarms', async (t) => {
  const { said, scope } = await use(t, {
    gate: `export default ({ base }) => ({
      read: (hass, gate) => ({ ...base.read(hass, gate), says: 'Someone waits', tone: 'attention', icon: 'mdi:gate' }),
      buttons: () => [{ id: 'let-in', name: 'Let in' }, { id: 'off', name: 'Alarm off' }, { id: 'lock', name: 'Lock' }, { id: 'nothing', name: 'Nothing' }],
      call: (hass, gate, id) => ({ 'let-in': ['lock', 'unlock', {}], off: ['alarm_control_panel', 'alarm_disarm', {}], lock: ['lock', 'lock', {}] })[id],
    });`,
    words: 'export default ({ base }) => ({ read: (hass, one) => ({ ...base.read(hass, one), facts: "warm" }) });',
  });
  const gate: Other = { ...scope, id: 'gate', kind: 'other', name: 'Gate', entity: 'sensor.gate', module: 'gate' };
  const hass = { states: { 'sensor.gate': { state: 'idle' } } };
  assert.deepEqual(readOther(hass, gate), { offline: false, says: 'Someone waits', tone: 'attention', icon: 'mdi:gate', facts: [] });
  assert.equal(readOther(hass, { ...gate, icon: 'mdi:cat' }).icon, 'mdi:cat', 'the settings win');
  assert.deepEqual(buttonsOf(hass, gate).map(({ id }) => id), ['lock']);
  assert.equal(callOf(hass, gate, 'let-in'), undefined);
  assert.deepEqual(said(), []);
  assert.deepEqual(readOther(hass, { ...gate, module: 'words' }).facts, []);
  assert.match(said().join(), /"words" isn't used: read\(\) gives string as "facts", expected a list/);
});

test('homes rely on the helpers a module is given: add to this list, never take from it', () => {
  assert.deepEqual(Object.keys(HELPERS).sort(), ['attrOf', 'cap', 'clamp', 'humanize', 'isMissing', 'numberOf', 'powerText', 'silentFor', 'stateObj', 'stateOf', 'wattsOf']);
});

for (const name of ['townhouse', ...(process.env.CARDS_TEST_LOCAL === '1' ? ['local'] : [])].filter(hasHome)) {
  test(`the modules of ${name} work for a device that has nothing but its main entity`, async (t) => {
    const settings = readSettings(name) as Settings;
    const { home } = readHome(settings, name === 'townhouse' ? { areas: townhouse.areas as never } : undefined);
    const { said, scope } = await use(t, settings.modules ?? {});
    for (const { kind, module, entity, ...more } of home?.devices as (Vacuum | Appliance | Other)[]) {
      if (!module || !settings.modules?.[module]) continue;
      const alone = { ...scope, id: 'any', kind, name: 'Any', entity, module, ...('type' in more && { type: more.type }) };
      if (kind === 'vacuum') {
        const own = moduleOf(alone as Vacuum);
        assert.equal(own.read(undefined, alone as Vacuum).offline, true, module);
        for (const list of [own.choices, own.switches, own.dockJobs, own.parts]) assert.ok(Array.isArray(list(undefined, alone as Vacuum)), module);
        assert.deepEqual(own.zones(undefined, alone as Vacuum, home!.rooms), {}, module);
        assert.deepEqual(own.watches(alone as Vacuum), [entity], `${module}: its other entities belong in the settings of the device`);
      } else if (kind === 'appliance') {
        const own = applianceModule(alone as Appliance);
        assert.equal(own.read(undefined, alone as Appliance).offline, true, module);
        assert.equal(own.call(undefined, alone as Appliance, { do: 'start' }), undefined, module);
        assert.ok(Array.isArray(own.choices(undefined, alone as Appliance)), module);
      } else if (kind === 'other') {
        const own = otherModule(alone as Other);
        assert.equal(own.read(undefined, alone as Other).offline, true, module);
        for (const { id, name: says } of own.buttons(undefined, alone as Other)) {
          assert.ok(id && says, module);
          assert.equal(own.call(undefined, alone as Other, id), undefined, module);
        }
      }
    }
    assert.deepEqual(said(), []);
  });
}

const said = (settings: Settings, scope = {}) => {
  const hass = { ...townhouse, states: townhouseStates() } as never;
  const home = readHome(settings, { areas: townhouse.areas as never }).home!;
  Object.assign(home, scope);
  for (const device of home.devices) Object.assign(device, scope);
  return reportLines(report(hass, settings, home)).filter(({ title }) => /^Private|nowhere/.test(title)).map(({ title, lines }) => `${title}: ${lines.join(' | ')}`);
};
test('the report says who uses a module, why one isn’t used, and which is nowhere', async (t) => {
  const settings = readSettings('townhouse') as Settings;
  const initial = await use(t, settings.modules!);
  assert.deepEqual(said(settings, initial.scope), ['Private modules: cat-feeder: used by Cat feeder | house-energy: used by House | old-dryer: used by Dryer']);
  const [down, up] = settings.devices!.filter((d) => d.kind === 'vacuum');
  down!.module = 'gone';
  up!.module = 'xiaomi-miot';
  settings.modules = { 'old-dryer': 'export default () => ({ facts: () => "warm" });', 'xiaomi-miot': 'export default () => ({});', spare: 'export default () => ({});' };
  const changed = await use(t, settings.modules);
  assert.deepEqual(said(settings, changed.scope), [
    'Private modules that don’t work. Their devices work as without them: old-dryer: facts() gives string, expected a list',
    'Ask for a module that is nowhere: Dusty: "gone" | Cat feeder: "cat-feeder" | House: "house-energy"',
    'Private modules: xiaomi-miot: used by Sweeps. The cards have this module too. Delete yours when theirs does all you need | spare: no device asks for it',
  ]);
});

test('a module that the film menu asks for and that is nowhere is named too', () => {
  const settings = readSettings('townhouse') as Settings;
  settings.films = { module: 'jelly', lamps: [{ id: 'all', name: 'All', lights: ['light.all'], film: 5, intermission: 30 }], script: 'script.film', saved: 'scene.saved' };
  assert.match(said(settings).join('\n'), /Ask for a module that is nowhere: .*Movie night: "jelly"/);
  settings.films.module = 'plex';
  assert.doesNotMatch(said(settings).join('\n'), /Movie night/);
});

test('in a folder every module is a file, and one that is gone from the settings is gone there too', (t) => {
  const name = `test-${process.pid}`;
  const folder = folderOf(name);
  assert.ok(!existsSync(folder));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const settings = readSettings('studio') as Settings;
  const code = 'export default () => ({\n  dockJobs: () => [],\n});';
  writeSettings(name, { ...settings, modules: { one: code, two: code } });
  assert.equal(readFileSync(folder + 'modules/one.js', 'utf8'), code + '\n');
  assert.doesNotMatch(readFileSync(folder + 'settings.json', 'utf8'), /modules/);
  assert.deepEqual(readSettings(name), { ...settings, modules: { one: code, two: code } });
  writeSettings(name, { ...settings, modules: { two: code } });
  assert.deepEqual(Object.keys((readSettings(name) as Settings).modules!), ['two']);
  assert.throws(() => writeSettings(name, { ...settings, modules: { '../../outside': code } }), /can't be a file/);
  assert.deepEqual(Object.keys((readSettings(name) as Settings).modules!), ['two'], 'nothing was written');
  writeSettings(name, settings);
  assert.deepEqual(readSettings(name), settings);
});

test('a non-callable override is rejected before it can replace a working reader', async (t) => {
  const { said, scope } = await use(t, { broken: 'export default () => ({ read: null })', invalid: 'export default () => ({ call: false })' });
  assert.equal(moduleOf({ ...scope, ...robot, module: 'broken' }), anyVacuum);
  assert.equal(moduleOf({ ...scope, ...robot, module: 'invalid' }), anyVacuum);
  assert.match(said().join(' '), /read must be a function.*call must be a function/);
});

test('rejecting a library request does not send it a second time through the base', async (t) => {
  const { scope } = await use(t, { 'music-assistant': 'export default () => ({ open: async h => { h.asked++; throw new Error("Offline"); } })' });
  const hass = { asked: 0, callWS: () => { throw new Error('Asked twice'); } };
  const module = libraryOf({ ...scope, module: 'music-assistant' })!;
  await assert.rejects(module.open(hass as never, 'media_player.one', { id: 'one', type: 'music' }), /Offline/);
  assert.equal(hass.asked, 1);
  assert.equal(libraryOf({ ...scope, module: 'music-assistant' }), module);
});

test('a failed private command never substitutes a supported default', async t => {
  const { scope } = await use(t, { broken: 'export default () => ({ call() { throw new Error("missing prerequisite") } })' });
  const vacuum = { ...scope, ...robot, module: 'broken' };
  assert.ok(anyVacuum.call(docked, vacuum, { do: 'start' }));
  assert.equal(moduleOf(vacuum).call(docked, vacuum, { do: 'start' }), undefined);
  assert.equal(moduleOf(vacuum), anyVacuum);
});
