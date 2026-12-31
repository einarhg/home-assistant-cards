// What Home Assistant has that the cards have no kind for: what it can still be added as, or why there is nothing to add. Whatever somebody owns has
// a way to a screen or a reason, and never just isn't there.

import type { Word } from '../../core/languages.ts';
import { ownNames } from '../../devices/facts.ts';
import type { EntityFacts } from '../../devices/facts.ts';
import { defaultTab } from '../../home/home.ts';
import type { DeviceTab } from '../../home/settings.ts';
import { cameraOrOther } from './inventory.ts';
import type { FoundDevice, SetupHass } from './inventory.ts';

/** Why a device has no kind. */
export type Why = 'unclear' | 'switch' | 'room' | 'person' | 'moments' | 'remote' | 'readings' | 'battery' | 'player' | 'nothing';
/** Reasons that say it all: nobody is asked about these. */
export const QUIET: readonly Why[] = ['room', 'person', 'remote', 'battery', 'nothing'];
export const WHY: Readonly<Record<Why, Word>> = {
  unclear: 'Says what it is doing. A washer, dryer or dishwasher?', switch: 'Has a switch, which can also be a button or a light of a room',
  room: 'Belongs to a room: add it there', person: 'A phone or a tracker. The cards show people by Home Assistant’s persons',
  moments: 'Tells only when something happens, like a doorbell', readings: 'Only has readings',
  remote: 'Sends what somebody presses, for automations', battery: 'Only tells its battery, which Home health watches',
  player: 'A player of no type. It may only be a window into another one', nothing: 'Has nothing that a card could show',
};

const isIn = (...domains: string[]) => ({ id, detail }: EntityFacts) => !detail && domains.includes(id.split('.')[0]!);
/** It says something at any time. A time doesn't: which words it needs, only a module knows. */
const isReading = (one: EntityFacts) => isIn('sensor', 'binary_sensor')(one) && !['timestamp', 'date'].includes(one.deviceClass ?? '');
const isBell = (one: EntityFacts) => isIn('event')(one) && one.deviceClass === 'doorbell';

/** It is a device of its own, and no helper, and no service such as the weather. */
export const isDevice = (hass: SetupHass, { id }: FoundDevice) => !!hass.devices?.[id] && hass.devices[id].entry_type !== 'service';

/** Why the cards know no kind for a device. Nothing when they do. */
export function whyNot({ kind, unclear, switches, ofRoom, entities }: FoundDevice): Why | undefined {
  const has = (...domains: string[]) => entities.some(isIn(...domains));
  if (kind) return undefined;
  if (unclear) return 'unclear';
  if (ofRoom) return 'room';
  if (switches?.length) return 'switch';
  // The app of Home Assistant on a phone brings its steps, its sleep and its battery.
  if (has('device_tracker', 'person') || entities.some(({ platform }) => platform === 'mobile_app')) return 'person';
  if (entities.some(isBell)) return 'moments';
  const readings = entities.filter(isReading);
  if (readings.length) return readings.every(({ deviceClass }) => deviceClass === 'battery') && !has('event') ? 'battery' : 'readings';
  if (has('event')) return entities.every((one) => !isIn('event')(one) || one.deviceClass === 'button') ? 'remote' : 'moments';
  return has('media_player') ? 'player' : 'nothing';
}

/** How much a reading says about its device by itself, the best first: words, power, energy, open or closed, anything else, and its battery last. */
function rank({ id, deviceClass, unit }: EntityFacts) {
  if (deviceClass === 'battery') return 5;
  if (deviceClass === 'enum' || (id.startsWith('sensor.') && !deviceClass && !unit)) return 0;
  return deviceClass === 'power' ? 1 : deviceClass === 'energy' ? 2 : id.startsWith('binary_sensor.') ? 3 : 4;
}
export const readingsOf = ({ entities }: FoundDevice) => entities.filter(isReading).sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));

const ENERGY = ['power', 'energy', 'energy_storage'], GUARDS = ['door', 'window', 'garage_door', 'opening', 'safety', 'tamper', 'lock', 'vibration'];
/** The tab of the Home Map where its readings belong, if any. */
function tabFor(device: FoundDevice): DeviceTab | undefined {
  const measures = (classes: readonly string[]) => device.entities.some((one) => isReading(one) && classes.includes(one.deviceClass ?? ''));
  return measures(ENERGY) ? 'energy' : measures(GUARDS) || device.entities.some(isBell) ? 'security' : undefined;
}

