// Private device modules of the home (docs/devices.md). Their code is in the settings, under the ID that a device asks for.
// What a module is made from, and what happens when it fails, is in devices/registry.ts.

import { isRecord } from './rules.ts';

export interface PrivateModule {
  readonly id: string;
  readonly base?: string;
  readonly kind?: string;
  /** What its code exports: says what the module does differently from what it is given. */
  readonly make?: (given: object) => unknown;
  /** Why it isn't used. */
  trouble?: string;
  failed?: () => void;
}
export type PrivateModules = ReadonlyMap<string, PrivateModule>;

// A symbol follows device and film setup spreads without entering JSON settings or service data.
const registry = Symbol('private modules');
type Bound = { [registry]: PrivateModules };
function registryOf(owner: object | undefined) {
  return owner && registry in owner ? (owner as Bound)[registry] : undefined;
}
export function moduleScope(owner: object) {
  const modules = registryOf(owner);
  return modules ? { [registry]: modules } : {};
}
export function privateModule(owner: object | undefined, id: string) {
  return registryOf(owner)?.get(id);
}

/** Code as an address, so it needs no file. The name is what the browser calls it in its messages. */
const addressOf = (id: string, code: string) => `data:text/javascript;charset=utf-8,${encodeURIComponent(`${code}\n//# sourceURL=home-cards/${id}.js`)}`;

async function boundedImport(id: string, code: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      import(addressOf(id, code)) as Promise<{ default?: unknown }>,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('module load timed out')), 5000); }),
    ]);
  } finally { clearTimeout(timer); }
}

// Let the browser parse the whole module, stopping before its first statement. No factory or top-level initializer runs.
export async function syntaxIssue(settings: unknown) {
  if (!isRecord(settings) || !isRecord(settings.modules)) return;
  for (const [id, code] of Object.entries(settings.modules)) {
    try { await boundedImport(id, 'throw null;\n' + String(code)); }
    catch (error) { if (error !== null) return { id, trouble: wordsOf(error) }; }
  }
  return undefined;
}

export async function modulesFor(settings: unknown) {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('disable_home_modules')) return new Map<string, PrivateModule>();
  const loaded = await loadModules(activeModules(settings));
  const home = isRecord(settings) && isRecord(settings.home) ? settings.home : {};
  const adapters: unknown[] = Array.isArray(home.adapters) ? home.adapters : [];
  const result = new Map(loaded);
  for (const item of adapters) {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.kind !== 'string') continue;
    const own = loaded.get(item.id);
    if (own) result.set(item.id, { ...own, kind: item.kind, ...(typeof item.base === 'string' && { base: item.base }) });
  }
  return result;
}

export function activeModules(settings: unknown) {
  if (!isRecord(settings) || !isRecord(settings.modules)) return {};
  const devices: unknown[] = Array.isArray(settings.devices) ? settings.devices : [];
  const ids = new Set([...devices, settings.films].filter(isRecord).map(item => item.module));
  return Object.fromEntries(Object.entries(settings.modules).filter(([id]) => ids.has(id)));
}

async function load(id: string, code: string): Promise<PrivateModule> {
  try {
    const { default: make } = await boundedImport(id, code);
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

function attach(home: { devices: object[] }, modules: PrivateModules) {
  for (const owner of [home, ...home.devices]) Object.assign(owner, { [registry]: modules });
}

/** Bind only freshly resolved objects. A different configuration can use the same module IDs. */
export function bindModules(home: { devices: object[] }, modules: PrivateModules, failed?: () => void) {
  if (!modules.size) return;
  attach(home, modules);
  for (const module of modules.values()) {
    if (failed) module.failed = failed;
    if (module.trouble) report(module);
  }
}

/** Gives a home that is only a draft the modules that run in another. Code that isn't saved yet doesn't run. */
export function shareModules<H extends { devices: object[] }>(from: object | undefined, draft: H): H {
  const modules = registryOf(from);
  if (modules) attach(draft, modules);
  return draft;
}

/** Stops using a module that failed, until the settings change. */
export function giveUp(module: PrivateModule, error: unknown) {
  if (module.trouble) return;
  module.trouble = wordsOf(error);
  report(module);
  // Cards may be drawing right now.
  if (module.failed) queueMicrotask(module.failed);
}
