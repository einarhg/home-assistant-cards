// What a home has, as Home Assistant's registries tell it: devices with their entities, and which of the project's kinds
// and modules suits each. One device can be several things: a hub with two shutters, or an alarm for smoke and gas.

import { stateObj } from '../../core/ha.ts';
import type { HassRegistry, HassStates } from '../../core/ha.ts';
import { applianceModules, stateEntity, typeOf } from '../../devices/appliance/index.ts';
import { DETECTORS } from '../../devices/detector.ts';
import { bestFit, rolesIn } from '../../devices/facts.ts';
import type { Described, DeviceFacts, EntityFacts } from '../../devices/facts.ts';
import { playerModules } from '../../devices/player/index.ts';
import { vacuumModules } from '../../devices/vacuum/index.ts';
import { isVehicle, vehicleEntity } from '../../devices/vehicle.ts';
import type { Kind } from '../../home/home.ts';
import type { DeviceTab } from '../../home/settings.ts';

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
  /** Buttons that may be one of them, such as two that start something. None of them is taken. */
  unsure?: string[];
  /** An appliance's type, from its name. */
  type?: 'washer' | 'dryer' | 'dishwasher' | undefined;
  /** It says what it is doing, like an appliance, and nothing says what it is. */
  unclear?: boolean;
  /** It lights or heats a room, also when somebody hid the entity that does. */
  ofRoom?: boolean;
  /** The tab of the Home Map where it belongs. */
  tab?: DeviceTab | undefined;
  /** Its switches, when it is nothing else. */
  switches?: string[];
}
type Thing = Partial<FoundDevice>;

/** A recorder can expose several cameras and a siren. Classify each by its own entity. */
export const cameraOrOther = (entity: string, tab?: DeviceTab) => entity.startsWith('camera.')
  ? { kind: 'camera', entity, support: 'full', tab: undefined } as const
  : { kind: 'other', entity, support: 'basics', tab } as const;

/** Kinds that need nothing but one entity: any brand works fully. */
const SIMPLE: readonly { kind: Kind; domain: string; classes?: readonly string[] }[] = [
  { kind: 'lock', domain: 'lock' },
  ...Object.entries(DETECTORS).map(([kind, { deviceClass }]) => ({ kind: kind as keyof typeof DETECTORS, domain: 'binary_sensor', classes: [deviceClass] })),
  { kind: 'cover', domain: 'cover', classes: ['curtain', 'blind', 'shade', 'shutter', 'awning', ''] },
  { kind: 'heater', domain: 'water_heater' },
  { kind: 'tv', domain: 'media_player', classes: ['tv'] },
  { kind: 'door', domain: 'binary_sensor', classes: ['door'] },
];
/** Kinds with modules, and which entity stands for the device. */
const first = (domain: string) => (entities: readonly EntityFacts[]) => entities.find(({ id }) => id.startsWith(domain + '.'))?.id;
const MODULES: readonly { kind: Kind; modules: readonly Described[]; main(entities: readonly EntityFacts[]): string | undefined }[] = [
  { kind: 'vacuum', modules: vacuumModules, main: first('vacuum') },
  { kind: 'appliance', modules: applianceModules, main: stateEntity },
  { kind: 'player', modules: playerModules, main: first('media_player') },
];
/** What has no kind of its own, the entity that says most first. Of one device, the first of these stands for it. `tab`: where it belongs. */
const OTHERS: readonly { domain: string; classes?: readonly string[]; tab?: DeviceTab }[] = [
  { domain: 'lawn_mower' }, { domain: 'alarm_control_panel', tab: 'security' }, { domain: 'humidifier' }, { domain: 'fan' },
  { domain: 'camera' }, { domain: 'valve' }, { domain: 'cover', classes: ['garage', 'gate', 'door'], tab: 'security' },
  { domain: 'cover', classes: ['damper', 'window'] }, { domain: 'siren', tab: 'security' },
  { domain: 'binary_sensor', classes: ['window', 'garage_door', 'opening'], tab: 'security' },
];
const suits = ({ id, deviceClass = '', detail }: EntityFacts, { domain, classes }: { domain: string; classes?: readonly string[] }) =>
  !detail && id.startsWith(domain + '.') && (!classes || classes.includes(deviceClass));

/** What a device is, by the integration that brings it. */
function byModule(device: DeviceFacts): Thing | undefined {
  for (const { kind, modules, main } of MODULES) {
    const module = bestFit(modules, device);
    const entity = module && main(device.entities);
    if (!module || !entity) continue;
    const type = kind === 'appliance' ? typeOf(device) : undefined;
    const { found: roles, unsure } = rolesIn(module.roles, device, entity);
    const general = module.id === 'general';
    const unclear = kind === 'appliance' && !type;
    return {
      ...(unclear ? { unclear } : { kind }), entity, roles, support: unclear ? 'none' : general ? 'basics' : 'full',
      module: general ? undefined : module.id, moduleName: module.name,
      ...(type && { type }), ...(unsure.length && { unsure }),
    };
  }
  return undefined;
}

/** What a device is mainly, also when somebody hid the entity that says so. Its switches are options then, not plugs. */
interface Nature {
  light?: boolean;
  thermostat?: boolean;
  /** It notices people, or other devices are connected through it. */
  more?: boolean;
  vehicle?: boolean;
}
function natureOf(hass: SetupHass, all: EntityFacts[], isHub: boolean): Nature {
  const entities = all.filter(({ detail }) => !detail).map(({ id }) => id);
  const senses = (id: string) =>
    id.startsWith('binary_sensor.') && ['motion', 'occupancy', 'presence'].includes(String(stateObj(hass, id)?.attributes?.device_class));
  return {
    light: entities.some((id) => id.startsWith('light.')), thermostat: entities.some((id) => id.startsWith('climate.')),
    more: isHub || entities.some(senses), vehicle: isVehicle({ name: '', entities: all }),
  };
}

