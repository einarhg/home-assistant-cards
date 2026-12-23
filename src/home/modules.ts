// Private device modules of the home (docs/devices.md). Their code is in the settings, under the ID that a device asks for.
// What a module is made from, and what happens when it fails, is in devices/registry.ts.

import { isRecord } from './rules.ts';

export interface PrivateModule {
  readonly id: string;
  /** What its code exports: says what the module does differently from what it is given. */
  readonly make?: (given: object) => unknown;
  /** Why it isn't used. */
  trouble?: string;
}
export type PrivateModules = ReadonlyMap<string, PrivateModule>;

let own: PrivateModules = new Map();
let tell = () => {};

/** Code as an address, so it needs no file. The name is what the browser calls it in its messages. */
const addressOf = (id: string, code: string) => `data:text/javascript;charset=utf-8,${encodeURIComponent(`${code}\n//# sourceURL=home-cards/${id}.js`)}`;

async function load(id: string, code: string): Promise<PrivateModule> {
  try {
    const { default: make } = await import(addressOf(id, code)) as { default?: unknown };
    if (typeof make !== 'function') throw new Error('its `export default` is no function');
    return { id, make: make as (given: object) => unknown };
  } catch (error) {
    return { id, trouble: wordsOf(error) };
  }
}
const wordsOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Reads the modules of some settings. One whose code doesn't run says why in `trouble`. Nothing uses them yet. */
export async function loadModules(codes: unknown): Promise<PrivateModules> {
  const all = Object.entries(isRecord(codes) ? codes : {});
  return new Map(await Promise.all(all.map(async ([id, code]) => [id, await load(id, String(code))] as const)));
}

const report = ({ id, trouble }: PrivateModule) => console.error(`Device module "${id}" isn't used: ${trouble}`);

/** From now on these are the home's private modules. */
export function useModules(modules: PrivateModules) {
  own = modules;
  for (const module of own.values()) if (module.trouble) report(module);
}
export const privateModule = (id: string) => own.get(id);

/** Stops using a module that failed, until the settings change. */
export function giveUp(module: PrivateModule, error: unknown) {
  if (module.trouble) return;
  module.trouble = wordsOf(error);
  report(module);
  // Cards may be drawing right now.
  if (own.get(module.id) === module) queueMicrotask(() => tell());
}
/** Calls `listener` when a module failed: what is on the screen may be half its work. */
export function onFailure(listener: () => void) {
  tell = listener;
}
