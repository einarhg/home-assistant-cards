// Where something is in the settings, without the names that somebody made up: "rooms.office.clmate" is "rooms[2][1]", the second field of the third
// room. An LLM that can read the settings finds it, and nobody reads anything in the request.

import { saidPlainly, say } from '../../core/say.ts';
import type { Problem, Rule } from '../../home/rules.ts';
import { isRecord } from '../../home/rules.ts';
import { settings as root } from '../../home/settings.ts';

type Any = Rule<unknown>;
const has = (one: object, key: string) => Object.prototype.hasOwnProperty.call(one, key);
/** Its rule, or that of the shape that this value has. */
function ruleFor(rule: Any | undefined, value: unknown): Any | undefined {
  if (rule?.sort.is !== 'variants') return rule;
  const kind = isRecord(value) ? value[rule.sort.key] : undefined;
  return typeof kind === 'string' && has(rule.sort.shapes, kind) ? rule.sort.shapes[kind] : undefined;
}
const startsWith = (rest: string, key: string) => rest === key || (rest.startsWith(key) && /^[.[]/.test(rest.slice(key.length)));

function walk(rest: string, value: unknown, given: Any | undefined): string | undefined {
  if (!rest) return '';
  const rule = ruleFor(given, value), at = /^\[(\d+)\]/.exec(rest);
  if (at) {
    const item: unknown = Array.isArray(value) ? value[Number(at[1])] : undefined;
    const inside = walk(rest.slice(at[0].length), item, rule?.sort.is === 'list' ? rule.sort.item : undefined);
    return inside === undefined ? undefined : at[0] + inside;
  }
  const name = rest.replace(/^\./, ''), fields = rule?.sort.is === 'fields' ? rule.sort.fields : {}, own = isRecord(value) ? Object.keys(value) : [];
  // A name may have dots in it, and then the longest is the right one.
  const key = [...new Set([...own, ...Object.keys(fields), ...(given?.sort.is === 'variants' ? [given.sort.key] : [])])]
    .filter((one) => startsWith(name, one)).sort((a, b) => b.length - a.length)[0];
  if (key === undefined) return undefined;
  const isKnown = has(fields, key) || (given?.sort.is === 'variants' && key === given.sort.key);
  const next = isKnown ? fields[key] : rule?.sort.is === 'names' ? rule.sort.item : undefined;
  const inside = walk(name.slice(key.length), isRecord(value) ? value[key] : undefined, next);
  return inside === undefined ? undefined : (isKnown ? `.${key}` : `[${own.indexOf(key)}]`) + inside;
}

/** '' when it can't be said without them. A mistake in a name itself has words before the path. */
export function plainPath(path: string, settings: unknown) {
  for (let from = 0; ; ) {
    const found = walk(path.slice(from), settings, root);
    if (found) return found.replace(/^\./, '');
    const next = path.indexOf(' ', from);
    if (next < 0) return '';
    from = next + 1;
  }
}

/** A mistake by its place and its name, which docs/settings.md has a remedy for. What stands there isn't said: whoever mends it can read it. */
export const problemLine = ({ path, code }: Pick<Problem, 'path' | 'code'>, settings: unknown) =>
  `${plainPath(path, settings) || saidPlainly(() => say('settings'))} [${code}]`;
