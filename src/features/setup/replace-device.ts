// Another machine in the place of one: a new washer, robot or lock. What the home knows the device by stays, such as its ID, its name, its room and
// its places. Everything of the old machine goes, so that no button is left that starts it.

import { stateObj } from '../../core/ha.ts';
import { ownNames } from '../../devices/facts.ts';
import type { EntityFacts } from '../../devices/facts.ts';
import { strangerIn as applianceIn } from '../../devices/appliance/index.ts';
import { doesSomething, isRestart } from '../../devices/strays.ts';
import { strangerIn as robotIn } from '../../devices/vacuum/index.ts';
import type { Settings } from '../../home/settings.ts';
import { mentions, usedEntities } from '../../home/used.ts';
import { rolesOf } from './fields/device-parts.ts';
import { asOther } from './left-out.ts';
import { inventory } from './inventory.ts';
import type { FoundDevice, SetupHass } from './inventory.ts';

type Device = NonNullable<Settings['devices']>[number];
/** What a device in the settings, or in the home, says about its entities. */
type Named = Pick<Device, 'kind' | 'entity'> & { entities?: Readonly<Record<string, string>> | undefined };

/** The device in Home Assistant that an entity belongs to. One without a device counts as one. */
const machineOf = (hass: SetupHass, entity: string) => hass.entities?.[entity]?.device_id || entity;
/** The entities of a device in the settings, without the home's helpers and calendar. */
export const entitiesIn = (device: object) => mentions({ ...device, waiting: undefined, record: undefined }).map(({ entity }) => entity);
/** It is of this kind. Something that says what it is doing may be a washer whose name doesn't say so. */
const isKind = (found: FoundDevice, kind: Device['kind']) => found.kind === kind || (kind === 'appliance' && !!found.unclear);
const has = ({ entities }: FoundDevice, some: readonly string[]) => entities.some(({ id }) => some.includes(id));

/** Entities of a device that are another machine's of the same kind. A plug or a helper is no machine, so any device may use one. `only`: just this one. */
export function mixedIn<D extends Named>(hass: SetupHass, devices: readonly D[], only?: D) {
  return devices.filter((one) => (one.kind === 'appliance' || one.kind === 'vacuum') && (!only || one === only)).flatMap((device) => {
    const others = devices.filter((one) => one !== device && one.kind === device.kind), machine = { entity: device.entity, others };
    const strangerIn = device.kind === 'vacuum' ? robotIn : applianceIn;
    return Object.values(device.entities ?? {}).flatMap((entity) => {
      const id = strangerIn(hass, machine, entity), about = id && hass.devices?.[id];
      return id ? [{ device, entity, other: (about && (about.name_by_user || about.name)) || id }] : [];
    });
  });
}

/** What could be in the place of a device: the same kind, and not in the settings yet. The most likely first. */
export function candidatesFor(hass: SetupHass, settings: Settings, n: number) {
  const device = settings.devices![n]!, own = entitiesIn(device);
  const elsewhere = usedEntities({ ...settings, devices: settings.devices!.filter((_, at) => at !== n) });
  const items = inventory(hass).map(one => device.kind === 'other' && !one.kind ? asOther(one) ?? one : one);
  const all = items.filter((one) => isKind(one, device.kind) && one.entity && !elsewhere.has(one.entity));
  // Of one that is made of two machines, either may be the right one.
  const now = all.filter((one) => has(one, own)), isMixed = new Set(now.map(({ id }) => id)).size > 1;
  const area = device.room && settings.rooms[device.room]?.area;
  const domainOf = (entity: string) => entity.split('.')[0];
  const score = (one: FoundDevice) => (domainOf(one.entity!) === domainOf(device.entity) ? 4 : 0) + ('type' in device && one.type === device.type ? 2 : 0)
    + (area && one.area === area ? 1 : 0);
  return all.filter((one) => isMixed || (one.entity !== device.entity && !(own.length > 1 && now.includes(one)))).sort((a, b) => score(b) - score(a));
}

