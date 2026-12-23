// Builds all cards into dist/home-cards.js, the one file that goes into Home Assistant, and your own device modules
// (config/local/modules/*.ts) into dist/modules/.
//
//   npm run build
//
// The cards are the same for every home: a home's settings are in its Home Assistant, never in here. dist/versions.json
// holds the address of each file, ending in ?v=<first 8 characters of its SHA-256>, so browsers fetch a new version.

import { build } from 'esbuild';
import type { BuildOptions } from 'esbuild';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { folderOf } from '../config/load.mts';

const modules = folderOf('local') + 'modules/';
const own = existsSync(modules) ? readdirSync(modules).filter((file) => /^[\w-]+\.ts$/.test(file)) : [];

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });

const options = {
  bundle: true, format: 'esm', target: 'es2020', charset: 'utf8', legalComments: 'none', minify: true, logLevel: 'warning',
} satisfies BuildOptions;
await Promise.all([
  build({
    ...options, entryPoints: ['src/home-cards.ts'], outdir: 'dist',
    banner: { js: '/* Home Assistant cards, MIT licence. Made from src/ by npm run build: change it there. */' },
  }),
  ...(own.length ? [build({ ...options, entryPoints: own.map((file) => modules + file), outdir: 'dist/modules' })] : []),
]);

const versions: Record<string, string> = {};
for (const file of ['home-cards.js', ...own.map((name) => `modules/${name.replace(/\.ts$/, '.js')}`)]) {
  const code = readFileSync('dist/' + file);
  versions[file] = `/local/cards/${file}?v=${createHash('sha256').update(code).digest('hex').slice(0, 8)}`;
  console.log(`${file.padEnd(24)} ${String(code.length).padStart(7)} bytes   ${versions[file]}`);
}
writeFileSync('dist/versions.json', JSON.stringify(versions, null, 2) + '\n');
