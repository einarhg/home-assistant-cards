// How the settings and Home Assistant fit together: entities that are gone, lights the plan or no room has, and devices
// that no card shows or that a module could do more with. Whatever is on no screen has to be named here. The settings card and `npm run report` show the same.

import { areaOf, attrOf, stateObj, stateOf } from '../../core/ha.ts';
import type { Word } from '../../core/languages.ts';
import { saidPlainly, say } from '../../core/say.ts';
import { humanize } from '../../core/text.ts';
import { ownNames } from '../../devices/facts.ts';
import { lightMembers } from '../../devices/light/lights.ts';
import { devicesOf, lampsOnPlan, readHome } from '../../home/home.ts';
import type { Device, Home } from '../../home/home.ts';
import type { Problem } from '../../home/rules.ts';
import { plainPath, problemLine } from './plain-path.ts';
import { usedEntities } from '../../home/used.ts';
import { inventory, roomEntities } from './inventory.ts';
import type { FoundDevice, SetupHass } from './inventory.ts';
import { privateModules } from './private.ts';
import type { PrivateReport } from './private.ts';
import { asOther, isDevice, isNowhere, momentsOf, moreOf, readingsOf, WHY, whyNot } from './left-out.ts';
import { isRestart } from '../../devices/strays.ts';
import { mixedIn } from './replace-device.ts';
import { robotMaps } from './robot-maps.ts';
import type { RobotMaps } from './robot-maps.ts';

export interface SetupReport {
  /** What it was made from. */
  settings: unknown;
  /** Left to an area in the settings, and the area doesn't have it any more. */
  missing: Problem[];
  /** Named in the settings, not in Home Assistant. */
  gone: { entity: string; path: string }[];
  unavailable: { entity: string; path: string }[];
  /** Lights in a room's group that are no lamp on the plan, and lamps in no room's group. */
  notOnPlan: string[];
  notInRooms: string[];
  /** Rooms whose main light is the same one: fine for an open plan, but worth knowing. */
  sharedLights: string[];
  /** Lights and thermostats that are in no room of the settings, without the radiators of a room's thermostat. */
  roomless: string[];
  /** Entities of a device in the settings that are another machine's of the same kind, such as the button of the old washer. */
  mixed: { device: Device; entity: string; other: string }[];
  /** Buttons for a program that would start the device itself anew. */
  restarts: { device: Device; entity: string }[];
  /** Devices the settings don't have yet, that a card could show. */
  addable: { device: FoundDevice; room?: string | undefined }[];
  /** Devices in the settings that a module could do more with than now. */
  better: FoundDevice[];
  /** Devices with only the basics: a module for the integration would bring the rest. */
  basics: FoundDevice[];
  /** The home's private modules, and the devices that ask for a module that is nowhere. */
  own: PrivateReport[];
  nowhere: { name: string; module: string; entity?: string | undefined }[];
  /** Like an appliance, but nothing says which. */
  unclear: FoundDevice[];
  /** Devices of no kind that say something all the same, and players that may be a window into another one, with what they can be added as. */
  leftOut: { device: FoundDevice; as: FoundDevice }[];
  /** What a device has besides what stands for it, such as the second camera of a recorder. */
  more: FoundDevice[];
  /** Doorbells and others that only tell when something happens, each with the entity that does. */
  moments: FoundDevice[];
  /** Devices in the settings that the Home Map has no place for. */
  unseen: Device[];
  /** Switches of devices that are nothing else, such as plugs. */
  switches: string[];
  maps: RobotMaps;
}

/**
 * Whether a room's own thermostat does all that this one can: it drives this radiator, or heats the same room. A cooler
 * beside a radiator can do more, so it is named.
 */
function isCovered(hass: SetupHass, home: Home, id: string) {
  const does = (thermostat: string) => [attrOf(hass, thermostat, 'hvac_modes') ?? []].flat().map(String)
    .flatMap((mode) => (mode === 'heat_cool' ? ['heat', 'cool'] : mode === 'off' || mode === 'auto' ? [] : [mode]));
  return id.startsWith('climate.') && home.rooms.some(({ area, climate }) =>
    climate && stateObj(hass, climate) && area && area === areaOf(hass, id) && does(id).every((mode) => does(climate).includes(mode)));
}

