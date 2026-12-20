import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

interface File {
  file: string;
  path: string;
  url: string;
}

/** Write beside the destination so an interrupted copy never publishes a partial module. */
function replaceFile(path: string, bytes: Buffer) {
  mkdirSync(dirname(path), { recursive: true });
  const staged = path + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(staged, bytes, { flag: 'wx' });
    if (!readFileSync(staged).equals(bytes)) throw new Error('Incomplete write to ' + path);
    renameSync(staged, path);
  } finally {
    if (existsSync(staged)) rmSync(staged);
  }
}

/** In preview mode we only compare bytes. A real deployment verifies even unchanged files. */
export async function publishFiles(
  www: string, chunks: File[], cards: File[],
  readServed?: (url: string) => Promise<Buffer>,
) {
  const changed: string[] = [];
  for (const file of [...chunks, ...cards]) {
    const bytes = readFileSync(file.path);
    const live = join(www, file.file);
    if (!existsSync(live) || !readFileSync(live).equals(bytes)) {
      changed.push(file.file);
      if (readServed) replaceFile(live, bytes);
    }
    // Verify every chunk before replacing any entry point, and every entry
    // before the caller updates HA's resource URLs.
    if (readServed && !(await readServed(file.url)).equals(bytes))
      throw new Error(file.url + ' does not serve the built file');
  }
  return changed;
}
