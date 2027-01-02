// Finds the module a device asks for in its settings: a private one of the home first, then the project's, else the general one.
// A private module only says what it does differently. One that fails is put aside, and the device works as without it.

import { attrOf, isMissing, numberOf, silentFor, stateObj, stateOf } from '../core/ha.ts';
import { listFrom } from '../core/media.ts';
import { clamp } from '../core/num.ts';
import { powerText, wattsOf } from '../core/power.ts';
import { cap, humanize } from '../core/text.ts';
import { giveUp, privateModule } from '../home/modules.ts';
import type { PrivateModule } from '../home/modules.ts';
import { isRecord } from '../home/rules.ts';

/** What a private module is given. Homes rely on these names: add to them, but never rename, change or remove one. */
export const HELPERS = { attrOf, cap, clamp, humanize, isMissing, numberOf, powerText, silentFor, stateObj, stateOf, wattsOf };

/** `base`: the project's module with the same ID, else the general one. Players have no general one. */
export type Given<M> = typeof HELPERS & { base: M };
/** What the code of a private module exports. */
export type MakeModule<M> = (given: Given<M>) => Partial<M>;

/** What answers with a list of things to play, by the kind of module. */
const LISTS: Readonly<Record<string, readonly string[]>> = { player: ['open', 'recent', 'search'], film: ['shelf'] };

type Answers = Record<string, unknown>;
const formOf = (value: unknown) => (Array.isArray(value) ? 'a list' : value === null || value === undefined ? 'nothing' : typeof value);

/** What is wrong with an answer, going by what the base says to the same question. These may always say nothing: a call, a track, a map. */
function wrongWith(name: string, answer: unknown, like: unknown) {
  if (['call', 'track', 'layout', 'has'].includes(name) && [answer, like].some((value) => formOf(value) === 'nothing')) return undefined;
  if (formOf(answer) !== formOf(like)) return `${name}() gives ${formOf(answer)}, expected ${formOf(like)}`;
  if (name !== 'read' || !isRecord(answer) || !isRecord(like)) return undefined;
  const field = Object.keys(like).find((key) => like[key] !== undefined && answer[key] === undefined);
  if (field) return `read() leaves out "${field}"`;
  // The cards go through a list, so nothing else can stand in for one.
  const list = Object.keys(like).find((key) => Array.isArray(like[key]) && !Array.isArray(answer[key]));
  return list && `read() gives ${formOf(answer[list])} as "${list}", expected a list`;
}

/** The home's private module, on top of its base. When it fails, the base answers, and from then on it is no longer used. */
function build<M extends object>(own: PrivateModule, base: M | undefined, kind: string): M {
  const made = own.make!({ ...HELPERS, base });
  if (!isRecord(made)) throw new Error(`it gives ${formOf(made)}, expected a module`);
  const answers: Answers = { ...base, ...made, id: own.id };
  if (!base) {
    const missing = ['speakers', 'open', 'recent', 'search', 'play', 'move'].find(key => typeof answers[key] !== 'function');
    if (missing) throw new Error(missing + ' must be a function');
  }
  if ((!base || 'folders' in made) && (!Array.isArray(answers.folders) || !answers.folders.length || answers.folders.some(f => !isRecord(f) || !f.id)))
    throw new Error('expected library folders');
  for (const [name, answer] of Object.entries(made)) {
    if (typeof answer !== 'function') {
      if (typeof (base as Answers | undefined)?.[name] === 'function') throw new Error(name + ' must be a function');
      continue;
    }
    const general = (base as Answers | undefined)?.[name];
    answers[name] = (...args: unknown[]) => {
      const usual = (given = args) => (typeof general === 'function' ? general(...given) as unknown : undefined);
      try {
        const said: unknown = answer.apply(made, args);
        // An answer that Home Assistant still has to give. Asking the base too would ask it twice. Only a wrong one puts the module aside: a
        // request that fails may work the next time.
        if (LISTS[kind]?.includes(name)) {
          return Promise.resolve(said).then((items) => {
            try { return listFrom(name, items); } catch (error) {
              giveUp(own, error);
              throw error;
            }
          });
        }
        if (said instanceof Promise) {
          void said.catch(() => {});
          throw new Error(name + ' must be synchronous');
        }
        if (['call', 'play', 'move'].includes(name) && said !== undefined &&
          (!Array.isArray(said) || said.length !== 3 || ![said[0], said[1]].every(v => typeof v === 'string' && v) || !isRecord(said[2])))
          throw new Error(name + ' returned an invalid service call');
        if (name === 'buttons' && Array.isArray(said) && said.some(b => !isRecord(b) || !b.id)) throw new Error('invalid button');
        if (name === 'speakers' && (!Array.isArray(said) || said.some(s => typeof s !== 'string'))) throw new Error('invalid speakers');
        // A device that isn't there: what a state always has, whatever this one says now.
        const wrong = typeof general === 'function' && wrongWith(name, said, usual(name === 'read' ? [undefined, ...args.slice(1)] : args));
        if (wrong) throw new Error(wrong);
        return said;
      } catch (error) {
        giveUp(own, error);
        // Never another command in the place of the one that failed.
        if (name === 'call') return undefined;
        if (name === 'speakers') return [];
        if (typeof general !== 'function' || ['play', 'move'].includes(name)) throw error;
        return usual();
      }
    };
  }
  return answers as M;
}

export function moduleFinder<M extends { id: string }, G extends M | undefined>(kind: string, modules: readonly M[], general: G) {
  const built = new WeakMap<PrivateModule, M>();
  /** What was asked for and is nowhere. Each is named once for a page: cards ask on every update. */
  const nowhere = new Set<string>();
  return (device: { module?: string | undefined } | undefined): M | G => {
    const id = device?.module;
    if (!id) return general;
    const known = modules.find((module) => module.id === id) ?? (general?.id === id ? general : undefined);
    const own = privateModule(device, id);
    const parent = own?.base && modules.find(m => m.id === own.base);
    if (own?.base && !parent) giveUp(own, new Error('unknown base ' + own.base));
    const base = parent || known || general;
    if (own?.kind && own.kind !== kind) return known ?? general;
    if (own && !own.trouble) {
      try {
        const module = built.get(own) ?? build<M>(own, base, kind);
        built.set(own, module);
        return module;
      } catch (error) {
        giveUp(own, error);
      }
    }
    if (!own && !known && !nowhere.has(id)) {
      nowhere.add(id);
      console.warn(`There is no ${kind} module "${id}": using the basics`);
    }
    return base;
  };
}
