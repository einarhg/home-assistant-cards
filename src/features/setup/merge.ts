// Two people changed the settings at the same time. What each of them changed goes together, and only what both changed differently has to
// be decided. The same comparison says what somebody is about to save.

import { isOrdered } from '../../home/order.ts';
import { isRecord } from '../../home/rules.ts';

/** One place in the settings where two versions differ. `undefined`: it isn't there. `steps`: the parts of its path, which may have dots in them. */
export interface Difference { order?: boolean; path: string; steps: readonly string[]; before: unknown; after: unknown }
export interface Conflict { path: string; mine: unknown; theirs: unknown }

type Fields = Record<string, unknown>;
/** Two parts of settings that say the same. */
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const keysOf = (...all: Fields[]) => [...new Set(all.flatMap((one) => Object.keys(one)))];

/** What tells the items of a list apart: the ID of a device, or what a button runs. */
const KEYS = ['id', 'run'] as const;
/** The items of a list by one of those. Nothing when two items share it: then nobody can say which is which. */
function byKey(value: unknown, key: string): Fields | undefined {
  if (!Array.isArray(value) || !value.length || !value.every((item) => isRecord(item) && typeof item[key] === 'string')) return undefined;
  const items = Object.fromEntries((value as Record<string, string>[]).map((item) => [item[key], item]));
  return Object.keys(items).length === value.length ? items : undefined;
}
/** What is inside a value and can differ on its own, and whether it is a list. A list whose items can't be told apart counts as one value. */
function inside(values: readonly unknown[]): { parts: Fields[]; list: boolean } | undefined {
  const there = values.filter((value) => value !== undefined);
  if (!there.length) return undefined;
  if (there.every(isRecord)) return { parts: values.map((value) => (isRecord(value) ? value : {})), list: false };
  const key = KEYS.find((key) => there.every((value) => byKey(value, key)));
  return key && { parts: values.map((value) => byKey(value, key) ?? {}), list: true };
}
const join = (path: string, key: string) => (path ? `${path}.${key}` : key);

export function differences(before: unknown, after: unknown, path = '', steps: readonly string[] = []): Difference[] {
  if (same(before, after)) return [];
  const both = before !== undefined && after !== undefined ? inside([before, after]) : undefined;
  if (!both) {
    // Of a list with as many items as before, such as a room's lamps, only the ones that are different. Another order is one change.
    const [old, now] = [before, after];
    const items = (list: unknown[]) => list.map((item) => JSON.stringify(item)).sort();
    const alike = Array.isArray(old) && Array.isArray(now) && old.length === now.length && !same(items(old), items(now))
      && old.every((item) => isRecord(item) || typeof item === 'string');
    return alike ? old.flatMap((item, i) => differences(item, now[i], `${path}[${i}]`, [...steps, String(i)])) : [{ path, steps, before, after }];
  }
  const [old, now] = both.parts as [Fields, Fields];
  const found = keysOf(old, now).flatMap((key) => differences(old[key], now[key], join(path, key), [...steps, key]));
  if (found.length && (both.list || isOrdered(steps))) {
    const shared = (a: Fields, b: Fields) => Object.keys(a).filter(key => Object.prototype.hasOwnProperty.call(b, key));
    const a = shared(old, now), b = shared(now, old);
    if (!same(a, b)) found.push({ path, steps, before: a, after: b, order: true });
  }
  return found.length ? found : [{ path, steps, before, after }]; // only their order is another one
}

