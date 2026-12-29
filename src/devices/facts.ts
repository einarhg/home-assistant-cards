// What the setup and the device report know about a device, and how a module finds its entities among them.

import { stateObj } from '../core/ha.ts';
import type { HassRegistry, HassStates } from '../core/ha.ts';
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
  /** It tells where on earth its device is. */
  gps?: boolean;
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
  /**
   * It does something, for any brand: then `ends` is the whole name, without the device's own. "Restart" ends like "start", and
   * is another button.
   */
  whole?: true;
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

const wordsOf = (text: string) => text.toLowerCase().split(/[^\p{L}\d]+/u).filter(Boolean);
/** What a machine is called in front of what its button does: "washer_start". */
const MACHINE = /^(?:washer|washing|dryer|tumble|dishwasher|laundry|machine)$/;

/** What an entity is called without its device: "program_start" of button.utility_washer_program_start. */
export function ownNames({ name, entities }: DeviceFacts) {
  const ids = entities.map(({ id }) => id.split('.')[1]!.split('_'));
  const device = wordsOf(name);
  // Somebody may have named the device anew: then what all of its entities begin with, which leaves each at least a word.
  const most = ids.length > 1 ? Math.min(...ids.map((words) => words.length)) - 1 : 0;
  let shared = 0;
  while (shared < most && ids.every((words) => words[shared] === ids[0]![shared])) shared++;
  return ({ id, key }: EntityFacts) => {
    const words = id.split('.')[1]!.split('_');
    const named = device.length < words.length && device.every((word, i) => words[i] === word);
    let from = named ? device.length : shared;
    while (from < words.length - 1 && MACHINE.test(words[from]!)) from++;
    return [words.slice(from).join('_'), ...(key ? [key] : [])];
  };
}

/** The entities that a role could be. Of what does something, never a setting of the device, or what starts the device itself anew. */
function fitting(device: DeviceFacts, { domain, ends, whole, deviceClass }: Role, free: ReadonlySet<EntityFacts>) {
  const own = [...free].filter(({ id }) => id.startsWith(domain + '.'));
  if (!whole) {
    const called = own.filter((e) => isCalled(e, ends));
    return called.length ? called : own.filter((e) => deviceClass && e.deviceClass === deviceClass);
  }
  const namesOf = ownNames(device);
  return own.filter((e) => isForPeople(e) && namesOf(e).some((name) => ends.test(name)));
}
const isForPeople = ({ detail, deviceClass }: EntityFacts) => !detail && deviceClass !== 'restart';
/** Something more is in front of the name of what it does, such as "delayed_start": it may be the one, or not. */
const nearly = ({ domain, ends }: Role, free: ReadonlySet<EntityFacts>) => {
  const last = new RegExp(ends.source.replace(/^\^/, '[._]'));
  return [...free].filter((e) => e.id.startsWith(domain + '.') && isForPeople(e) && isCalled(e, last));
};

/**
 * Which entity does what: of several that fit, the one with the shortest ID. Each entity gets one role, a disabled one none. Of what
 * does something there must be exactly one that fits: else somebody has to say which, and they are `unsure`. `except`: it has a role already.
 */
export function rolesIn(roles: Readonly<Record<string, Role>>, device: DeviceFacts, except?: string) {
  const found: Record<string, string> = {}, unsure: string[] = [];
  const free = new Set(device.entities.filter((e) => !e.disabled && e.id !== except).sort((a, b) => a.id.length - b.id.length));
  for (const [role, about] of Object.entries(roles)) {
    const fits = fitting(device, about, free);
    if (about.whole && fits.length !== 1) unsure.push(...(fits.length ? fits : nearly(about, free)).map(({ id }) => id));
    else if (fits[0]) {
      found[role] = fits[0].id;
      free.delete(fits[0]);
    }
  }
  return { found, unsure: [...new Set(unsure)].filter((id) => !Object.values(found).includes(id)) };
}
export const findRoles = (roles: Readonly<Record<string, Role>>, device: DeviceFacts) => rolesIn(roles, device).found;

export const usesPlatform = ({ entities }: DeviceFacts, ...platforms: string[]) => entities.some((e) => platforms.includes(e.platform));
export const hasDomain = ({ entities }: DeviceFacts, domain: string) => entities.some((e) => e.id.startsWith(domain + '.') && !e.disabled);

/** What Home Assistant has of a device, its hidden entities and its details too. */
export function factsOf(hass: (HassStates & HassRegistry) | undefined, device: string): DeviceFacts {
  const about = hass?.devices?.[device];
  const entities = Object.entries(hass?.entities ?? {}).filter(([, one]) => one?.device_id === device).map(([id, one]): EntityFacts => {
    const { device_class: deviceClass, source_type: source } = stateObj(hass, id)?.attributes ?? {};
    return {
      id, platform: one?.platform ?? '', key: one?.translation_key ?? undefined, deviceClass: deviceClass ? String(deviceClass) : undefined,
      detail: !!one?.entity_category, ...(source === 'gps' && { gps: true }),
    };
  });
  return { name: about?.name_by_user || about?.name || device, manufacturer: about?.manufacturer ?? undefined, model: about?.model ?? undefined, entities };
}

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
/** All that it does, in a line: a second tap only confirms the very same. */
export const lineOf = ([domain, service, data]: Call) => `${domain}.${service} ${JSON.stringify(data)}`;
