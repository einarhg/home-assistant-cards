// Every check, those that don't depend on each other side by side. Fixture builds go to test/out, apart from dist:
// only the selected, browser-tested profile is deployed.
//
//   node test/check.mts                 everything
//   node test/check.mts --behavior      types, then the behaviour checks in Chromium
//   node test/check.mts --update        types, then accept the current output as the new snapshots
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { selected } from '../config/load.mts';

/** Runs a script and prints its output in one piece when it ends, so parallel runs stay readable. */
function run(home: string, ...args: string[]) {
  const env: NodeJS.ProcessEnv = { ...process.env, CARDS_HOME: home, TEST_HOME: 'example' };
  delete env.HA_TOKEN;
  const started = Date.now();
  return new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, args, { env });
    let output = '';
    child.stdout.on('data', (data) => { output += data; });
    child.stderr.on('data', (data) => { output += data; });
    child.on('error', reject);
    child.on('close', (code) => {
      const name = args.join(' ').replace(/^.*[\\/]tsc /, 'tsc ');
      console.log(`\n--- ${name} (${home}), ${((Date.now() - started) / 1000).toFixed(1)} s\n${output.trimEnd()}`);
      if (code) reject(new Error(`${name} (${home}) failed`));
      else resolve();
    });
  });
}

const flags = process.argv.slice(2);
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
const jobs = [
  run('example', tsc, '-p', 'tsconfig.browser.json'),
  run('example', tsc, '-p', 'tsconfig.node.json'),
  run('example', 'build.mts', '--fixture').then(() => run('example', 'test/run.mts', ...flags)),
];
if (!flags.length) jobs.push(
  run('example', '--test', 'test/unit/*.test.mts'),
  run('studio', 'build.mts', '--fixture').then(() => run('studio', 'test/profile.mts', '--fixture')),
  run(selected, 'build.mts').then(() => run(selected, 'test/profile.mts')),
);
const failed = (await Promise.allSettled(jobs)).filter((job) => job.status === 'rejected');
for (const { reason } of failed) console.error('\nFAIL', reason instanceof Error ? reason.message : reason);
process.exit(failed.length ? 1 : 0);