/** Reverse just one change, including a keyed item which may have moved. A removed item returns in its old place. */
export function revert<T>(original: T, current: T, change: Difference): T {
  const restore = (before: unknown, after: unknown, [key, ...rest]: readonly string[]): unknown => {
    if (key === undefined && change.order) {
      const data = inside([before, after])!;
      const values = data.parts[1]!;
      const old = (change.before as string[]).slice();
      const out = Object.fromEntries(Object.keys(values).map(k => {
        const id = (change.after as string[]).includes(k) ? old.shift()! : k;
        return [id, values[id]];
      }));
      return data.list ? Object.values(out) : out;
    }
    if (key === undefined) return before;
    const data = inside([before, after]);
    if (!data) {
      if (!Array.isArray(before) || !Array.isArray(after)) return after;
      const out = [...after];
      out[Number(key)] = restore(before[Number(key)], after[Number(key)], rest);
      return out;
    }
    const [old, now] = data.parts as [Fields, Fields];
    const keys = Object.keys(now);
    if (!keys.includes(key)) {
      const own = Object.keys(old), previous = own.slice(0, own.indexOf(key)).reverse().find(k => keys.includes(k));
      keys.splice(previous === undefined ? 0 : keys.indexOf(previous) + 1, 0, key);
    }
    const next = restore(old[key], now[key], rest);
    const out = Object.fromEntries(keys.filter(k => k !== key || next !== undefined).map(k => [k, k === key ? next : now[k]]));
    return data.list ? Object.values(out) : out;
  };
  return restore(original, current, change.steps) as T;
}

/** The items that two people have, in the order of whoever moved some. `clash`: both did, each in another way. */
function inOrder(base: string[], mine: string[], theirs: string[], prefer: 'mine' | 'theirs') {
  const shared = (some: string[], others: string[]) => some.filter((key) => others.includes(key));
  const differ = (one: string[], other: string[]) => !same(shared(one, other), shared(other, one));
  const clash = differ(mine, base) && differ(theirs, base) && differ(mine, theirs);
  const [lead, follow] = (clash ? prefer === 'theirs' : differ(theirs, base)) ? [theirs, mine] : [mine, theirs];
  const keys = [...lead];
  // What only the other one has goes where it stood there.
  follow.forEach((key, i) => { if (!keys.includes(key)) keys.splice(i ? keys.indexOf(follow[i - 1]!) + 1 : 0, 0, key); });
  return { keys, clash };
}

/** What came out of `base` twice, in one. Where both changed the same, `prefer` decides, and it is among the conflicts. */
export function merge(base: unknown, mine: unknown, theirs: unknown, prefer: 'mine' | 'theirs' = 'mine', at = '') {
  const conflicts: Conflict[] = [];
  const both = (base: unknown, mine: unknown, theirs: unknown, path: string, steps: readonly string[]): unknown => {
    if (same(mine, theirs) || same(theirs, base)) return mine;
    if (same(mine, base)) return theirs;
    // Removing the last override also removes its empty language and plural maps.
    // Merge those maps key by key so a different label added remotely survives.
    const words = path === 'texts' || path.startsWith('texts.');
    const all = !words && (mine === undefined || theirs === undefined) ? undefined : inside([base, mine, theirs]);
    if (!all) {
      conflicts.push({ path, mine, theirs });
      return prefer === 'mine' ? mine : theirs;
    }
    const [old, own, other] = all.parts as [Fields, Fields, Fields];
    // The order of a list is on the screen, and so is that of some names (home/order.ts).
    const { keys, clash } = all.list || isOrdered(steps) ? inOrder(Object.keys(old), Object.keys(own), Object.keys(other), prefer)
      : { keys: keysOf(own, other), clash: false };
    if (clash) conflicts.push({ path, mine: Object.keys(own), theirs: Object.keys(other) });
    const merged = Object.fromEntries(keys.map((key) => [key, both(old[key], own[key], other[key], join(path, key), [...steps, key])])
      .filter(([, value]) => value !== undefined));
    if (words && !Object.keys(merged).length) return undefined;
    return all.list ? Object.values(merged) : merged;
  };
  return { settings: both(base, mine, theirs, at, at ? at.split('.') : []), conflicts };
}

/** A value in a few words, for a list of changes. */
export function brief(value: unknown) {
  const text = typeof value === 'string' ? value : JSON.stringify(value) ?? '–';
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
}
