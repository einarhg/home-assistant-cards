// Builds all cards into dist/home-cards.js, the one file that goes into Home Assistant.
//
//   npm run build
//
// The cards are the same for every home: a home's settings are in its Home Assistant, never in here.
//
// lit-html (src/ui/html.ts) goes in too. Its licence asks for its text wherever it goes, so that is at the end of the file.

import { build } from 'esbuild';
import { mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });

const litLicence = readFileSync('node_modules/lit-html/LICENSE', 'utf8').trim();
const { license } = JSON.parse(readFileSync('package.json', 'utf8')) as { license: string };

await build({
  bundle: true, format: 'esm', target: 'es2020', charset: 'utf8', legalComments: 'none', minify: true, logLevel: 'warning',
  entryPoints: ['src/home-cards.ts'], outdir: 'dist',
  banner: { js: `/* Home Assistant cards. Copyright (C) 2026 einarhg. Licence: ${license}, without any warranty.\n`
    + 'The source and the licence: https://github.com/einarhg/home-assistant-cards\n'
    + 'Made from src/ by npm run build: change it there. */' },
  footer: { js: `/* Contains lit-html.\n\n${litLicence}\n*/` },
});

console.log(`home-cards.js ${statSync('dist/home-cards.js').size} bytes`);
