// What somebody can answer to the issues of a first version, one thing at a time, and what the settings are after it. An answer is in the settings
// themselves and nowhere else: whatever else changes them, a form or the JSON editor, the items here follow.

import { say } from '../../../core/say.ts';
import type { DeviceSettings, RoomSettings, Settings } from '../../../home/settings.ts';
import { idFrom } from '../draft.ts';
import { entityName, entitySays } from '../entities.ts';
import { deviceName, roomName } from '../fields/words.ts';
import { inventory } from '../inventory.ts';
import type { FoundDevice, SetupHass } from '../inventory.ts';
import { asOther } from '../left-out.ts';
import { settingsFor } from '../report.ts';
import type { Issue } from './issues.ts';

type Device = DeviceSettings[keyof DeviceSettings];
export type GroupId = 'place' | 'rooms' | 'devices' | 'home';
export interface Choice {
  value: string;
  name: string;
  /** It is picked, or ticked. */
  on: boolean;
  /** Why it can't be picked. */
  off?: string;
}
/** One thing to decide. */
export interface Item {
  /** The same as long as the draft lives. */
  key: string;
  group: GroupId;
  title: string;
  /** What is asked, or what it says now. */
  about?: string | undefined;
  /** What tells it from another one with this name. Only there where two have the same. */
  which?: string;
  /** What becomes of it while nobody answers. */
  effect: string;
  /** One of these, any of them, or a page of the settings where it is done. */
  pick?: Choice[];
  ticks?: Choice[];
  opens?: { label: string; data: Record<string, string> };
  /** The settings have an answer that nobody has to confirm. */
  isAnswered: boolean;
  /** The settings are fine as they are, if somebody says so. */
  mayStay: boolean;
}
/** What the review is about. `made`: the settings as they were made, which have each device that somebody unticks. */
export interface Subject { hass: SetupHass; settings: Settings; made: Settings; issues: readonly Issue[] }

const devicesOf = ({ devices = [] }: Settings) => devices as Device[];
const withDevices = (settings: Settings, devices: readonly Device[]): Settings => {
  const { devices: _, ...rest } = settings;
  return devices.length ? { ...rest, devices } as Settings : rest as Settings;
};

/** The room that has a light or a thermostat. */
export const roomWith = (settings: Settings, entity: string) => Object.entries(settings.rooms).find(([, { light, more_lights: more = [], climate }]) =>
  light === entity || climate === entity || more.includes(entity))?.[0];

/** A light or a thermostat in another room, or in none. The first light of a room stands for it, and the others are beside it. */
export function placed(settings: Settings, entity: string, room: string): Settings {
  const rooms = Object.fromEntries(Object.entries(settings.rooms).map(([id, { light, more_lights: more = [], climate, ...rest }]): [string, RoomSettings] => {
    const all = [light, ...more].filter((one) => one !== undefined && one !== entity) as string[];
    const heats = climate === entity ? undefined : climate, isHere = id === room;
    const [first, ...others] = isHere && !entity.startsWith('climate.') ? [...all, entity] : all;
    const heat = isHere && entity.startsWith('climate.') ? entity : heats;
    return [id, { ...rest, ...(first && { light: first }), ...(others.length && { more_lights: others }), ...(heat && { climate: heat }) }];
  }));
  return { ...settings, rooms };
}

const without = <T extends object>(from: T, key: keyof T): T => {
  const { [key]: _, ...rest } = from;
  return rest as T;
};
/** Of these devices only `id` has it. '' for none. */
const onlyOne = (settings: Settings, ids: readonly string[], key: string, id: string) => withDevices(settings, devicesOf(settings).map((device) =>
  (!ids.includes(device.id) ? device : device.id === id ? { ...device, [key]: true } as Device : without(device, key as keyof Device))));

