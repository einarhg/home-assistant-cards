// Builds all cards into dist/home-cards.js, the one file that goes into Home Assistant.
//
//   npm run build
//
// The cards are the same for every home: a home's settings are in its Home Assistant, never in here. dist/versions.json
// holds the file's address, ending in ?v=<first 8 characters of its SHA-256>, so browsers fetch a new version.

import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });

await build({
  bundle: true, format: 'esm', target: 'es2020', charset: 'utf8', legalComments: 'none', minify: true, logLevel: 'warning',
  entryPoints: ['src/home-cards.ts'], outdir: 'dist',
  banner: { js: '/* Home Assistant cards, MIT licence. Made from src/ by npm run build: change it there. */' },
});

const code = readFileSync('dist/home-cards.js');
const url = `/local/cards/home-cards.js?v=${createHash('sha256').update(code).digest('hex').slice(0, 8)}`;
console.log(`home-cards.js ${code.length} bytes   ${url}`);
writeFileSync('dist/versions.json', JSON.stringify({ 'home-cards.js': url }, null, 2) + '\n');
