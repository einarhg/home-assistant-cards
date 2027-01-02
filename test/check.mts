// Every check, those that don't depend on each other side by side. The browser tests use dist, which is what is released.
//
//   node test/check.mts                 everything
//   node test/check.mts --behavior      types, then the behaviour checks in Chromium
//   node test/check.mts --webkit        types, then the behaviour checks in Safari's engine
//   node test/check.mts --firefox       types, then the behaviour checks in the Firefox on this computer
//   node test/check.mts --update        types, then accept the current output as the new snapshots
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { shardOf, textWorkers } from './scheduling.mts';
import { hasHome } from '../config/load.mts';
import { makeModules } from '../tools/modules.mts';

export function checkExit(name: string, code: number | null, signal: string | null) {
  return code === 0 && !signal ? undefined : new Error(`${name} failed (${signal ?? code})`);
}

/** Runs a script and prints its output in one piece when it ends, so parallel runs stay readable. */
function run(...args: string[]) {
  const env = { ...process.env };
  delete env.HA_TOKEN;
  const started = Date.now();
  return new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, args, { env });
    let output = '';
    child.stdout.on('data', (data) => { output += data; });
    child.stderr.on('data', (data) => { output += data; });
    child.on('error', reject);
    child.on('close', (code, signal) => {
      const name = args.join(' ').replace(/^.*[\\/]tsc /, 'tsc ');
      console.log(`\n--- ${name}, ${((Date.now() - started) / 1000).toFixed(1)} s\n${output.trimEnd()}`);
      const error = checkExit(name, code, signal);
      if (error && process.env.GITHUB_ACTIONS) console.log(annotations(name, output));
      if (error) reject(error);
      else resolve();
    });
  });
}

/** On GitHub, what failed shows beside the commit, also to those who aren't signed in and can't read the log. */
function annotations(name: string, output: string) {
  const lines = output.split('\n');
  const failed = lines.flatMap((line, i) => (/^\s*FAIL |^✖ (?!failing)|error TS\d|^\w*Error/.test(line) ? [lines.slice(i, i + 5).join('\n')] : []));
  return (failed.length ? failed : [output.slice(-600)]).slice(0, 8)
    .map((text) => `::error title=${name}::${text.trim().slice(0, 900).replace(/%/g, '%25').replace(/\r?\n/g, '%0A')}`).join('\n');
}

const flags = process.argv.slice(2);
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
/** Waits for all of them, and says which failed. */
async function all(jobs: Promise<void>[]) {
  const failed = (await Promise.allSettled(jobs)).filter((job) => job.status === 'rejected');
  for (const { reason } of failed) console.error('\nFAIL', reason instanceof Error ? reason.message : reason);
  return failed.length;
}

/** On smaller machines the two text sweeps share the same page budget. */
async function oneByOne(...scripts: string[]) {
  const failed: string[] = [];
  for (const script of scripts) await run(script).catch((error: Error) => failed.push(error.message));
  if (failed.length) throw new Error(failed.join(', '));
}

if (/check\.mts$/.test(process.argv[1] ?? '')) {
  const shard = shardOf(flags);
  const full = flags.length === (shard ? 1 : 0);
  const local = process.env.CARDS_TEST_LOCAL === '1' && hasHome('local');
  if (local) await makeModules('local');
  // First what only needs the processor. The browser tests press and hold, so nothing else runs beside them.
  const quick = [
    run(tsc, '-p', 'tsconfig.browser.json'),
    run(tsc, '-p', 'tsconfig.node.json'),
    run('tools/build.mts'),
  ];
  if (full && shard !== 2) quick.push(run('--test', 'test/unit/*.test.mts'));
  if (await all(quick)) process.exit(1);
  let failed = await all([run('test/run.mts', ...flags)]);
  // The first shard also checks the homes and unusual names. The other runs the longer language sweep.
  if (full && shard === 2) {
    failed += await all([run('test/languages.mts')]);
  } else if (full) {
    const homes = ['example', 'studio', 'townhouse', ...(local ? ['local'] : [])];
    const sweeps = shard ? ['test/names.mts'] : ['test/languages.mts', 'test/names.mts'];
    failed += await all([
      run('test/collections.mts'),
      ...(textWorkers(availableParallelism()).parallel ? sweeps.map((script) => run(script)) : [oneByOne(...sweeps)]),
      ...homes.map((home) => run('test/homes.mts', home)),
    ]);
  }
  process.exit(failed ? 1 : 0);
}
