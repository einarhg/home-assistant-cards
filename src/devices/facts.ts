// What the setup and the device report know about a device, and how a module finds its entities among them.

/** One entity as Home Assistant's registries and states describe it. */
export interface EntityFacts {
  id: string;
  platform: string;
  deviceClass?: string | undefined;
  unit?: string | undefined;
  features?: number | undefined;
  disabled?: boolean;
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
  /** What it is for, in the report. */
  about: string;
}

/** How well a module suits a device: not at all, any device of this kind, or this integration. */
export type Fit = 0 | 1 | 2;

/** Which entity does what: of several that fit, the one with the shortest ID. Each entity gets one role, a disabled one none. */
export function findRoles(roles: Readonly<Record<string, Role>>, { entities }: DeviceFacts) {
  const found: Record<string, string> = {};
  const free = new Set(entities.filter((e) => !e.disabled).map((e) => e.id).sort((a, b) => a.length - b.length));
  for (const [role, { domain, ends }] of Object.entries(roles)) {
    const id = [...free].find((id) => id.startsWith(domain + '.') && ends.test(id));
    if (!id) continue;
    found[role] = id;
    free.delete(id);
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