/** One thing that the device names: before, and now. `what`: its place in the settings of the device, such as "entities/start". */
export interface Exchange { what: string; before?: string | undefined; after?: string | undefined }
export interface Replacement {
  device: Device;
  exchanges: Exchange[];
  /** Settings that go, because they are only true of the old machine, with what they were. `what`: "map_id", or "parameters/cool" for one number. */
  drops: { what: string; value: unknown }[];
  /** The home's own module, which stays though it was written for the old machine. */
  kept?: string | undefined;
  /** Names among its entities that only the old module read. They stay, and do nothing. */
  unread: string[];
  /** The old machine, by its device in Home Assistant, or by its entities where that is gone or is other things too, like a hub with two curtains. */
  old: string[];
  /** Buttons of the new one that nobody can tell apart by their names. */
  unsure: string[];
}

/** What only counts for the old machine: the numbers and the place of its own map, its entry among the integrations, and from how many watts it runs. */
const ITS_OWN = ['map', 'map_id', 'config_entry', 'running_watts'];
/** What is seen to apart from the entities that stand alone. Helpers and calendars stay with the home. */
const APART = ['entity', 'entities', 'controls', 'module', 'waiting', 'record'];

/** What a device had and has no more, but for its entities, which are exchanged one by one, and its module. So nothing goes unsaid. */
function lost(before: object, next: object, exchanges: readonly Exchange[]): Replacement['drops'] {
  const told = new Set(['module', ...exchanges.map(({ what }) => what.split('/')[0]!)]);
  return Object.entries(before).filter(([key, value]) => value !== undefined && !(key in next) && !told.has(key)).flatMap(([what, value]) =>
    (what === 'parameters' ? (value as { id: string; value: number }[]).map((one) => ({ what: `${what}/${one.id}`, value: one.value })) : [{ what, value }]));
}