function withTick(settings: Settings, id: string, key: string, on: boolean) {
  return withDevices(settings, devicesOf(settings).map((device) => (device.id !== id ? device : on ? { ...device, [key]: true } as Device
    : without(device, key as keyof Device))));
}
/** A device goes, or comes back as it was made, to its old place among the others. */
function kept({ settings, made }: Subject, id: string, on: boolean) {
  const now = devicesOf(settings);
  if (!on) return withDevices(settings, now.filter((device) => device.id !== id));
  if (now.some((device) => device.id === id)) return settings;
  const order = devicesOf(made).map((device) => device.id), device = devicesOf(made).find((one) => one.id === id);
  if (!device) return settings;
  const next = now.findIndex((one) => order.indexOf(one.id) > order.indexOf(id));
  return withDevices(settings, next < 0 ? [...now, device] : [...now.slice(0, next), device, ...now.slice(next)]);
}

const foundBy = (hass: SetupHass, id: string) => inventory(hass).find((device) => device.id === id);
/** What a device of Home Assistant would be in the settings. */
const offerFor = (hass: SetupHass, id: string, type = '') => {
  const device = foundBy(hass, id);
  return !device ? undefined : type ? { ...device, kind: 'appliance' as const, type: type as FoundDevice['type'] } : asOther(device);
};
function added({ settings }: Subject, device: FoundDevice) {
  const room = Object.entries(settings.rooms).find(([, { area }]) => area && area === device.area)?.[0], all = devicesOf(settings);
  const id = idFrom(device.name, new Set(all.map((one) => one.id)));
  return withDevices(settings, [...all, { id, name: device.name, ...settingsFor(device, room) } as unknown as Device]);
}
const withoutEntity = (settings: Settings, entity?: string) => withDevices(settings, devicesOf(settings).filter((one) => one.entity !== entity));

const entitiesOf = (device: Device): Record<string, string> => ('entities' in device && device.entities as Record<string, string>) || {};
/** Of two with one name in a list each has its ID beside it. */
const withIds = <T extends { name: string }>(list: readonly T[], idOf: (one: T) => string) => list.map((one) =>
  (list.some((other) => other !== one && other.name === one.name) ? { ...one, name: `${one.name} (${idOf(one)})` } : one));
/** The device that an entity is of, where that has another name. */
const partOf = (hass: SetupHass, id: string) => {
  const device = hass.devices?.[hass.entities?.[id]?.device_id ?? ''], name = device?.name_by_user ?? device?.name ?? undefined;
  return name === entityName(hass, id) ? undefined : name;
};

const MACHINES = () => [['washer', say('Washer')], ['dryer', say('Dryer')], ['dishwasher', say('Dishwasher')]] as const;
/** What is asked of a room by one entity, and where the settings have it. */
const OF_ROOM = { 'temperature-choice': 'temperature', 'climate-choice': 'climate' } as const;

/** An item with what could tell it from another one of its name: best where it is or what it is part of, and at last its ID. */
type Made = Item & { places?: (string | undefined)[]; id?: string };