/** Everything that a device is. */
function thingsOf(hass: SetupHass, device: DeviceFacts, { light, thermostat, more, vehicle }: Nature): Thing[] {
  const own = byModule(device);
  if (own && !own.unclear) return [own];
  // Its locks and its climate are details of the one thing that it is.
  if (vehicle) return [{ kind: 'other', entity: vehicleEntity(device), support: 'basics' }];
  const nameOf = (id: string) => String(stateObj(hass, id)?.attributes?.friendly_name ?? id);
  const things: Thing[] = device.entities.flatMap((entity) => {
    const kind = SIMPLE.find((simple) => suits(entity, simple))?.kind;
    return kind ? [{ kind, entity: entity.id, support: 'full' as const }] : [];
  });
  // A speaker of any brand has the basics. Players that are only a window into another one have no device class.
  const speaker = device.entities.find((e) => suits(e, { domain: 'media_player', classes: ['speaker', 'receiver'] }));
  if (speaker) things.push({ kind: 'player', entity: speaker.id, support: 'basics' });
  // A thermostat's own "window" is its guess that one is open.
  const telling = device.entities.filter((entity) => !thermostat || !suits(entity, { domain: 'binary_sensor', classes: ['window'] }));
  // Its other cameras, windows and sirens are offered by left-out.ts.
  const [other] = OTHERS.flatMap((one) => telling.filter((entity) => suits(entity, one)).map(({ id }) => ({ id, tab: one.tab })));
  if (other) things.push(cameraOrOther(other.id, other.tab));
  // Something that says what it is doing is only maybe an appliance: what else it surely is comes first.
  if (own && !things.length) return [own];
  // Two of a kind need a name of their own.
  const named = things.map((thing) => (things.filter(({ kind }) => kind === thing.kind).length > 1 ? { ...thing, name: nameOf(thing.entity!) } : thing));
  // A wall switch that notices people too has a switch called like the device itself.
  const switches = things.length || light || thermostat ? []
    : device.entities.filter((entity) => suits(entity, { domain: 'switch' }) && (!more || nameOf(entity.id) === device.name)).map(({ id }) => id);
  return things.length ? named : [switches.length ? { switches } : {}];
}

/** The entities of each device that nobody has hidden, and `everything`: the hidden ones too. */
function byDevice(hass: SetupHass) {
  const entities = new Map<string, EntityFacts[]>();
  const everything = new Map<string, EntityFacts[]>();
  for (const [id, state] of Object.entries(hass.states ?? {})) {
    const e = hass.entities?.[id];
    const { entity_id: members, device_class: deviceClass, unit_of_measurement: unit, supported_features: features } = state?.attributes ?? {};
    const device = e?.device_id || id;
    const facts: EntityFacts = {
      id, platform: e?.platform ?? '', key: e?.translation_key ?? undefined, deviceClass: deviceClass ? String(deviceClass) : undefined,
      unit: unit as string | undefined, features: Number(features) || undefined, detail: !!e?.entity_category,
      ...(state?.attributes?.source_type === 'gps' && { gps: true }),
    };
    everything.set(device, [...(everything.get(device) ?? []), facts]);
    // A group is what its members are.
    if (!e?.hidden && (e?.device_id || !Array.isArray(members))) entities.set(device, [...(entities.get(device) ?? []), facts]);
  }
  return { entities, everything };
}

/** The entities of cars and the like: none of them is one of the room where they stand. */
export function vehicleEntities(hass: SetupHass): ReadonlySet<string> {
  const all = [...byDevice(hass).everything].map(([name, entities]) => ({ name, entities }));
  return new Set(all.filter(isVehicle).flatMap(({ entities }) => entities.map(({ id }) => id)));
}

/** Every device with what it can be shown as, the ones without support included. An entity without a device counts as one. */
export function inventory(hass: SetupHass): FoundDevice[] {
  const { entities, everything } = byDevice(hass);
  const hubs = new Set(Object.values(hass.devices ?? {}).map((device) => device?.via_device_id));
  return [...entities].flatMap(([id, all]) => {
    const about = hass.devices?.[id];
    const device: DeviceFacts = {
      name: about?.name_by_user || about?.name || String(stateObj(hass, id)?.attributes?.friendly_name ?? id),
      manufacturer: about?.manufacturer ?? undefined, model: about?.model ?? undefined, entities: all,
    };
    const area = about?.area_id ?? all.map((e) => hass.entities?.[e.id]?.area_id).find(Boolean) ?? undefined;
    const nature = natureOf(hass, everything.get(id) ?? [], hubs.has(id));
    return thingsOf(hass, device, nature).map((thing): FoundDevice => ({
      support: 'none', roles: {}, ...device, id, area: (thing.entity && hass.entities?.[thing.entity]?.area_id) || area,
      ...((nature.light || nature.thermostat) && { ofRoom: true }), ...thing,
    }));
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/** Lights and thermostats, wherever they are: they belong to a room, not in the list of devices. */
export function roomEntities(hass: SetupHass) {
  const vehicles = vehicleEntities(hass);
  return Object.entries(hass.states ?? {}).filter(([id, state]) => {
    const { hidden, entity_category: detail } = hass.entities?.[id] ?? {};
    return /^(?:light|climate)\./.test(id) && !hidden && !detail && !Array.isArray(state?.attributes?.entity_id) && !vehicles.has(id);
  }).map(([id]) => id).sort();
}
