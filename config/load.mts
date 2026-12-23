// Reads and writes the settings of a home that is kept in a folder: config/example and config/studio for tests and as
// examples, config/local for your own copy (ignored by git). The cards themselves read them from Home Assistant.
//
// A folder has settings.json, and the drawings beside it: <floor>.svg for a floor and films.svg for the film menu. In
// Home Assistant the drawings are texts inside the settings (`artwork`); apart they are easier to work on.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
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

/** The parts that may have a drawing, with their file. */
function drawings(settings: unknown): [part: Record<string, unknown>, file: string][] {
  if (!isRecord(settings)) return [];
  const { plan, films } = settings;
  const floors = isRecord(plan) && Array.isArray(plan.floors) ? plan.floors.filter(isRecord) : [];
  return [...floors.map((floor): [Record<string, unknown>, string] => [floor, `${String(floor.id)}.svg`]),
    ...(isRecord(films) ? [[films, 'films.svg'] as [Record<string, unknown>, string]] : [])];
}

/** One document, as Home Assistant has it. It isn't checked yet. */
export function readSettings(name: string): unknown {
  const folder = folderOf(name);
  const settings: unknown = JSON.parse(readFileSync(folder + 'settings.json', 'utf8'));
  for (const [part, file] of drawings(settings)) if (existsSync(folder + file)) part.artwork = readFileSync(folder + file, 'utf8').trim();
  return settings;
}

/** Puts settings from Home Assistant into a folder. */
export function writeSettings(name: string, settings: unknown) {
  const folder = folderOf(name);
  const copy: unknown = structuredClone(settings);
  for (const [part, file] of drawings(copy)) {
    if (typeof part.artwork === 'string') writeFileSync(folder + file, part.artwork.trim() + '\n');
    else rmSync(folder + file, { force: true });
    delete part.artwork;
  }
  writeFileSync(folder + 'settings.json', print(copy) + '\n');
}

export const sayProblems = (problems: Problem[]) => problems.map(({ path, message }) => `  ${path || 'settings'}: ${message}`).join('\n');

/** The home of a folder. Throws with everything that is wrong. */
export function loadHome(name: string, surroundings?: Surroundings) {
  const { home, problems, missing } = readHome(readSettings(name), surroundings);
  if (!home || missing.length) throw new Error(`The settings of ${name} have mistakes:\n${sayProblems([...problems, ...missing])}`);
  return home;
}
