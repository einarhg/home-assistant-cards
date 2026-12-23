// The example home for unit tests, and changed copies of it.
import { readSettings, sayProblems } from '../config/load.mts';
import type { Settings } from '../config/load.mts';
import { devicesOf, readHome } from '../src/home/home.ts';
import type { Home, Kind } from '../src/home/home.ts';

const settings = readSettings('example') as Settings;

export function exampleHome(change?: (settings: Settings) => void) {
  const copy = structuredClone(settings);
  change?.(copy);
  const { home, problems } = readHome(copy);
  if (!home) throw new Error(sayProblems(problems));
  return home;
}
/** The first device of a kind. */
export function device<K extends Kind>(home: Home, kind: K) {
  const [first] = devicesOf(home, kind);
  if (!first) throw new Error(`The example has no ${kind}`);
  return first;
}
