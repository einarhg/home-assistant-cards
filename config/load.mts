// Reads and writes the settings of a home that is kept in a folder: config/example and config/studio for tests and as
// examples, config/local for your own copy (ignored by git). The cards themselves read them from Home Assistant.
//
// A folder has settings.json, and beside it the drawings, <floor>.svg for a floor and films.svg for the film menu, and the
// home's private device modules, modules/<id>.js. In Home Assistant they are texts inside the settings (`artwork` and `modules`);
// apart they are easier to work on.
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isUntouched, requestedModules } from './generated.mts';
import { readHome } from '../src/home/home.ts';
import type { Surroundings } from '../src/home/home.ts';
import { print } from '../src/home/print.ts';
import { isRecord } from '../src/home/rules.ts';
import type { Problem } from '../src/home/rules.ts';

export type { Settings } from '../src/home/settings.ts';

export function folderOf(name: string) {
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(name)) throw new Error('A home\'s folder name has letters, digits, - and _ only');
  return fileURLToPath(new URL(`./${name}/`, import.meta.url));
}
export const hasHome = (name: string) => existsSync(folderOf(name) + 'settings.json');
/** The home that scripts work on: CARDS_HOME, else your own, else the example. */
export const selected = process.env.CARDS_HOME || (hasHome('local') ? 'local' : 'example');

// Older folders keep the menu in films.svg. A floor called films needs a separate file.
function floorFile(id: unknown) {
  if (typeof id !== 'string' || !/^[a-z][a-z0-9_-]*$/.test(id)) throw new Error('Invalid floor ID');
  return id === 'films' || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(id) ? 'floor.' + id + '.svg' : id + '.svg';
}

/** The parts that may have a drawing, with their file. */
function drawings(settings: unknown): [part: Record<string, unknown>, file: string][] {
  if (!isRecord(settings)) return [];
  const { plan, films } = settings;
  const floors = isRecord(plan) && Array.isArray(plan.floors) ? plan.floors.filter(isRecord) : [];
  return [...floors.map((floor): [Record<string, unknown>, string] => [floor, floorFile(floor.id)]),
    ...(isRecord(films) ? [[films, 'films.svg'] as [Record<string, unknown>, string]] : [])];
}

const MODULE = /^([a-z][a-z0-9_-]*)\.js$/;
/** The IDs of the device modules in a folder, each a file. */
function modulesIn(folder: string) {
  const files = existsSync(folder + 'modules') ? readdirSync(folder + 'modules') : [];
  return files.flatMap((file) => MODULE.exec(file)?.[1] ?? []);
}

/** One document, as Home Assistant has it. It isn't checked yet. */
export function readSettings(name: string): unknown {
  const folder = folderOf(name);
  const settings: unknown = JSON.parse(readFileSync(folder + 'settings.json', 'utf8'));
  for (const [part, file] of drawings(settings)) {
    const legacy = file === 'floor.films.svg' && isRecord(settings) && !settings.films && !existsSync(folder + file);
    const path = folder + (legacy ? 'films.svg' : file);
    if (existsSync(path)) part.artwork = readFileSync(path, 'utf8').trim();
  }
  const needed = requestedModules(settings);
  const modules = modulesIn(folder).flatMap((id) => {
    const code = readFileSync(`${folder}modules/${id}.js`, 'utf8').trim();
    return needed.has(id) || !isUntouched(code) ? [[id, code]] : [];
  });
  if (isRecord(settings) && modules.length) settings.modules = Object.fromEntries(modules);
  return settings;
}

/** Prepare all destinations before changing any file. Empty entries remove a previous drawing or module. */
function filesFor(folder: string, settings: unknown) {
  const copy = structuredClone(settings);
  if (!isRecord(copy)) throw new Error('Expected settings');
  const files = new Map<string, string | undefined>();
  for (const [part, file] of drawings(copy)) {
    if (files.has(file)) throw new Error('Duplicate drawing ' + file);
    if (part.artwork !== undefined && typeof part.artwork !== 'string') throw new Error('Invalid artwork ' + file);
    files.set(file, typeof part.artwork === 'string' ? part.artwork.trim() + '\n' : undefined);
    delete part.artwork;
  }
  if (files.has('floor.films.svg') && !files.has('films.svg')) files.set('films.svg', undefined);
  const modules = copy.modules ?? {};
  if (!isRecord(modules)) throw new Error('Expected device modules');
  for (const [id, code] of Object.entries(modules)) {
    const name = id + '.js';
    if (!MODULE.test(name) || typeof code !== 'string') throw new Error("modules." + id + " can't be a file");
    files.set('modules/' + name, code.trim() + '\n');
  }
  for (const id of modulesIn(folder)) if (!Object.prototype.hasOwnProperty.call(modules, id)) files.set('modules/' + id + '.js', undefined);
  delete copy.modules;
  files.set('settings.json', print(copy) + '\n');
  return files;
}

/** Stage the new set on the same volume. A failed replacement restores the old files in reverse order. */
export function writeSettings(name: string, settings: unknown) {
  const folder = folderOf(name);
  const files = filesFor(folder, settings);
  mkdirSync(folder, { recursive: true });
  const stage = mkdtempSync(folder + '.pull-') + '/';
  const undo: (() => void)[] = [];
  let clean = true;
  try {
    let i = 0;
    for (const [file, text] of files) {
      if (text !== undefined) writeFileSync(stage + 'new' + i, text);
      const path = folder + file;
      if (existsSync(path) && !lstatSync(path).isFile()) throw new Error('Expected a regular file: ' + file);
      i++;
    }
    if ([...files.keys()].some((file) => file.startsWith('modules/'))) {
      const dir = folder + 'modules';
      if (existsSync(dir) && !lstatSync(dir).isDirectory()) throw new Error('Expected a modules directory');
      mkdirSync(dir, { recursive: true });
    }
    i = 0;
    for (const [file, text] of files) {
      const path = folder + file, backup = stage + 'old' + i;
      if (existsSync(path)) {
        renameSync(path, backup);
        undo.push(() => renameSync(backup, path));
      }
      if (text !== undefined) {
        renameSync(stage + 'new' + i, path);
        undo.push(() => rmSync(path));
      }
      i++;
    }
  } catch (error) {
    clean = false;
    for (const restore of undo.reverse()) restore();
    clean = true;
    throw error;
  } finally {
    if (clean) rmSync(stage, { recursive: true, force: true });
  }
}

export const sayProblems = (problems: Problem[]) => problems.map(({ path, message }) => `  ${path || 'settings'}: ${message}`).join('\n');

/** The home of a folder. Throws with everything that is wrong. */
export function loadHome(name: string, surroundings?: Surroundings) {
  const { home, problems, missing } = readHome(readSettings(name), surroundings);
  if (!home || missing.length) throw new Error(`The settings of ${name} have mistakes:\n${sayProblems([...problems, ...missing])}`);
  return home;
}
