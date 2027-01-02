import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const build = (...flags: string[]) => {
  execFileSync(process.execPath, ['tools/build.mts', ...flags], { stdio: 'inherit' });
  return readFileSync('dist/home-cards.js');
};

const first = build();
const second = build('--measure');
assert.ok(first.equals(second), 'two clean builds must produce identical home-cards.js content');
console.log('home-cards.js SHA-256', createHash('sha256').update(second).digest('hex'));
