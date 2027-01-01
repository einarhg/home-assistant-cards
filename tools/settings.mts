// Your home's settings, between Home Assistant and the folder config/local/.
//
//   npm run settings -- check [folder]   says what is wrong with the settings in a folder (config/local unless named)
//   npm run settings -- inspect [folder] the same as JSON, for an LLM. - reads the settings from standard input
//   npm run settings -- pull             Home Assistant -> config/local
//   npm run settings -- push             config/local -> Home Assistant, after the check
//   npm run settings -- recover          a copy of what is in Home Assistant, also with mistakes, in the backups
//   npm run settings -- init             a folder for many private modules that share code (docs/devices.md)
//
// Pull and push keep what they replace in config/local/backups/. Check, inspect and push first make modules/ from source/, where there is one.
//
// Small changes are easier directly in Home Assistant: in the dashboard /home-cards, or through ha-mcp (docs/settings.md).

import { transform } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { folderOf, hasHome, readSettings, sayProblems, selected, writeSettings } from '../config/load.mts';
import { diagnosed, inspectCandidate } from '../src/features/setup/inspect.ts';
import type { Surroundings } from '../src/home/home.ts';
import { isOrdered } from '../src/home/order.ts';
import { isRecord } from '../src/home/rules.ts';
import type { Problem } from '../src/home/rules.ts';
import type { Connection } from './connection.mts';
import { readSettings as readLive, saveSettings as saveLive } from '../src/home/store.ts';
import { makeModules, sayModules, startFolder } from './modules.mts';
import { open } from './target.mts';

/** Where two documents differ, as paths. */
export function differences(a: unknown, b: unknown, path = '', steps: readonly string[] = []): string[] {
  if (a === b) return [];
  const parts = (v: unknown) => (Array.isArray(v) ? Object.entries(v) : isRecord(v) ? Object.entries(v) : null);
  const [left, right] = [parts(a), parts(b)];
  if (!left || !right || Array.isArray(a) !== Array.isArray(b)) return [path || 'everything'];
  const [l, r] = [Object.fromEntries(left), Object.fromEntries(right)];
  const keys = Object.keys(l);
  const changes = [...new Set([...keys, ...Object.keys(r)])].flatMap((key) => differences(l[key], r[key], path ? `${path}.${key}` : key, [...steps, key]));
  if (!changes.length && isOrdered(steps) && Object.keys(r).some((key, i) => keys[i] !== key)) return [path];
  return changes;
}

/** Areas and time zone, for settings that leave names to Home Assistant. */
export async function surroundings(ha: Connection): Promise<Surroundings> {
  const [areas, config] = await Promise.all([ha.send({ type: 'config/area_registry/list' }), ha.send({ type: 'get_config' })]);
  return {
    timeZone: isRecord(config) ? String(config.time_zone) : undefined,
    areas: Object.fromEntries((Array.isArray(areas) ? areas.filter(isRecord) : []).map((a) => [String(a.area_id), a as never])),
  };
}

