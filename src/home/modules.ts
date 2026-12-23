// Device modules that a home adds itself (docs/devices.md). A file gives a list of modules, each with its kind.

import { isRecord } from './rules.ts';

export interface AnyModule { kind: string; id: string }
const own: AnyModule[] = [];

/** The home's own modules of a kind. They win over the project's with the same ID. */
export const ownModules = (kind: string) => own.filter((module) => module.kind === kind);

const loaded = new Map<string, Promise<void>>();
/** Loads the files once per page. A file that fails is reported in the console, and the basics work without it. */
export async function loadModules(addresses: readonly unknown[], load: (address: string) => Promise<unknown> = (address) => import(address)) {
  await Promise.all(addresses.filter((a): a is string => typeof a === 'string').map((address) => {
    const known = loaded.get(address) ?? Promise.resolve().then(() => load(address)).then((file) => {
      const given = isRecord(file) || typeof file === 'object' && file ? (file as { default?: unknown }).default : undefined;
      for (const module of Array.isArray(given) ? given : [given]) {
        if (!isRecord(module) || typeof module.kind !== 'string' || typeof module.id !== 'string') throw new Error('it exports no device module');
        own.push(module as unknown as AnyModule);
      }
    }).catch((error: unknown) => console.error(`Device module ${address}: ${error instanceof Error ? error.message : String(error)}`));
    loaded.set(address, known);
    return known;
  }));
}