/** So many readings are its facts at first. Somebody can add the others. */
const FACTS = 4;
/** What a device without a kind can be added as. It only shows what it says: nothing that switches something is taken. */
export function asOther(device: FoundDevice): FoundDevice | undefined {
  const why = whyNot(device), players = device.entities.filter(isIn('media_player'));
  if (why === 'player') return { ...device, kind: 'player', entity: players[0]!.id, support: 'basics' };
  if (!why || QUIET.includes(why)) return undefined;
  const readings = readingsOf(device), namesOf = ownNames(device), tab = tabFor(device);
  const entity = (why === 'unclear' ? device.entity : why === 'moments' ? momentsOf(device)[0] : undefined) ?? readings[0]?.id ?? device.switches?.[0];
  if (!entity) return undefined;
  const facts = readings.filter(({ id }) => id !== entity).map((one) => [namesOf(one)[0]!, one.id] as const).filter(([name]) => /^[a-z][a-z0-9_]*$/.test(name));
  const { id, name, area, manufacturer, model, entities } = device;
  return { id, name, area, manufacturer, model, entities, kind: 'other', entity, support: 'basics', roles: Object.fromEntries(facts.slice(0, FACTS)), tab };
}

/**
 * A device without a kind, or what is left of it when it gives a room its temperature or humidity: what else it measures is on no screen yet. One
 * that is in the settings as a device of its own has the rest in its fields.
 */
export function restOf(device: FoundDevice, used: ReadonlyMap<string, string>, ofDevices: ReadonlyMap<string, string>): FoundDevice[] {
  const entities = device.entities.filter(({ id }) => !used.has(id));
  if (entities.length === device.entities.length) return [device];
  if (device.entities.some(({ id }) => ofDevices.has(id))) return [];
  const rest = { ...device, entities };
  const isNew = readingsOf(rest).some(({ deviceClass = '' }) => !['temperature', 'humidity', 'battery'].includes(deviceClass));
  return isNew && whyNot(rest) === 'readings' ? [rest] : [];
}

/** What a device has besides what stands for it, and that could be on the screens by itself: the other cameras of a recorder, its siren, or a window. */
export function moreOf(hass: SetupHass, device: FoundDevice): FoundDevice[] {
  const { kind, entity = '', entities } = device, [domain = ''] = entity.split('.');
  if (kind !== 'other' && kind !== 'camera') return [];
  // Each camera, fan or valve is one. The readings of a device are its facts.
  const domains = ['camera', 'siren', ...(/sensor$|^device_tracker$/.test(domain) ? [] : [domain])];
  const nameOf = (id: string) => String(hass.states?.[id]?.attributes?.friendly_name ?? id);
  /** A window or a gate that an alarm system watches. */
  const isOpening = (one: EntityFacts) => isIn('binary_sensor')(one) && ['window', 'garage_door', 'opening'].includes(one.deviceClass ?? '');
  return entities.filter((one) => one.id !== entity && (isIn(...domains)(one) || isOpening(one))).map(({ id }) => ({
    ...device, name: nameOf(id), roles: {}, ...cameraOrOther(id, /^(?:siren|binary_sensor)\./.test(id) ? 'security' : device.tab),
  }));
}
/** The bell of a doorbell that is known by its camera, as a device of its own. */
export const bellsOf = (hass: SetupHass, device: FoundDevice): FoundDevice[] => (!device.kind ? [] : device.entities.filter(isBell).map(({ id }) => ({
  ...device, name: String(hass.states?.[id]?.attributes?.friendly_name ?? id), kind: 'other', entity: id, support: 'basics', roles: {}, tab: 'security',
})));
/** What only tells when something happens: all that a device without a kind has, or the bell of a doorbell that is known by its camera. */
export const momentsOf = (device: FoundDevice) => device.entities.filter(whyNot(device) === 'moments' ? isIn('event') : isBell).map(({ id }) => id);

interface Placed { kind: string; room?: unknown; at?: unknown; tab?: string | undefined }
/** Whether only the list of all devices has a device of the home: it is in no room, not on the plan and on no tab. */
export const isNowhere = (tabs: readonly string[] | undefined, { kind, room, at, tab }: Placed) =>
  ['other', 'cover', 'heater', 'camera'].includes(kind) && !room && !at && !tabs?.includes(tab ?? defaultTab(kind) ?? '');