/** Keeps a copy of settings that are about to be replaced. */
function keep(settings: unknown, where: 'home-assistant' | 'local') {
  const backups = folderOf('local') + 'backups/';
  mkdirSync(backups, { recursive: true });
  const file = `settings-${where}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  writeFileSync(backups + file, JSON.stringify(settings, null, 1));
  console.log(`the ones before are in config/local/backups/${file}`);
}

/** Slips in the code of the home's private modules, with their line. It isn't run here: `npm test` does that. */
async function slips(settings: unknown) {
  const modules = isRecord(settings) && isRecord(settings.modules) ? Object.entries(settings.modules) : [];
  const found = await Promise.all(modules.map(([id, code]) => transform(String(code), { loader: 'js', logLevel: 'silent' }).then(() => [], (error: { errors?: { text: string; location: { line: number } | null }[] }) =>
    (error.errors ?? []).map(({ text, location }): Problem =>
      ({ path: `modules/${id}.js${location ? `, line ${location.line}` : ''}`, code: 'module_syntax', message: text })))));
  return found.flat();
}

async function check(settings: unknown, around?: Surroundings) {
  const { home, errors } = inspectCandidate(settings, around);
  const wrong = [...errors, ...await slips(settings)];
  if (!home || wrong.length) throw new Error(`the settings have ${wrong.length} mistake${wrong.length === 1 ? '' : 's'}:\n${sayProblems(wrong)}`);
  return home;
}

/** The last synchronized document, private like the other backups. */
const baseline = folderOf('local') + 'backups/base.json';
function remember(settings: unknown) {
  mkdirSync(folderOf('local') + 'backups', { recursive: true });
  writeFileSync(baseline, JSON.stringify(settings));
}

export function checkBase(live: unknown, base: unknown) {
  const paths = differences(live, base);
  if (paths.length) throw new Error('Home Assistant differs from the last sync at ' + paths.slice(0, 10).join(', ')
    + '. Keep your edits, pull again and reapply them before pushing.');
}

async function main() {
  const [command, folder = selected] = process.argv.slice(2);
  if (command === 'init') {
    const files = startFolder('local');
    console.log(files.length ? `made in config/local/: ${files.join(', ')}` : 'config/local/ has all of it already');
    return;
  }
  if (command === 'inspect') {
    if (folder !== '-') await makeModules(folder);
    const input: unknown = folder === '-' ? JSON.parse(readFileSync(0, 'utf8')) : readSettings(folder);
    const { home: _, ...result } = inspectCandidate(input);
    const wrong = await slips(input);
    result.errors.push(...diagnosed('error', wrong));
    const checks = { ...result.checks, syntax: wrong.length ? 'failed' : 'passed' };
    console.log(JSON.stringify({ source: folder, ...result, checks }, null, 2));
    if (result.errors.length) process.exitCode = 1;
    return;
  }
  if (command === 'check') {
    await sayModules(folder);
    const home = await check(readSettings(folder));
    console.log(`${folder}: ${home.rooms.length} rooms, ${home.devices.length} devices, ${home.floors.length} floor${home.floors.length === 1 ? '' : 's'}, no mistakes`);
    return;
  }
  if (command !== 'pull' && command !== 'push' && command !== 'recover') throw new Error('expected check, inspect, pull, push, recover or init');
  if (command === 'push') await sayModules('local');
  const ha = await open();
  try {
    const live = await readLive(ha.send);
    if (command === 'recover') {
      if (live === undefined) throw new Error('Home Assistant has no settings yet');
      return keep(live, 'home-assistant');
    }
    const mine = hasHome('local') ? readSettings('local') : undefined;
    const changed = differences(live, mine);
    const say = () => console.log(changed.length > 20 ? `${changed.length} differences` : changed.map((path) => '  ' + path).join('\n'));
    if (command === 'pull') {
      if (live === undefined) throw new Error('Home Assistant has no settings yet');
      if (!changed.length) {
        remember(live);
        return console.log('already the same');
      }
      await check(live, await surroundings(ha));
      say();
      if (mine !== undefined) keep(mine, 'local');
      mkdirSync(folderOf('local'), { recursive: true });
      writeSettings('local', live);
      remember(live);
      return console.log('config/local is what Home Assistant has');
    }
    if (mine === undefined) throw new Error('there is no config/local/settings.json');
    await check(mine, await surroundings(ha));
    if (!changed.length) {
      remember(live);
      return console.log('Home Assistant has these settings already');
    }
    checkBase(live, existsSync(baseline) ? JSON.parse(readFileSync(baseline, 'utf8')) : undefined);
    say();
    if (live !== undefined) keep(live, 'home-assistant');
    const warning = await saveLive(ha.send, mine, { settings: live });
    remember(mine);
    console.log(warning ?? 'saved in Home Assistant: open dashboards draw themselves again');
  } finally {
    ha.close();
  }
}

if (/settings\.mts$/.test(process.argv[1] || '')) {
  main().catch((error: unknown) => {
    console.error(`settings: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
