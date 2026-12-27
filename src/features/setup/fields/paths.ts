// A place in the settings by its path, like "rooms/living/light" or "devices/2/entity": what is there, which rule it has, what it is
// called, and the settings with something else in it.

import { isRecord } from '../../../home/rules.ts';
import type { Rule } from '../../../home/rules.ts';
import { settings as rules } from '../../../home/settings.ts';
import type { Settings } from '../../../home/settings.ts';
import type { Label, Labels } from './label.ts';
import { SETTINGS } from './plan-labels.ts';

export const stepsOf = (path: string) => path.split('/').filter(Boolean);
/** The path of a place as the rules write it: `devices[2].entity`. */
export const pathOf = (place: string) => place.replace(/\[(\d+)\]/g, '/$1').replace(/\./g, '/');

/** The item of a list by its number, or by what tells the items apart (merge.ts). */
const itemOf = (list: readonly unknown[], step: string) =>
  (/^\d+$/.test(step) ? list[Number(step)] : list.find((item) => isRecord(item) && (item.id === step || item.run === step)));
const into = (value: unknown, step: string) => (Array.isArray(value) ? itemOf(value, step) : isRecord(value) ? value[step] : undefined);
export const valueAt = (root: unknown, path: string) => stepsOf(path).reduce(into, root);

/** The settings with `value` in this place, or with nothing there. What was there before stays as it is, so it can be compared. */
export function withValue<T>(root: T, path: string, value: unknown): T {
  const put = (now: unknown, [step, ...rest]: string[]): unknown => {
    if (step === undefined) return value;
    if (Array.isArray(now) || now === undefined && /^\d+$/.test(step)) {
      const list = Array.isArray(now) ? [...now as unknown[]] : [], n = Number(step), item = put(list[n], rest);
      if (item === undefined) list.splice(n, 1);
      else list[n] = item;
      return list;
    }
    const { [step]: before, ...others } = isRecord(now) ? now : {};
    const item = put(before, rest);
    // A place that was there keeps it among the others: their order is on the screen.
    if (isRecord(now) && step in now && item !== undefined) return { ...now, [step]: item };
    return item === undefined ? others : { ...others, [step]: item };
  };
  return put(root, stepsOf(path)) as T;
}

/** The settings without one item of a list, and without the list when that was all of it and a home may do without. */
export function withoutItem(root: Settings, path: string): Settings {
  const next = withValue(root, path, undefined), list = stepsOf(path).slice(0, -1).join('/'), { rule, value } = knownAt(next, list) ?? {};
  return Array.isArray(value) && !value.length && rule?.optional ? withValue(next, list, undefined) : next;
}

interface Known { rule: Rule<unknown>; label: Label | undefined; labels: Labels | undefined; value: unknown }
const top: Omit<Known, 'value'> = { rule: rules, label: undefined, labels: SETTINGS };

/** One step further into the settings. Nothing where the rules know no such place. */
function further({ rule: { sort }, label, labels, value }: Known, step: string): Known | undefined {
  const next = into(value, step);
  if (sort.is === 'fields') {
    const rule = Object.prototype.hasOwnProperty.call(sort.fields, step) ? sort.fields[step] : undefined, own = labels?.[step];
    return rule && { rule, label: own, labels: own?.inside, value: next };
  }
  if (sort.is !== 'list' && sort.is !== 'names') return undefined;
  const { item } = sort;
  if (item.sort.is !== 'variants') return { rule: item, label, labels, value: next };
  // Which rule an item has depends on its kind.
  const kind = isRecord(next) ? String(next[item.sort.key]) : '', rule = item.sort.shapes[kind];
  return rule && { rule, label, labels: label?.kinds?.[kind], value: next };
}

/** What is known of each place on the way to this one, itself the last. */
export function wayTo(root: unknown, path: string): Known[] {
  let at: Known | undefined = { ...top, value: root };
  const way = [at];
  for (const step of stepsOf(path)) {
    at = further(at, step);
    if (!at) break;
    way.push(at);
  }
  return way;
}
export function knownAt(root: Settings, path: string) {
  const way = wayTo(root, path);
  return way.length === stepsOf(path).length + 1 ? way[way.length - 1] : undefined;
}
/** The fields of a part of the settings, with the rule and the label of each. */
export function fieldsAt(root: Settings, path: string) {
  const { rule, labels } = knownAt(root, path) ?? {};
  if (rule?.sort.is !== 'fields' || !labels) return [];
  const { fields } = rule.sort;
  return Object.entries(labels).map(([key, label]) => ({ key, at: `${path}/${key}`, label, rule: fields[key]! }));
}
