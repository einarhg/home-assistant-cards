import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

export async function buildHarness() {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('./harness.ts', import.meta.url))],
    bundle: true,
    format: 'iife',
    target: 'es2020',
    write: false,
  });
  return outputFiles[0].text;
}
