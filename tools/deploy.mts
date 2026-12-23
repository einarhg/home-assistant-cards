// Puts the cards into Home Assistant:
//   1. checks that what goes out is main as it is on GitHub: no uncommitted changes to the source, and no commit more or
//      less than origin/main (git fetch first); then builds and runs every test,
//   2. copies home-cards.js and your own device modules into www/cards, and checks that they are served,
//   3. points the dashboard resource at the new ?v= address, or adds it the first time,
//   4. does the same for your own modules in the home's settings.
//
//   npm run deploy                     deploy
//   npm run deploy -- --dry-run        say what would change, change nothing (git problems are only warnings)
//   npm run deploy -- --force          deploy even with other code than main's (e.g. trying something out)
//
// Where to: tools/target.mts.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isRecord } from '../src/home/rules.ts';
import type { Connection } from './connection.mts';
import { publishFiles } from './files.mts';
import type { File } from './files.mts';
import { readSettings, saveSettings } from '../src/home/store.ts';
import { open, target } from './target.mts';

const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8' }).replace(/\s+$/, ''); // keep leading spaces: git status puts the state there
const MAIN = 'origin/main';

/**
 * What stops a deploy: uncommitted changes to what goes into the cards, or a commit that is behind GitHub's
 * main (it would put back older code that another session deployed) or ahead of it (code that is not on
 * main yet), whatever branch is checked out. Returns the problems as sentences; none means it is safe.
 */
export function gitProblems() {
  const out: string[] = [];
  const dirty = git('status', '--porcelain', '--', 'src', 'test', 'tools', 'config', 'package.json', 'package-lock.json', 'tsconfig.*.json');
  if (dirty) out.push(`uncommitted changes: ${dirty.split('\n').map((l) => l.slice(3)).join(', ')}: commit them first`);
  try {
    git('fetch', '--quiet', 'origin');
  } catch {
    out.push(`can't fetch ${MAIN}: checked against the last fetched copy`);
  }
  try {
    const [behind, ahead] = git('rev-list', '--left-right', '--count', `${MAIN}...HEAD`).split(/\s+/).map(Number);
    if (behind) out.push(`${behind} commit(s) behind ${MAIN}: git pull origin main first, or this deploy puts back older code`);
    if (ahead) out.push(`${ahead} commit(s) not on ${MAIN}: push or merge them to main first`);
  } catch {
    out.push(`no ${MAIN} to compare with: deploy from a clone of the GitHub repository`);
  }
  return out;
}

/** What was built, checked against dist/versions.json. */
export function builtFiles(): File[] {
  const versions: unknown = existsSync('dist/versions.json') ? JSON.parse(readFileSync('dist/versions.json', 'utf8')) : null;
  if (!isRecord(versions)) throw new Error('nothing is built: run npm run build');
  return Object.entries(versions).map(([file, url]) => {
    const path = join('dist', file);
    const version = existsSync(path) && createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 8);
    if (typeof url !== 'string' || !url.endsWith(`?v=${version}`)) throw new Error(`${path} doesn't match dist/versions.json: run npm run build`);
    return { file, path, url };
  });
}

export interface Resource { id: string | number; type: string; url: string }
const isResource = (value: unknown): value is Resource =>
  isRecord(value) && (typeof value.id === 'string' || typeof value.id === 'number') && typeof value.type === 'string' && typeof value.url === 'string';
const bare = (url: string) => url.split('?')[0]!;

/** What to do with the dashboard resource of home-cards.js. */
export function planResource(url: string, resources: Resource[]) {
  const other = resources.find((r) => /\/home-cards\.js$/.test(bare(r.url)) && bare(r.url) !== bare(url));
  if (other) throw new Error(`Home Assistant already loads the cards from ${bare(other.url)}. Remove one of the two: twice doesn't work`);
  const ours = resources.find((r) => bare(r.url) === bare(url));
  return !ours ? { do: 'create' as const } : ours.url === url ? { do: 'nothing' as const } : { do: 'update' as const, ours };
}

