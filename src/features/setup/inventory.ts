// What a home has, as Home Assistant's registries tell it: devices with their entities, and which of the project's kinds
// and modules suits each.

import { stateObj } from '../../core/ha.ts';
import type { HassRegistry, HassStates } from '../../core/ha.ts';
import { applianceModules } from '../../devices/appliance/index.ts';
import { bestFit, findRoles, hasDomain } from '../../devices/facts.ts';
import type { Described, DeviceFacts } from '../../devices/facts.ts';
import { playerModules } from '../../devices/player/index.ts';
import { vacuumModules } from '../../devices/vacuum/index.ts';
import type { Kind } from '../../home/home.ts';

export type SetupHass = HassStates & HassRegistry;

export interface FoundDevice extends DeviceFacts {
  id: string;
  area?: string | undefined;
  /** What the cards can show it as, if anything. */
  kind?: Kind | undefined;
  /** The entity that stands for it. */
  entity?: string | undefined;
  /** `full`: a module knows this integration. `basics`: it works through Home Assistant's own actions. */
  support: 'full' | 'basics' | 'none';
  module?: string | undefined;
  moduleName?: string | undefined;
  /** Entities by what the module uses them for. */
  roles: Record<string, string>;
  /** An appliance's type, guessed from its name. */
  type?: 'washer' | 'dryer' | 'dishwasher' | undefined;
}

const classOf = (hass: SetupHass, id: string) => String(stateObj(hass, id)?.attributes?.device_class ?? '');

/** Kinds that need nothing but one entity: any brand works fully. */
const SIMPLE: readonly { kind: Kind; domain: string; classes?: readonly string[] }[] = [
  { kind: 'lock', domain: 'lock' },
  { kind: 'smoke', domain: 'binary_sensor', classes: ['smoke'] },
  { kind: 'cover', domain: 'cover', classes: ['curtain', 'blind', 'shade', 'shutter', ''] },
  { kind: 'heater', domain: 'water_heater' },
  { kind: 'tv', domain: 'media_player', classes: ['tv'] },
  { kind: 'door', domain: 'binary_sensor', classes: ['door'] },
];
/** Kinds with modules. */
const MODULES: readonly { kind: Kind; modules: readonly Described[]; main: RegExp }[] = [
  { kind: 'vacuum', modules: vacuumModules, main: /^vacuum\./ },
  { kind: 'appliance', modules: applianceModules, main: /^sensor\..*(?:operation_state|machine_state|job_state|run_state|_status)$/ },
  { kind: 'player', modules: playerModules, main: /^media_player\./ },
];
/** Domains no card has anything for. A device with one of these deserves an offer. */
export const NOT_YET: Readonly<Record<string, string>> = {
  lawn_mower: 'a lawn mower', fan: 'a fan or air purifier', humidifier: 'a humidifier', camera: 'a camera', alarm_control_panel: 'an alarm',
  valve: 'a valve', siren: 'a siren', garage: 'a garage door or gate',
};

const applianceType = (name: string): FoundDevice['type'] =>
  (/dish/i.test(name) ? 'dishwasher' : /dry/i.test(name) ? 'dryer' : /wash/i.test(name) ? 'washer' : undefined);

function match(hass: SetupHass, device: DeviceFacts): Partial<FoundDevice> {
  const ids = device.entities.map((e) => e.id);
  for (const { kind, modules, main } of MODULES) {
    const module = bestFit(modules, device);
    const entity = module && ids.find((id) => main.test(id));
    if (!module || !entity) continue;
    const roles = findRoles(module.roles, { ...device, entities: device.entities.filter(({ id }) => id !== entity) });
    const general = module.id === 'general';
    return {
      kind, entity, roles, support: general ? 'basics' : 'full', module: general ? undefined : module.id, moduleName: module.name,
      ...(kind === 'appliance' && { type: applianceType(device.name) ?? applianceType(ids.join()) ?? 'washer' }),
    };
  }
  for (const { kind, domain, classes } of SIMPLE) {
    const entity = ids.find((id) => id.startsWith(domain + '.') && (!classes || classes.includes(classOf(hass, id))));
    if (entity) return { kind, entity, support: 'full' };
  }
  // A speaker of any brand has the basics. Players that are only a window into another one have no device class.
  const speaker = ids.find((id) => id.startsWith('media_player.') && ['speaker', 'receiver'].includes(classOf(hass, id)));
  return speaker ? { kind: 'player', entity: speaker, support: 'basics' } : {};
}

/** Every device with something to show or control, the ones without support included. */
export function inventory(hass: SetupHass): FoundDevice[] {
  const entities = new Map<string, DeviceFacts['entities']>();
  for (const [id, e] of Object.entries(hass.entities ?? {})) {
    if (!e?.device_id || e.hidden) continue;
    const attributes = stateObj(hass, id)?.attributes;
    const list = entities.get(e.device_id) ?? [];
    list.push({
      id, platform: e.platform ?? '', deviceClass: classOf(hass, id) || undefined,
      unit: attributes?.unit_of_measurement as string | undefined, features: Number(attributes?.supported_features) || undefined,
    });
    entities.set(e.device_id, list);
  }
  return [...entities].map(([id, list]) => {
    const about = hass.devices?.[id];
    const device: DeviceFacts = {
      name: about?.name_by_user || about?.name || id, manufacturer: about?.manufacturer ?? undefined, model: about?.model ?? undefined,
      entities: list,
    };
    const area = about?.area_id ?? list.map((e) => hass.entities?.[e.id]?.area_id).find(Boolean) ?? undefined;
    return { support: 'none' as const, roles: {}, ...device, id, area, ...match(hass, device) };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/** What no card shows, in words: "a camera", or nothing when it is only sensors, updates and the like. */
export function missingSupport(hass: SetupHass, device: FoundDevice) {
  if (device.support !== 'none') return undefined;
  if (device.entities.some(({ id }) => id.startsWith('cover.') && ['garage', 'gate', 'door'].includes(classOf(hass, id)))) return NOT_YET.garage;
  return Object.entries(NOT_YET).find(([domain]) => hasDomain(device, domain))?.[1];
}
