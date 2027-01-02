import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

/** A script for a test page: the harness, or another one beside it. */
export async function buildHarness(script = './harness.ts') {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL(script, import.meta.url))],
    bundle: true,
    format: 'iife',
    target: 'es2020',
    write: false,
  });
  if (!outputFiles[0]) throw new Error('Missing compiled harness');
  return outputFiles[0].text;
}