/** The device in place `n` of the settings, with `found` instead of the machine that it is now. */
export function replacedBy(hass: SetupHass, settings: Settings, n: number, found: FoundDevice): Replacement {
  type Names = Record<string, string>;
  const before = settings.devices![n]! as Device & { parameters?: unknown;
    module?: string; type?: string; waiting?: string; entities?: Names; controls?: Names };
  const all = inventory(hass), named = entitiesIn(before), exists = (entity: string) => !!stateObj(hass, entity);
  const olds = all.filter((one) => one.id !== found.id && isKind(one, before.kind) && has(one, named));
  const old = new Set([machineOf(hass, before.entity), ...olds.map(({ id }) => id)]);
  old.delete(found.id);
  // Of two things in one device the other one takes its place.
  if (found.id === machineOf(hass, before.entity) && found.entity !== before.entity) old.add(before.entity);
  /** It was the old machine's, or it is gone. A plug, a helper or a thermometer on it stays. */
  const goes = (entity: string) => old.has(machineOf(hass, entity)) || old.has(entity) || !exists(entity);
  const like = counterparts(hass, all, found);
  const exchanges: Exchange[] = [{ what: 'entity', before: before.entity, after: found.entity }];
  const next: Record<string, unknown> = { ...before, entity: found.entity };
  const put = (what: string, was: string | undefined, now: string | undefined) => exchanges.push({ what, before: was, after: now });

  // What the home made for its old machine knows another one of the same integration too.
  const platform = found.entities.find(e => e.id === found.entity)?.platform;
  const isOurs = !!before.module && before.module in (settings.modules ?? {})
    && !!platform && olds.some(({ entities }) => entities.some(e => e.id === before.entity && e.platform === platform));
  const module = isOurs ? before.module : found.module;
  if (before.module !== module) delete next.parameters;
  if (module) next.module = module;
  else delete next.module;
  if (found.type) next.type = found.type;

  const roles: Record<string, string> = {}, known = rolesOf({ kind: before.kind, module }, settings);
  /** Of a button that the module knows, the search for devices has the last word: where it wasn't sure, somebody has to choose. */
  const decided = (role: string, entity: string) => role in known && doesSomething(entity);
  for (const [role, entity] of Object.entries(before.entities ?? {})) {
    const now = found.roles[role] ?? (!goes(entity) ? entity : decided(role, entity) ? undefined : like(entity));
    if (now) roles[role] = now;
    put(`entities/${role}`, entity, now);
  }
  for (const [role, entity] of Object.entries(found.roles)) {
    if (role in roles || Object.values(roles).includes(entity)) continue;
    roles[role] = entity;
    put(`entities/${role}`, undefined, entity);
  }
  if (Object.keys(roles).length) next.entities = roles;
  else delete next.entities;
  const controls = Object.entries(before.controls ?? {}).flatMap(([name, entity]) => {
    const now = goes(entity) ? like(entity) : entity;
    put(`controls/${name}`, entity, now);
    return now ? [[name, now] as const] : [];
  });
  if (controls.length) next.controls = Object.fromEntries(controls);
  else delete next.controls;

  // The numbers of the rooms are for the old robot's map. One that cleans the areas of Home Assistant only takes from them which rooms it may clean.
  for (const key of [...ITS_OWN, ...(before.kind === 'vacuum' && found.module ? ['rooms'] : [])]) delete next[key];
  for (const [key, value] of Object.entries(before)) {
    if (APART.includes(key) || !(key in next)) continue;
    const own = mentions({ [key]: value }).map(({ entity }) => entity);
    if (!own.some(goes)) continue;
    const now = own.map((entity) => (goes(entity) ? like(entity) : entity));
    own.forEach((entity, i) => { if (goes(entity)) put(key, entity, now[i]); });
    const left = [...new Set(now.filter((one) => one !== undefined))];
    if (left.length) next[key] = Array.isArray(value) ? left : left[0];
    else delete next[key];
  }
  if (before.waiting) put('waiting', before.waiting, before.waiting);
  const gone = named.filter((entity) => !exists(entity) && !hass.entities?.[entity]);
  const stillThere = [...old].flatMap((id) => (all.filter((one) => one.id === id).length > 1 ? named.filter((entity) => machineOf(hass, entity) === id)
    : hass.devices?.[id] || exists(id) ? [id] : []));
  // Of a device without a kind every entity is a fact or a button, whatever its module.
  const knew = rolesOf(before, settings), wasOwn = !!before.module && before.module in (settings.modules ?? {});
  const unread = before.kind === 'other' || before.module === module ? []
    : Object.keys(roles).filter((role) => !(role in known) && (wasOwn || role in knew));
  return { device: next as unknown as Device, exchanges, drops: lost(before, next, exchanges), kept: isOurs ? module : undefined, unread,
    old: [...new Set([...stillThere, ...gone])],
    unsure: (found.unsure ?? []).filter((id) => !Object.values(roles).includes(id)) };
}

/**
 * Finds what the new machine has for an entity of the old one: the same in name, whatever the two devices are called. Of several, none. What does
 * something is never what starts the machine itself anew, nor a setting of it unless the old one was a setting too.
 */
function counterparts(hass: SetupHass, all: readonly FoundDevice[], found: FoundDevice) {
  const theirs = ownNames(found);
  return (entity: string) => {
    const [domain, id = ''] = entity.split('.'), machine = all.find((one) => one.id === machineOf(hass, entity));
    const fact = machine?.entities.find((one) => one.id === entity);
    const names = machine && fact && ownNames(machine)(fact);
    const isSafe = (one: EntityFacts) => !doesSomething(one.id) || (!isRestart(hass, one.id) && (!one.detail || !!fact?.detail));
    const fits = found.entities.filter((one) => one.id.startsWith(`${domain}.`) && isSafe(one) && theirs(one).some((name) => (names ? names.includes(name)
      // The old one is gone, and with it what it was called. For what only says something the end of its ID has to do.
      : /sensor$/.test(domain!) && id.endsWith(`_${name}`))));
    return fits.length === 1 ? fits[0]!.id : undefined;
  };
}

/** Where else the settings still name the old machine. */
export const alsoNamed = (hass: SetupHass, settings: Settings, old: readonly string[]) =>
  mentions(settings).filter(({ entity }) => old.includes(machineOf(hass, entity)) || old.includes(entity)).map(({ path }) => path);
