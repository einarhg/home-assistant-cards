// A home with many private modules writes them in config/local/source/, where they can share code. Home Assistant takes each module as
// one text without imports, so modules/<id>.js is made from source/<id>.js, with all that it imports inside it.

import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { folderOf } from '../config/load.mts';
import { isRecord } from '../src/home/rules.ts';

const SOURCE = /^([a-z][a-z0-9_-]*)\.js$/;
const MADE = /^\/\/ @ts-nocheck\n\/\/ Made from source\/[^,\n]+, ([0-9a-f]{12})\. .*\n/;
const plain = (text: string) => text.replace(/\r\n/g, '\n').trim();
const sumOf = (code: string) => createHash('sha256').update(plain(code)).digest('hex').slice(0, 12);

/** Whether a file is as it was made. Git may have changed how its lines end. */
export function isUntouched(file: string) {
  const text = plain(file), [head, sum] = MADE.exec(text) ?? [];
  return !!head && sumOf(text.slice(head.length)) === sum;
}

/** One module as one text. */
async function bundle(folder: string, id: string) {
  const { outputFiles: [file], metafile } = await build({
    absWorkingDir: folder, entryPoints: [`source/${id}.js`], outfile: `modules/${id}.js`,
    bundle: true, format: 'esm', charset: 'utf8', write: false, metafile: true, logLevel: 'silent',
  });
  const names = Object.values(metafile.outputs)[0]!.exports;
  if (names.join() !== 'default') throw new Error(`source/${id}.js has to export its module with \`export default\`, and nothing else`);
  // The same as `export default`, in the words that every version of the cards looks for.
  const code = plain(file!.text).replace(/export \{\s*([\w$]+) as default\s*\};$/, 'export default $1;');
  return `// @ts-nocheck\n// Made from source/${id}.js, ${sumOf(code)}. Change it there: every check and push makes this file again.\n${code}\n`;
}

/** The modules that something in the settings asks for. */
function asked(folder: string) {
  const settings: unknown = existsSync(folder + 'settings.json') ? JSON.parse(readFileSync(folder + 'settings.json', 'utf8')) : {};
  if (!isRecord(settings)) return new Set<unknown>();
  return new Set([...(Array.isArray(settings.devices) ? settings.devices : []), settings.films].filter(isRecord).map(({ module }) => module));
}

/** Makes the modules of a folder that has a source/. Nothing is written unless all of them work. `left`: no device asks for them. */
export async function makeModules(name: string) {
  const folder = folderOf(name);
  const ids = existsSync(folder + 'source') ? readdirSync(folder + 'source').flatMap((file) => SOURCE.exec(file)?.[1] ?? []) : [];
  const used = asked(folder), made = ids.filter((id) => used.has(id)), left = ids.filter((id) => !used.has(id));
  const files = await Promise.all(made.map(async (id) => {
    const path = `${folder}modules/${id}.js`, before = existsSync(path) ? readFileSync(path, 'utf8') : undefined;
    if (before !== undefined && !isUntouched(before)) {
      throw new Error(`modules/${id}.js isn't as source/${id}.js made it: somebody wrote it or changed it, here or in Home Assistant. `
        + `Take what you need of it into source/${id}.js, then delete it`);
    }
    return { path, before, text: await bundle(folder, id) };
  }));
  if (files.length) mkdirSync(folder + 'modules', { recursive: true });
  for (const { path, before, text } of files) if (before !== text) writeFileSync(path, text);
  return { made, left };
}

/** The same, saying what it did. */
export async function sayModules(name: string) {
  const { made, left } = await makeModules(name);
  if (made.length) console.log(`made from source/: ${made.join(', ')}`);
  if (left.length) console.log(`left out, because no device asks for them: ${left.join(', ')}`);
}

const START: Readonly<Record<string, string>> = {
  '.gitignore': 'backups/\npreview/\n.pull-*/\n',
  '.gitattributes': '# Home Assistant has the same files: leave the ends of their lines alone.\n* -text\n',
  'source/shared/settings.js': `/**
 * The number that the settings give a device under this ID, or the usual one.
 * @param {{ parameters?: { id: string, value: number }[] | undefined }} device @param {string} id @param {number} usual
 */
export const numberSet = (device, id, usual) => device.parameters?.find((one) => one.id === id)?.value ?? usual;
`,
  'source/sample.js': `// An example to copy: a bowl on a scale that says when it is empty. It is left out until a device in settings.json has "module": "sample".
import { numberSet } from './shared/settings.js';

/** @type {import('../../../src/devices/other/types.ts').PrivateOtherModule} */
export default ({ base, numberOf }) => ({
  read(hass, bowl, when) {
    const state = base.read(hass, bowl, when), grams = numberOf(hass, bowl.entity);
    if (grams === null) return state;
    return grams < numberSet(bowl, 'empty', 40) ? { ...state, says: 'Empty', tone: 'attention' } : { ...state, says: 'Has food', tone: 'good' };
  },
});
`,
};

/** Starts the folder of a home with many modules. What is there already stays as it is, and a source/ that is in use gets no sample. */
export function startFolder(name: string) {
  const folder = folderOf(name), started = existsSync(folder + 'source');
  const files = Object.keys(START).filter((file) => !existsSync(folder + file) && !(started && file.startsWith('source/')));
  mkdirSync(folder + 'source/shared', { recursive: true });
  for (const file of files) writeFileSync(folder + file, START[file]!);
  return files;
}