/** The things to decide in an issue. One with many entities has one for each, all of them. */
function itemsFor(subject: Subject, issue: Issue): Made[] {
  const { hass, settings, made } = subject, all = devicesOf(settings);
  const rooms = withIds(Object.keys(settings.rooms).map((id) => ({ id, name: roomName(settings, hass.areas, id) })), ({ id }) => id);
  const entityChoice = (id: string, on: boolean) => ({ value: id, name: [entityName(hass, id), entitySays(hass, id)].filter(Boolean).join(' · '), on });
  const deviceAt = (id: string) => all.findIndex((device) => device.id === id);
  const openDevice = (id: string) => ({ label: say('Open the device'), data: { 'data-a': 'devices', 'data-n': String(deviceAt(id)) } });
  const openRoom = (id: string, topic: string) => ({ label: say('Open the room'), data: { 'data-a': 'room', 'data-room': id, 'data-topic': topic } });
  const entityChoices = (ids: readonly string[], now: string | undefined) =>
    withIds([...new Set([...ids, ...(now ? [now] : [])])].map((id) => entityChoice(id, now === id)), ({ value }) => value);
  const deviceTicks = (some: readonly Device[], isOn: (device: Device) => boolean) =>
    withIds(some.map((device) => ({ value: device.id, name: deviceName(device), on: isOn(device) })), ({ value }) => value);
  const one = (item: Omit<Made, 'key' | 'isAnswered' | 'mayStay'> & Partial<Item>, about = ''): Made =>
    ({ key: `${issue.kind}/${about}`, isAnswered: false, mayStay: true, id: about, ...item });
  /** What tells a device of the settings from another one. */
  const placeOf = ({ room, entity }: Device) => ({ places: [room && roomName(settings, hass.areas, room)], id: entity });
  const room = 'room' in issue ? settings.rooms[issue.room] : undefined;
  // What it was about is gone from the draft: there is nothing to decide any more.
  if ('room' in issue && !room) return [];
  if ('device' in issue && deviceAt(issue.device) < 0) return [];
  switch (issue.kind) {
    case 'unplaced': return issue.entities.map((id) => {
      const at = roomWith(settings, id), isHeat = id.startsWith('climate.');
      const pick = rooms.map(({ id: value, name }) => {
        const has = isHeat && value !== at && !!settings.rooms[value]!.climate;
        return { value, name, on: value === at, ...(has && { off: say('has a thermostat') }) };
      });
      const known = { title: entityName(hass, id), about: entitySays(hass, id), places: [partOf(hass, id)] };
      const item = { group: 'place' as const, ...known, isAnswered: !!at, mayStay: false };
      // A list without a room to pick would only look like a choice.
      if (!rooms.length) return one({ ...item, effect: say('Add a room first. Until then it is on no screen.') }, id);
      if (pick.every(({ off }) => off)) return one({ ...item,
        effect: say('Every room already has a thermostat. Add a room for this one, or it is on no screen.'),
        opens: { label: say('Add room'), data: { 'data-a': 'room' } } }, id);
      return one({ ...item, pick, effect: say(isHeat ? 'In no room, its temperature is on no screen.' : 'In no room, it is on no screen.') }, id);
    });
    case 'no-areas': return [one({ group: 'rooms', title: say(rooms.length ? 'Rooms' : 'No rooms yet'), isAnswered: rooms.length > 0, mayStay: false,
      effect: say('Home Assistant has no areas. Add a room here, or make the areas there first and begin again.'),
      opens: { label: say('Add room'), data: { 'data-a': 'room' } } })];
    case 'no-light': return [one({ group: 'rooms', title: issue.name, about: say('No light was found'), isAnswered: !!room!.light,
      effect: say('Without a light it shows its other devices and readings.'), opens: openRoom(issue.room, 'lights') }, issue.room)];
    case 'light-choice': return [one({ group: 'rooms', title: issue.name, about: say('Which light stands for the room?'),
      effect: say('The others stay beside it. All of them go with the room’s power button.'),
      mayStay: !!room!.light, pick: entityChoices(issue.entities, room!.light) }, issue.room)];
    case 'temperature-choice': case 'climate-choice': return [one({ group: 'rooms', title: issue.name, mayStay: !!room![OF_ROOM[issue.kind]],
      about: say(issue.kind === 'climate-choice' ? 'Which thermostat counts?' : 'Which temperature sensor counts?'), effect: say('The first one was taken.'),
      pick: entityChoices(issue.entities, room![OF_ROOM[issue.kind]]) }, issue.room)];
    case 'appliance-type': return issue.found.map((id, i) => {
      const { entity, area } = foundBy(hass, id) ?? {}, now = all.find((device) => device.kind === 'appliance' && device.entity === entity);
      return one({ group: 'devices', title: issue.names[i]!, about: say('A washer, dryer or dishwasher?'), isAnswered: !!now,
        effect: say('Left out until somebody says what it is.'), places: [hass.areas?.[area ?? '']?.name], id: entity ?? id,
        pick: MACHINES().map(([value, name]) => ({ value, name, on: !!now && 'type' in now && now.type === value })) }, id);
    });
    case 'appliance-waiting': return [one({ ...placeOf(all[deviceAt(issue.device)]!), group: 'devices', title: issue.name,
      about: say('Is the finished load still inside?'),
      isAnswered: 'waiting' in all[deviceAt(issue.device)]!,
      effect: say('Without a helper nothing says that a finished load waits.'), opens: openDevice(issue.device) }, issue.device)];
    case 'appliance-buttons': return [one({ ...placeOf(all[deviceAt(issue.device)]!), group: 'devices', title: issue.name,
      about: say('Which of its buttons start, pause or stop it?'),
      isAnswered: Object.values(entitiesOf(all[deviceAt(issue.device)]!)).some((id) => issue.entities.includes(id)),
      effect: say('None was taken: their names don’t say it clearly.'), opens: openDevice(issue.device) }, issue.device)];
    case 'robot-rooms': return [one({ ...placeOf(all[deviceAt(issue.device)]!), group: 'devices', title: issue.name, about: say('Which rooms may it clean?'),
      isAnswered: 'rooms' in all[deviceAt(issue.device)]!,
      effect: say('Without their numbers it cleans everywhere, and no single room.'), opens: openDevice(issue.device) }, issue.device)];
    case 'doors-inside': return [one({
      group: 'devices', title: say('Doors inside the home'), effect: say('An open door is a warning, unless it is ticked here.'),
      ticks: deviceTicks(all.filter(({ id }) => issue.devices.includes(id)), (device) => 'inside' in device && !!device.inside),
    })];
    case 'main-speaker': {
      const speakers = all.filter(({ id }) => issue.devices.includes(id)), main = speakers.find((device) => 'main' in device && device.main) ?? speakers[0];
      return speakers.length < 2 ? [] : [one({ group: 'devices', title: say('Main speaker'), effect: say('That one is on the map and the room panels.'),
        pick: deviceTicks(speakers, (device) => device === main) })];
    }
    case 'leaks': case 'others': case 'people': {
      const words = {
        leaks: [say('Leak detectors'), say('One that notices rain doesn’t belong here.')], others: [say('Devices to show'), say('Each says what it is doing.')],
        people: [say('People'), say('The cards say who is at home.')],
      }[issue.kind];
      return [one({ group: issue.kind === 'people' ? 'home' : 'devices', title: words[0]!, effect: words[1]!,
        ticks: deviceTicks(devicesOf(made).filter(({ id }) => issue.devices.includes(id)), ({ id }) => deviceAt(id) >= 0) })];
    }
    case 'readings': case 'moments': return [one({
      group: 'devices', title: say(issue.kind === 'readings' ? 'Only has readings' : 'Only tell when something happens'),
      effect: say('Left out. What you tick is added.'),
      ticks: withIds(issue.found.map((id, i) => {
        const entity = offerFor(hass, id)?.entity;
        return { value: id, name: issue.names[i]!, on: !!entity && all.some((device) => device.entity === entity) };
      }), ({ value }) => foundBy(hass, value)?.entity ?? value),
    })];
    case 'scripts': return [one({ group: 'home', title: say('Scripts as buttons'), effect: say('Left out. What you tick gets a button on the map.'),
      ticks: withIds(issue.entities.map((id) => ({ value: id, name: entityName(hass, id), on: !!settings.actions?.some(({ run }) => run === id) })),
        ({ value }) => value) })];
    case 'outdoor': return rooms.length ? [one({ group: 'home', title: say('Balcony, terrace or garden'),
      isAnswered: rooms.some(({ id }) => settings.rooms[id]!.outdoor),
      effect: say('Its thermometer then says how warm it is outside.'),
      pick: rooms.map(({ id, name }) => ({ value: id, name, on: !!settings.rooms[id]!.outdoor })) })] : [];
    case 'picture': return [one({ group: 'home', title: say('Floor plan'), isAnswered: !!settings.plan?.floors.length,
      effect: say('The Home Map needs one. An LLM draws it best from a picture and one length that you know. The other cards work without.'),
      opens: { label: say('Draw your first floor'), data: { 'data-a': 'plan' } } })];
  }
}
/** All that there is to decide. Two of a name say which one they are: by the first thing that is different for each, and at last by their ID. */
export function itemsOf(subject: Subject): Item[] {
  const all = subject.issues.flatMap((issue) => itemsFor(subject, issue)), nameOf = ({ key, title }: Item) => `${key.slice(0, key.indexOf('/'))} ${title}`;
  const same = new Map<string, Made[]>();
  for (const item of all) same.set(nameOf(item), [...same.get(nameOf(item)) ?? [], item]);
  return all.map(({ places = [], id = '', ...item }) => {
    const twins = same.get(nameOf(item))!;
    if (twins.length < 2) return item;
    const n = places.findIndex((_, i) => new Set(twins.map((one) => one.places?.[i]).filter(Boolean)).size === twins.length);
    return { ...item, which: places[n] ?? id };
  });
}

