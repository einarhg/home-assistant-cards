import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Puts files into Home Assistant's www folder, and makes sure they are served.

export interface File {
  /** Its place in www/cards. */
  file: string;
  /** The built file. */
  path: string;
  /** Its address, with its version. */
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

/** Without `readServed` it only says what differs. With it, every file is checked after copying, also an unchanged one. */
export async function publishFiles(www: string, files: File[], readServed?: (url: string) => Promise<Buffer>) {
  const changed: string[] = [];
  for (const file of files) {
    const bytes = readFileSync(file.path);
    const live = join(www, file.file);
    if (!existsSync(live) || !readFileSync(live).equals(bytes)) {
      changed.push(file.file);
      if (readServed) replaceFile(live, bytes);
    }
    // The caller gives Home Assistant the new address only when the file is there.
    if (readServed && !(await readServed(file.url)).equals(bytes)) throw new Error(file.url + ' does not serve the built file');
  }
  return changed;
}