export function report(hass: SetupHass, settings: unknown, home: Home, active = true): SetupReport {
  const used = usedEntities(settings);
  const found = inventory(hass);
  const named = [...used].map(([entity, path]) => ({ entity, path }));

  const groups = lightMembers(hass, home.rooms.flatMap(({ light, moreLights }) => [...(light ? [light] : []), ...moreLights]));
  const lamps = lightMembers(hass, lampsOnPlan(home).flatMap(({ lights }) => lights));
  const exists = (id: string) => !!stateObj(hass, id);

  // Any of its entities may stand for a device of no kind. A lamp with a fan in it is in use only as a lamp.
  const shown = ({ entities }: FoundDevice) => devicesOf(home, 'other').some(({ entity }) => entities.some(({ id }) => id === entity));
  // Of a device that is several things, each counts for itself.
  const several = new Set(found.filter(({ id }, i) => found.findIndex((other) => other.id === id) !== i).map(({ id }) => id));
  const inUse = (device: FoundDevice) => {
    if (device.kind === 'other') return used.has(device.entity!) || shown(device);
    return several.has(device.id) && device.entity ? used.has(device.entity) : device.entities.some(({ id }) => used.has(id));
  };
  const moduleNow = (device: FoundDevice) => home.devices.find((d) => d.entity === device.entity);
  const { own, nowhere } = privateModules(hass, settings, home, active);
  // What the home made for a device knows better than any of the project's.
  const hasOwn = (device: FoundDevice) => own.some(({ devices }) => devices.some((d) => d === moduleNow(device)));
  const roomOf = (device: FoundDevice) => home.rooms.find(({ area }) => area && area === device.area)?.id;
  const settled = found.filter(inUse);
  // An area may name its own thermometer, which is in no setting.
  const onScreen = new Set([...used.keys(), ...home.rooms.flatMap(({ temperature, humidity }) => [temperature, humidity])]);
  /** No screen shows a part of it. */
  const isUnused = (device: FoundDevice) => isDevice(hass, device) && !device.entities.some(({ id }) => onScreen.has(id));
  return {
    settings,
    missing: readHome(settings, { areas: hass.areas }).missing,
    gone: named.filter(({ entity }) => !exists(entity)),
    unavailable: named.filter(({ entity }) => stateOf(hass, entity) === 'unavailable' && exists(entity)),
    notOnPlan: home.floors.length ? groups.filter((id) => !lamps.includes(id) && exists(id)) : [],
    notInRooms: lamps.filter((id) => !groups.includes(id) && exists(id)),
    sharedLights: [...new Set(home.lit.map(({ light }) => light))].flatMap((light) => {
      const names = home.lit.filter((room) => room.light === light).map(({ name }) => name);
      return names.length > 1 ? `${names.join(', ')}: ${light}` : [];
    }),
    roomless: roomEntities(hass).filter((id) => !used.has(id) && !groups.includes(id) && !lamps.includes(id) && !isCovered(hass, home, id)),
    mixed: mixedIn(hass, home.devices),
    restarts: devicesOf(home, 'appliance').flatMap((device) =>
      Object.values(device.entities ?? {}).filter((entity) => isRestart(hass, entity)).map((entity) => ({ device, entity }))),
    addable: found.filter((device) => device.kind && !inUse(device)).map((device) => ({ device, room: roomOf(device) })),
    better: settled.filter((device) => {
      const now = moduleNow(device);
      return device.module && !hasOwn(device) && now && (now as { module?: string }).module !== device.module;
    }),
    basics: settled.filter((device) => device.support === 'basics' && !hasOwn(device) && ['vacuum', 'appliance'].includes(device.kind ?? '')),
    own, nowhere,
    unclear: found.filter((device) => device.unclear && !inUse(device)),
    leftOut: found.filter((device) => ['readings', 'player'].includes(whyNot(device) ?? '') && isUnused(device)).flatMap((device) => {
      const as = asOther(device);
      return as ? [{ device, as }] : [];
    }),
    more: settled.flatMap((device) => moreOf(hass, device)).filter(({ entity }) => !used.has(entity!)),
    moments: found.filter((device, i) => isDevice(hass, device) && found.findIndex(({ id }) => id === device.id) === i).flatMap((device) =>
      momentsOf(device).filter((id) => !used.has(id)).map((id): FoundDevice => ({ ...device, kind: 'other', entity: id, support: 'basics', roles: {} }))),
    unseen: home.floors.length ? home.devices.filter((device) => isNowhere(home.tabs, device)) : [],
    switches: found.flatMap(({ switches = [] }) => switches.filter((id) => !used.has(id))),
    maps: robotMaps(hass, home),
  };
}

