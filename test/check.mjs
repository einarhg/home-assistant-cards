// Keep fixture output separate from dist. Deploy only the selected, browser-tested profile.
import { spawnSync } from 'node:child_process';
import { selected } from '../config/load.mjs';

function run(name, ...args) {
  const env = { ...process.env, CARDS_HOME: name, TEST_HOME: 'example' };
  delete env.HA_TOKEN;
  const result = spawnSync(process.execPath, args, { stdio: 'inherit', env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const flags = process.argv.slice(2);
run('example', 'build.mjs', '--fixture');
if (!flags.length) {
  run('example', '--test', 'test/unit/*.test.mjs');
  run('studio', 'build.mjs', '--fixture');
  run('studio', 'test/profile.mjs', '--fixture');
}
run('example', 'test/run.mjs', ...flags);
if (!flags.length) {
  run(selected, 'build.mjs');
  run(selected, 'test/profile.mjs');
}
