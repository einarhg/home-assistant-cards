// Two people changed the settings at the same time. What each of them changed goes together, and only what both changed differently has to
// be decided. The same comparison says what somebody is about to save.

import { isRecord } from '../../home/rules.ts';

/** One place in the settings where two versions differ. `undefined`: it isn't there. */
export interface Difference { path: string; before: unknown; after: unknown }
export interface Conflict { path: string; mine: unknown; theirs: unknown }

type Fields = Record<string, unknown>;
/** Two parts of settings that say the same. */
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const keysOf = (...all: Fields[]) => [...new Set(all.flatMap((one) => Object.keys(one)))];

/** A list whose items have IDs, such as the devices, by those. Any other list counts as one value. */
function byId(value: unknown): Fields | undefined {
  if (!Array.isArray(value) || !value.length || !value.every((item) => isRecord(item) && typeof item.id === 'string')) return undefined;
  const items = Object.fromEntries((value as { id: string }[]).map((item) => [item.id, item]));
  return Object.keys(items).length === value.length ? items : undefined;
}
/** What is inside a value and can differ on its own, and whether it is a list. */
function inside(values: readonly unknown[]): { parts: Fields[]; list: boolean } | undefined {
  const there = values.filter((value) => value !== undefined);
  if (!there.length) return undefined;
  if (there.every(isRecord)) return { parts: values.map((value) => (isRecord(value) ? value : {})), list: false };
  const lists = there.map(byId);
  return lists.every((one) => one) ? { parts: values.map((value) => byId(value) ?? {}), list: true } : undefined;
}
const join = (path: string, key: string) => (path ? `${path}.${key}` : key);

export function differences(before: unknown, after: unknown, path = ''): Difference[] {
  if (same(before, after)) return [];
  const both = before !== undefined && after !== undefined ? inside([before, after]) : undefined;
  if (!both) {
    // Of a list with as many items as before, such as a room's lamps, only the ones that are different. Another order is one change.
    const [old, now] = [before, after];
    const items = (list: unknown[]) => list.map((item) => JSON.stringify(item)).sort();
    const alike = Array.isArray(old) && Array.isArray(now) && old.length === now.length && !same(items(old), items(now))
      && old.every((item) => isRecord(item) || typeof item === 'string');
    return alike ? old.flatMap((item, i) => differences(item, now[i], `${path}[${i}]`)) : [{ path, before, after }];
  }
  const [old, now] = both.parts as [Fields, Fields];
  const found = keysOf(old, now).flatMap((key) => differences(old[key], now[key], join(path, key)));
  return found.length ? found : [{ path, before, after }]; // only their order is another one
}

/** What came out of `base` twice, in one. Where both changed the same, `prefer` decides, and it is among the conflicts. */
export function merge(base: unknown, mine: unknown, theirs: unknown, prefer: 'mine' | 'theirs' = 'mine') {
  const conflicts: Conflict[] = [];
  const both = (base: unknown, mine: unknown, theirs: unknown, path: string): unknown => {
    if (same(mine, theirs) || same(theirs, base)) return mine;
    if (same(mine, base)) return theirs;
    const all = mine === undefined || theirs === undefined ? undefined : inside([base, mine, theirs]);
    if (!all) {
      conflicts.push({ path, mine, theirs });
      return prefer === 'mine' ? mine : theirs;
    }
    const [from, own, other] = all.parts as [Fields, Fields, Fields];
    const merged = Object.fromEntries(keysOf(own, other).map((key) => [key, both(from[key], own[key], other[key], join(path, key))])
      .filter(([, value]) => value !== undefined));
    return all.list ? Object.values(merged) : merged;
  };
  return { settings: both(base, mine, theirs, ''), conflicts };
}

/** A value in a few words, for a list of changes. */
export function brief(value: unknown) {
  const text = typeof value === 'string' ? value : JSON.stringify(value) ?? '–';
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
}