const label = (d: FoundDevice) => `${d.name}${d.manufacturer ? ` (${[d.manufacturer, d.model].filter(Boolean).join(' ')})` : ''}`;
/** The settings for a device that was found, as far as Home Assistant tells. */
export const settingsFor = ({ kind, entity, module, roles, tab, type }: FoundDevice, room?: string) => ({
  kind, ...(type && { type }), ...(room && { room }), ...(tab && { tab }), entity,
  ...(module && { module }), ...(Object.keys(roles).length && { entities: roles }),
});

/** What can be added with one tap, and what is said about each. */
const offered = (some: readonly { as: FoundDevice; line: string }[]) => ({
  lines: some.map(({ line }) => line), remedy: { devices: some.map(({ as, line }) => ({ entity: as.entity!, name: line })) },
});
/** What a device without a kind says, and the tab where it could go. */
function readingsLine(device: FoundDevice, { tab }: FoundDevice) {
  const namesOf = ownNames(device), names = readingsOf(device).slice(0, 3).map((one) => humanize(namesOf(one)[0]!)).join(', ');
  return `${label(device)}: ${names}${tab ? `. ${say('For the tab {tab}', { tab: say(tab === 'energy' ? 'Energy' : 'Security') })}` : ''}`;
}

function privateLine({ id, devices, films, replaces }: PrivateReport) {
  const users = [...devices.map(({ name }) => name), ...(films ? [say('the film menu')] : [])];
  const use = users.length ? say('{id}: used by {users}', { id, users: users.join(', ') }) : say('{id}: no device asks for it', { id });
  return replaces ? `${use}. ${say('The cards have this module too. Delete yours when theirs does all you need')}` : use;
}

/** `repair`: something in the settings leads nowhere. `away`: it is there and doesn't answer now. `more`: it works, and could do more. */
export type Matter = 'repair' | 'away' | 'more';

/** An entity that the settings name, and where. */
type Named = SetupReport['gone'][number];
const namedLines = (entities: Named[]) => ({ entities, lines: entities.map(({ entity, path }) => `${entity} (${path})`) });

/** What somebody can do about it on the page at once: add the devices, choose which machine one is, or put the lights on the plan. */
export type Remedy = { devices: { entity: string; name: string }[] } | { machines: { id: string; name: string }[] } | { form: 'plan' };

interface Part {
  title: string; heading: string; matter: Matter; lines: string[]; told?: string[] | undefined; entities?: Named[] | undefined; remedy?: Remedy | undefined;
}

/**
 * The report as short paragraphs, each a heading and its lines, what needs somebody first. Empty ones are left out. `entities`: what the lines
 * are about, for a screen that says it in other words. `told` and `heading`: the lines and the title for an LLM, without a name or a text that somebody wrote.
 */
