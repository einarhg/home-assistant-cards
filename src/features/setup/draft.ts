// First settings for a home, from what Home Assistant knows: areas become rooms, devices get their module and entities.
// It guesses where it has to, and says what somebody should look at (first/issues.ts). A floor plan needs a picture (docs/floor-plan.md).

import { areaOf, stateObj } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import type { DeviceSettings, RoomSettings, Settings } from '../../home/settings.ts';
import { usedEntities } from '../../home/used.ts';
import { questionOf } from './first/issues.ts';
import type { Issue } from './first/issues.ts';
import { inventory, roomEntities, vehicleEntities } from './inventory.ts';
import type { FoundDevice, SetupHass } from './inventory.ts';
import { isDevice, whyNot } from './left-out.ts';
import type { Why } from './left-out.ts';
import { settingsFor } from './report.ts';

type AnyDevice = DeviceSettings[keyof DeviceSettings];
type Area = NonNullable<NonNullable<SetupHass['areas']>[string]>;

/** Letters that are not a letter with an accent. */
const LETTERS: Record<string, string> = { ð: 'd', þ: 'th', æ: 'ae', ø: 'o', ß: 'ss', ł: 'l' };
const plainId = (text: string) => text.toLowerCase().replace(/[ðþæøßł]/g, (c) => LETTERS[c]!).normalize('NFD').replace(/\p{M}/gu, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  // An ID starts with a letter: "2nd bedroom" is bedroom-2nd.
  .replace(/^(\d[a-z0-9]*)-(.*[a-z].*)$/, '$2-$1').replace(/^[^a-z]+/, '');
/** `other`: what to go by when the name has no plain letters. */
export function idFrom(text: string, taken: ReadonlySet<string> = new Set(), other = '') {
  const id = plainId(text) || plainId(other) || 'item';
  let n = 1;
  while (taken.has(n > 1 ? `${id}-${n}` : id)) n++;
  return n > 1 ? `${id}-${n}` : id;
}

/** Each with an ID from its name. One that has an ID keeps it, whatever it is called later: something may go by it. */
export function withIds<T extends { id?: string; name?: string }>(items: readonly T[], reserved: readonly string[] = []): T[] {
  const taken = new Set([...reserved, ...items.flatMap(({ id }) => id ?? [])]);
  return items.map((item) => {
    if (item.id || !item.name) return item;
    const id = idFrom(item.name, taken);
    taken.add(id);
    return { ...item, id };
  });
}

/** What Home Assistant knows, asked by entity ID. */
function lookup(hass: SetupHass) {
  const ids = Object.keys(hass.states ?? {}).sort();
  const deviceOf = (id: string) => hass.entities?.[id]?.device_id || undefined;
  const members = (id: string) => {
    const list = stateObj(hass, id)?.attributes?.entity_id;
    return Array.isArray(list) ? list.map(String) : [];
  };
  const classOf = (id: string) => String(stateObj(hass, id)?.attributes?.device_class ?? '');
  const vehicles = vehicleEntities(hass);
  // A light that shows whether a plug is on, or the temperature of a chip or a car, is no light or temperature of the room.
  const isHidden = (id: string) => !!(hass.entities?.[id]?.hidden || hass.entities?.[id]?.entity_category) || vehicles.has(id);
  return {
    ids, of: (domain: string) => ids.filter((id) => id.startsWith(domain + '.')), areaOf: (id: string) => areaOf(hass, id),
    deviceOf, members, classOf, isHidden,
  };
}
type Lookup = ReturnType<typeof lookup>;
type Ask = (issue: Issue) => void;

/** The light that stands for a room, and the ones beside it. */
function roomLights({ of, areaOf, members }: Lookup, area: string, lights: string[]) {
  // The biggest group: one in this area, or one without an area whose lights are all in it.
  // Also a hidden one: people hide the groups that they only use on dashboards.
  const belongs = (id: string) => (areaOf(id) ? areaOf(id) === area : members(id).every((member) => areaOf(member) === area));
  const [group] = of('light').filter((id) => members(id).length && belongs(id)).sort((a, b) => members(b).length - members(a).length);
  const light = group ?? lights[0];
  const covered = new Set(group && members(group));
  return { group, light, more: lights.filter((id) => id !== light && !covered.has(id) && !members(id).length) };
}

/** `room`: the ID that it gets. */
function roomFrom(known: Lookup, area: string, about: Area, ask: Ask, room = area): RoomSettings {
  const { ids, areaOf, deviceOf, classOf, isHidden } = known, { name } = about;
  const own = ids.filter((id) => areaOf(id) === area && !isHidden(id));
  const pick = (domain: string, ...classes: string[]) =>
    own.filter((id) => id.startsWith(domain + '.') && (!classes.length || classes.includes(classOf(id))));
  const lights = pick('light');
  const { group, light, more } = roomLights(known, area, lights);
  if (!lights.length) ask({ kind: 'no-light', room, name });
  if (lights.length > 1 && !group) ask({ kind: 'light-choice', room, name, entities: lights });
  // A sensor for the room measures both. A thermostat's or a plug's own temperature comes last.
  const measures = (id: string, what: string) => pick('sensor', what).some((other) => other !== id && deviceOf(other) === deviceOf(id));
  const best = (what: string, other: string) => pick('sensor', what).sort((a, b) => Number(measures(b, other)) - Number(measures(a, other)))[0];
  const temperature = about.temperature_entity_id ? undefined : best('temperature', 'humidity');
  const humidity = about.humidity_entity_id ? undefined : best('humidity', 'temperature');
  const sensors = pick('sensor', 'temperature');
  if (temperature && sensors.length > 1) ask({ kind: 'temperature-choice', room, name, taken: temperature, entities: sensors });
  const [climate, ...others] = pick('climate');
  if (climate && others.length) ask({ kind: 'climate-choice', room, name, taken: climate, entities: [climate, ...others] });
  const presence = pick('binary_sensor', 'occupancy', 'presence', 'motion');
  return {
    area, ...(light && { light }), ...(more.length && { more_lights: more }), ...(temperature && { temperature }), ...(humidity && { humidity }),
    ...(climate && { climate }), ...(presence.length && { presence }),
  };
}

/** What an area has for a room, as a first guess. */
export function roomForArea(hass: SetupHass, area: string): RoomSettings | undefined {
  const about = hass.areas?.[area];
  return about ? roomFrom(lookup(hass), area, about, () => {}) : undefined;
}

/** The devices a card has something for, and the people. `roomOf`: the rooms by their area. */
function devicesFrom(hass: SetupHass, { of }: Lookup, roomOf: ReadonlyMap<string, string>, inRooms: (device: FoundDevice) => boolean, ask: Ask) {
  const devices: AnyDevice[] = [];
  const taken = new Set<string>();
  const add = (name: string, device: Record<string, unknown>) => {
    const id = idFrom(name, taken);
    taken.add(id);
    devices.push({ id, name, ...device } as unknown as AnyDevice);
    return id;
  };
  const all = inventory(hass);
  const found = all.filter(({ kind }) => kind);
  const named = (some: readonly FoundDevice[]) => ({ found: some.map(({ id }) => id), names: some.map(({ name }) => name) });
  const unclear = all.filter((device) => device.unclear);
  /** The devices of a kind that the settings have now. */
  const ofKind = (kind: AnyDevice['kind']) => {
    const some = devices.filter((device) => device.kind === kind);
    return { devices: some.map(({ id }) => id), names: some.map(({ name, id }) => name ?? id) };
  };
  if (unclear.length) ask({ kind: 'appliance-type', ...named(unclear) });
  const library = found.filter(({ kind, module }) => kind === 'player' && module);
  /** The same speaker, as the library has it: called the same, or in the same area. */
  const inLibrary = ({ name, area }: FoundDevice) =>
    library.some((one) => one.name.toLowerCase() === name.toLowerCase() || (!!area && one.area === area));
  for (const device of found) {
    // A speaker that the music library plays on too would be there twice. Any other one stays.
    if (device.kind === 'player' && !device.module && inLibrary(device)) continue;
    const { name, type, unsure } = device, id = add(name, settingsFor(device, device.area && roomOf.get(device.area)));
    if (device.kind === 'appliance') {
      ask({ kind: 'appliance-waiting', device: id, name, type: type! });
      if (unsure) ask({ kind: 'appliance-buttons', device: id, name, entities: unsure });
    } else if (device.kind === 'vacuum') ask({ kind: 'robot-rooms', device: id, name });
  }
  const [doors, speakers, leaks, others] = [ofKind('door'), ofKind('player'), ofKind('leak'), ofKind('other')];
  if (doors.devices.length) ask({ kind: 'doors-inside', ...doors });
  if (speakers.devices.length > 1) ask({ kind: 'main-speaker', ...speakers });
  if (leaks.devices.length) ask({ kind: 'leaks', ...leaks });
  if (others.devices.length) ask({ kind: 'others', ...others });
  // Nothing that somebody owns just isn't there: what the cards have no kind for is asked about too.
  const quiet = (why: Why) => all.filter((device) => isDevice(hass, device) && whyNot(device) === why && !inRooms(device));
  for (const why of ['readings', 'moments'] as const) if (quiet(why).length) ask({ kind: why, ...named(quiet(why)) });
  const people = of('person');
  for (const entity of people) {
    const name = String(stateObj(hass, entity)?.attributes?.friendly_name ?? entity.slice('person.'.length));
    add(name.split(' ')[0]!, { kind: 'person', entity });
  }
  if (people.length > 1) ask({ kind: 'people', ...ofKind('person') });
  return devices;
}

export interface FirstDraft {
  settings: Settings;
  /** What somebody should look at, with all that each is about. */
  issues: Issue[];
  /** The same as lines of text. */
  readonly questions: string[];
}

export function draft(hass: SetupHass): FirstDraft {
  const known = lookup(hass);
  const issues: Issue[] = [];
  const ask = (issue: Issue) => { issues.push(issue); };
  const rooms: Settings['rooms'] = {};
  const roomOf = new Map<string, string>();
  for (const [area, about] of Object.entries(hass.areas ?? {})) {
    if (!about) continue;
    const id = idFrom(about.name, new Set(Object.keys(rooms)), area);
    rooms[id] = roomFrom(known, area, about, ask, id);
    roomOf.set(area, id);
  }
  const homeless = roomEntities(hass).filter((id) => !known.areaOf(id));
  if (!roomOf.size) ask({ kind: 'no-areas' });
  if (homeless.length) ask({ kind: 'unplaced', entities: homeless });
  const taken = usedEntities(rooms);
  const areaOwn = Object.values(hass.areas ?? {}).flatMap((about) => [about?.temperature_entity_id, about?.humidity_entity_id]);
  const devices = devicesFrom(hass, known, roomOf, ({ entities }) => entities.some(({ id }) => taken.has(id) || areaOwn.includes(id)), ask);
  const [weather] = known.of('weather');
  const scripts = known.of('script');
  if (scripts.length) ask({ kind: 'scripts', entities: scripts });
  ask({ kind: 'outdoor' });
  ask({ kind: 'picture' });
  const settings = {
    version: 2, ...(weather && { home: { weather } }), rooms, ...(devices.length && { devices }),
    ...(Object.values(rooms).some(({ light }) => light)
      && { actions: [{ name: say('All off [button]'), icon: 'mdi:power', run: 'lights-off', message: say('Off requested') }] }),
  } as Settings;
  return { settings, issues, get questions() { return issues.map(questionOf); } };
}