/** The home's list of own modules with the addresses of this build. Other addresses in it stay. */
export function withVersions(modules: readonly string[], built: readonly File[]) {
  const ours = new Map(built.filter(({ file }) => file.startsWith('modules/')).map(({ url }) => [bare(url), url]));
  const kept = modules.map((address) => ours.get(bare(address)) ?? address);
  return [...kept, ...[...ours].filter(([address]) => !modules.some((m) => bare(m) === address)).map(([, url]) => url)];
}

async function register(ha: Connection, files: File[], dryRun: boolean) {
  const { url } = files.find(({ file }) => file === 'home-cards.js')!;
  const resources = await ha.send({ type: 'lovelace/resources' });
  if (!Array.isArray(resources) || !resources.every(isResource)) throw new Error('Home Assistant gave an unexpected list of resources');
  const plan = planResource(url, resources);
  if (plan.do !== 'nothing') console.log(`resource  ${plan.do} ${url}`);
  if (!dryRun && plan.do === 'create') await ha.send({ type: 'lovelace/resources/create', res_type: 'module', url });
  if (!dryRun && plan.do === 'update') await ha.send({ type: 'lovelace/resources/update', resource_id: plan.ours.id, res_type: 'module', url });

  const settings = await readSettings(ha.send);
  if (!isRecord(settings)) return console.log('settings  none yet: npm run settings -- push');
  const before = Array.isArray(settings.modules) ? settings.modules.map(String) : [];
  const after = withVersions(before, files);
  if (after.join() === before.join()) return;
  console.log(`settings  modules: ${after.join(', ')}`);
  if (!dryRun) await saveSettings(ha.send, { ...settings, modules: after }, { settings });
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some((a) => !['--dry-run', '--force'].includes(a))) throw new Error('expected only --dry-run or --force');
  const dryRun = args.includes('--dry-run');
  const { url, www, token } = target();
  if (!url || !www) throw new Error('set HA_URL and HA_WWW, or make config/local/deploy.json (docs/development.md)');
  const problems = gitProblems();
  if (problems.length && !dryRun && !args.includes('--force')) throw new Error(`not deploying:\n  ${problems.join('\n  ')}\n(npm run deploy -- --force deploys anyway)`);
  problems.forEach((p) => console.log(`warning   ${p}`));
  if (!dryRun && !token) throw new Error('HA_TOKEN is not set (a long-lived access token from your Home Assistant profile)');
  if (!existsSync(www)) throw new Error(`can't see the cards folder at ${www} (set HA_WWW). For a first installation make the folder "cards" in Home Assistant's www folder`);
  // Even --force must pass the checks before touching a live file or resource.
  const env = { ...process.env };
  delete env.HA_TOKEN;
  execFileSync(process.execPath, [dryRun ? 'tools/build.mts' : 'test/check.mts'], { stdio: 'inherit', env });

  const files = builtFiles();
  const copied = await publishFiles(www, files, dryRun ? undefined : async (address) => {
    const res = await fetch(url + address, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    // A www folder made while Home Assistant runs is served only after a restart.
    if (!res.ok) throw new Error(`${address} gives HTTP ${res.status}${res.status === 404 ? '. If the www folder is new, restart Home Assistant once and deploy again' : ''}`);
    return Buffer.from(await res.arrayBuffer());
  });
  for (const file of copied) console.log(`file      ${file}: ${dryRun ? 'would replace' : 'copied and checked'}`);
  if (!token) return console.log('resource  not checked (no HA_TOKEN)');
  const ha = await open();
  try {
    await register(ha, files, dryRun);
  } finally {
    ha.close();
  }
  console.log(dryRun ? 'nothing was changed (dry run)' : 'deployed');
}

// Run only when started as a script (tests import the functions above).
if (/deploy\.mts$/.test(process.argv[1] || '')) {
  main().catch((error: unknown) => {
    console.error(`deploy: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