export function reportLines(r: SetupReport): Part[] {
  const [players, readings] = [r.leftOut.filter(({ as }) => as.kind === 'player'), r.leftOut.filter(({ as }) => as.kind !== 'player')];
  const parts: { title: Word; matter?: Matter; lines: string[]; told?: string[]; entities?: Named[]; remedy?: Remedy }[] = [
    {
      title: 'Add to the settings', matter: 'repair', lines: r.missing.map(({ path, message }) => `${path} ${message}`),
      told: r.missing.map((one) => problemLine(one, r.settings)),
    },
    { title: 'A robot’s map has changed, so it may clean the wrong room', matter: 'repair', lines: r.maps.changed, told: r.maps.moved },
    {
      title: 'Not in Home Assistant', matter: 'repair', ...namedLines(r.gone),
      told: r.gone.map(({ entity, path }) => `${entity} (${plainPath(path, r.settings)})`),
    },
    {
      title: 'Two machines in one device. The buttons of the other one are left out until one is chosen', matter: 'repair',
      lines: r.mixed.map(({ device, entity, other }) => say('{name}: {entity} belongs to {other}', { name: device.name, entity, other })),
      told: r.mixed.map(({ device, entity }) => `${device.entity}: ${entity}`),
      remedy: { machines: [...new Set(r.mixed.map(({ device }) => device))] },
    },
    {
      title: 'A button that starts the device itself anew, and no program. It is left out', matter: 'repair',
      lines: r.restarts.map(({ device, entity }) => `${device.name}: ${entity}`),
      told: r.restarts.map(({ device, entity }) => `${device.entity}: ${entity}`), remedy: { devices: r.restarts.map(({ device }) => device) },
    },
    {
      title: 'Private modules that don’t work. Their devices work as without them', matter: 'repair',
      lines: r.own.flatMap(({ id, trouble }) => (trouble ? `${id}: ${trouble}` : [])),
      told: r.own.flatMap(({ trouble }, i) => (trouble ? `modules[${i}]` : [])),
    },
    {
      title: 'Ask for a module that is nowhere', matter: 'repair',
      lines: r.nowhere.map(({ name, module }) => `${name}: "${module}"`),
      told: r.nowhere.map(({ entity }) => entity ?? 'films.module'),
    },
    { title: 'Unavailable right now', matter: 'away', ...namedLines(r.unavailable) },
    { title: 'Rooms with the same light. A tap on one switches the other too', lines: r.sharedLights },
    { title: 'Lights that are not on the plan', lines: r.notOnPlan, remedy: { form: 'plan' } },
    { title: 'Lamps on the plan that are in no room’s light', lines: r.notInRooms },
    { title: 'Lights and thermostats in no room', lines: r.roomless },
    { title: 'Can do more with a module', lines: r.better.map((d) => `${label(d)}: "module": "${d.module}"`) },
    { title: 'Works with the basics. A module would bring the rest', lines: r.basics.map(label) },
    { title: 'Private modules', lines: r.own.filter(({ trouble }) => !trouble).map(privateLine) },
    { title: 'On a robot’s map, and no room here', lines: r.maps.spare },
    { title: 'Set this, to be warned when a robot makes another map', lines: r.maps.unmarked },
    {
      title: 'Could be added', lines: r.addable.map(({ device, room }) => `${label(device)}: ${JSON.stringify(settingsFor(device, room))}`),
      remedy: { devices: r.addable.map(({ device }) => ({ entity: device.entity!, name: label(device) })) },
    },
    { title: 'A washer, dryer or dishwasher?', lines: r.unclear.map(label) },
    {
      title: 'Only in the list of all devices. With a room, a place on the plan or a tab the map has them too', lines: r.unseen.map(({ name }) => name),
    },
    { title: 'More of a device that is here already', ...offered(r.more.map((as) => ({ as, line: `${label(as)}: ${as.entity!}` }))) },
    { title: 'Only readings, on no screen yet', ...offered(readings.map(({ device, as }) => ({ as, line: readingsLine(device, as) }))) },
    { title: WHY.moments, ...offered(r.moments.map((as) => ({ as, line: `${label(as)}: ${as.entity!}` }))) },
    { title: 'Players of no type. Many are only a window into another one', ...offered(players.map(({ device, as }) => ({ as, line: label(device) }))) },
    { title: 'Switches on no screen. One can be a button in actions, or a light of a room', lines: r.switches },
  ];
  return parts.filter(({ lines }) => lines.length).map(({ title, matter = 'more', ...found }) =>
    ({ title: say(title), heading: saidPlainly(() => say(title)), matter, ...found }));
}