/** The settings with an answer in them. `value`: what was picked, or ticked and is `on` now. Nothing picked takes the answer back. */
export function answered(subject: Subject, key: string, value: string, on = true): Settings {
  const { hass, settings, issues } = subject, at = key.indexOf('/'), [kind, about] = [key.slice(0, at), key.slice(at + 1)];
  const issue = issues.find((one) => one.kind === kind && (!('room' in one) || one.room === about));
  const inRoom = (id: string, change: Partial<RoomSettings>) => ({ ...settings, rooms: { ...settings.rooms, [id]: { ...settings.rooms[id], ...change } } });
  switch (issue?.kind) {
    case 'unplaced': return placed(settings, about, value);
    case 'light-choice': {
      const { light, more_lights: more = [] } = settings.rooms[about]!, rest = [light, ...more].filter((id): id is string => !!id && id !== value);
      return value ? inRoom(about, { light: value, more_lights: rest }) : settings;
    }
    case 'temperature-choice': case 'climate-choice': return value ? inRoom(about, { [OF_ROOM[issue.kind]]: value }) : settings;
    case 'appliance-type': {
      const left = withoutEntity(settings, foundBy(hass, about)?.entity), device = value ? offerFor(hass, about, value) : undefined;
      return device ? added({ ...subject, settings: left }, device) : left;
    }
    case 'doors-inside': return withTick(settings, value, 'inside', on);
    case 'main-speaker': return onlyOne(settings, issue.devices, 'main', value);
    case 'leaks': case 'others': case 'people': return kept(subject, value, on);
    case 'readings': case 'moments': {
      const device = offerFor(hass, value), left = withoutEntity(settings, device?.entity);
      return on && device ? added({ ...subject, settings: left }, device) : left;
    }
    case 'scripts': {
      const { actions = [], ...rest } = settings, others = actions.filter(({ run }) => run !== value);
      const next = on ? [...others, { name: entityName(hass, value), run: value }] : others;
      return { ...rest, ...(next.length && { actions: next }) } as Settings;
    }
    case 'outdoor': {
      const rooms = Object.fromEntries(Object.entries(settings.rooms).map(([id, room]) =>
        [id, id === value ? { ...room, outdoor: true } : without(room, 'outdoor')]));
      const { outside: _, ...home } = settings.home ?? {}, area = hass.areas?.[rooms[value]?.area ?? ''];
      const measures = !!value && !!(rooms[value]?.temperature || area?.temperature_entity_id);
      const next = { ...home, ...(measures && { outside: value }) };
      const { home: __, ...rest } = settings;
      return { ...rest, ...(Object.keys(next).length && { home: next }), rooms } as Settings;
    }
    default: return settings;
  }
}
