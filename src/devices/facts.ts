// What the setup and the device report know about a device, and how a module finds its entities among them.

import type { Word } from '../core/languages.ts';

/** One entity as Home Assistant's registries and states describe it. */
export interface EntityFacts {
  id: string;
  platform: string;
  deviceClass?: string | undefined;
  unit?: string | undefined;
  features?: number | undefined;
  disabled?: boolean;
  /** A setting or a detail of its device, not what the device is for. */
  detail?: boolean;
  /** What the integration calls it, in every language the same. */
  key?: string | undefined;
}

export interface DeviceFacts {
  name: string;
  manufacturer?: string | undefined;
  model?: string | undefined;
  entities: EntityFacts[];
}

/** An entity a module can use: its domain, and how its ID ends. */
export interface Role {
  domain: string;
  ends: RegExp;
  /** Or any sensor of this device class. */
  deviceClass?: string;
  /** What it is for, in the reference and on the page of the settings. */
  about: Word;
}

/** How well a module suits a device: not at all, any device of this kind, or this integration. */
export type Fit = 0 | 1 | 2;

/**
 * Whether an entity is called so. Home Assistant makes entity IDs in the language of its server, so what the integration calls
 * the entity counts like the end of an English ID.
 */
export const isCalled = ({ id, key }: Pick<EntityFacts, 'id' | 'key'>, ends: RegExp) => ends.test(id) || (!!key && ends.test(`${id.split('.')[0]}.its_${key}`));

/** Which entity does what: of several that fit, the one with the shortest ID. Each entity gets one role, a disabled one none. */
export function findRoles(roles: Readonly<Record<string, Role>>, { entities }: DeviceFacts) {
  const found: Record<string, string> = {};
  const free = new Set(entities.filter((e) => !e.disabled).sort((a, b) => a.id.length - b.id.length));
  for (const [role, { domain, ends, deviceClass }] of Object.entries(roles)) {
    const own = [...free].filter(({ id }) => id.startsWith(domain + '.'));
    const entity = own.find((e) => isCalled(e, ends)) ?? own.find((e) => deviceClass && e.deviceClass === deviceClass);
    if (!entity) continue;
    found[role] = entity.id;
    free.delete(entity);
  }
  return found;
}

export const usesPlatform = ({ entities }: DeviceFacts, ...platforms: string[]) => entities.some((e) => platforms.includes(e.platform));
export const hasDomain = ({ entities }: DeviceFacts, domain: string) => entities.some((e) => e.id.startsWith(domain + '.') && !e.disabled);

/** What every module of every kind says about itself. */
export interface Described {
  id: string;
  /** For the report: "Xiaomi through Xiaomi Miot". */
  name: string;
  fits(device: DeviceFacts): Fit;
  /** The entities it can use, by role: the names for `entities` in the settings. */
  roles: Readonly<Record<string, Role>>;
}

/** The module that suits a device best. */
export const bestFit = <M extends Described>(modules: readonly M[], device: DeviceFacts) =>
  modules.map((module) => ({ module, fit: module.fits(device) })).filter(({ fit }) => fit > 0).sort((a, b) => b.fit - a.fit)[0]?.module;

/** A call to Home Assistant: domain, action, data. */
export type Call = readonly [domain: string, service: string, data: Record<string, unknown>];
