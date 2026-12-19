// Keep fixture output separate from dist. Deploy only the selected, browser-tested profile.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { selected } from '../config/load.mts';

function run(name: string, ...args: string[]) {
  const env: NodeJS.ProcessEnv = { ...process.env, CARDS_HOME: name, TEST_HOME: 'example' };
  delete env.HA_TOKEN;
  const result = spawnSync(process.execPath, args, { stdio: 'inherit', env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const flags = process.argv.slice(2);
const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
run('example', tsc, '-p', 'tsconfig.browser.json');
run('example', tsc, '-p', 'tsconfig.node.json');
run('example', 'build.mts', '--fixture');
if (!flags.length) {
  run('example', '--test', 'test/unit/*.test.mjs', 'test/unit/*.test.mts');
  run('studio', 'build.mts', '--fixture');
  run('studio', 'test/profile.mts', '--fixture');
}
run('example', 'test/run.mts', ...flags);
if (!flags.length) {
  run(selected, 'build.mts');
  run(selected, 'test/profile.mts');
}
