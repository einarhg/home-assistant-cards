// First settings for a home, from what Home Assistant knows: areas become rooms, devices get their module and entities.
// It guesses where it has to, and says what somebody should look at. A floor plan needs a picture (docs/floor-plan.md).

import { areaOf, stateObj } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import type { DeviceSettings, RoomSettings, Settings } from '../../home/settings.ts';
import { usedEntities } from '../../home/used.ts';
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
type Ask = (question: string) => void;

/** The first of many, and how many others there are. */
function some(names: readonly string[]) {
  const [first, more] = [names.slice(0, 20).join(', '), names.length - 20];
  return more > 0 ? say('{names} and {n} more', { names: first, n: more }) : first;
}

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

function roomFrom(known: Lookup, area: string, about: Area, ask: Ask): RoomSettings {
  const { ids, areaOf, deviceOf, classOf, isHidden } = known, { name } = about;
  const own = ids.filter((id) => areaOf(id) === area && !isHidden(id));
  const pick = (domain: string, ...classes: string[]) =>
    own.filter((id) => id.startsWith(domain + '.') && (!classes.length || classes.includes(classOf(id))));
  const lights = pick('light');
  const { group, light, more } = roomLights(known, area, lights);
  if (!lights.length) ask(say('{name} has no light. Is that right, and should it be shown at all?', { name }));
  if (lights.length > 1 && !group) {
    ask(say('{name}: which light stands for the room? It has {n} and no group. A light group in Home Assistant works best.', { name, n: lights.length }));
  }
  // A sensor for the room measures both. A thermostat's or a plug's own temperature comes last.
  const measures = (id: string, what: string) => pick('sensor', what).some((other) => other !== id && deviceOf(other) === deviceOf(id));
  const best = (what: string, other: string) => pick('sensor', what).sort((a, b) => Number(measures(b, other)) - Number(measures(a, other)))[0];
  const temperature = about.temperature_entity_id ? undefined : best('temperature', 'humidity');
  const humidity = about.humidity_entity_id ? undefined : best('humidity', 'temperature');
  if (temperature && pick('sensor', 'temperature').length > 1) {
    ask(say('{name}: which temperature sensor counts? Taken: {taken}', { name, taken: temperature }));
  }
  const [climate, ...others] = pick('climate');
  if (others.length) ask(say('{name}: which thermostat counts? Taken: {taken}, not {others}', { name, taken: climate!, others: others.join(', ') }));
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
  };
  const all = inventory(hass);
  const found = all.filter(({ kind }) => kind);
  const unclear = all.filter((device) => device.unclear).map(({ name }) => name);
  const namesOf = (kind: AnyDevice['kind']) => devices.filter((device) => device.kind === kind).map(({ name, id }) => name ?? id);
  if (unclear.length) {
    const names = unclear.join(', ');
    ask(say('Is one of these a washer, dryer or dishwasher: {names}? They say what they are doing, but not what they are.', { names }));
  }
  const library = found.filter(({ kind, module }) => kind === 'player' && module);
  /** The same speaker, as the library has it: called the same, or in the same area. */
  const inLibrary = ({ name, area }: FoundDevice) =>
    library.some((one) => one.name.toLowerCase() === name.toLowerCase() || (!!area && one.area === area));
  for (const device of found) {
    // A speaker that the music library plays on too would be there twice. Any other one stays.
    if (device.kind === 'player' && !device.module && inLibrary(device)) continue;
    add(device.name, settingsFor(device, device.area && roomOf.get(device.area)));
    if (device.kind === 'appliance') {
      const { name } = device;
      ask({
        washer: say('{name}: is it a washer? Should the cards remember that the finished load is still inside?', { name }),
        dryer: say('{name}: is it a dryer? Should the cards remember that the finished load is still inside?', { name }),
        dishwasher: say('{name}: is it a dishwasher? Should the cards remember that the finished load is still inside?', { name }),
      }[device.type!]);
      if (device.unsure) {
        const names = device.unsure.join(', ');
        ask(say('{name}: do any of these start, pause, stop or switch it: {names}? None was taken, because their names don’t say it clearly.',
          { name, names }));
      }
    } else if (device.kind === 'vacuum') {
      const from = say('Its page needs their numbers from the robot’s app, or areas matched in its settings in Home Assistant.');
      ask(`${say('{name}: which rooms may it clean?', { name: device.name })} ${from}`);
    }
  }
  const [doors, speakers, leaks, others] = [namesOf('door'), namesOf('player'), namesOf('leak'), namesOf('other')];
  if (doors.length) {
    const fill = { names: doors.join(', '), setting: '"inside": true' };
    ask(say('Which of these doors are inside the home: {names}? They get {setting}, so that an open one is no warning.', fill));
  }
  if (speakers.length > 1) {
    ask(say('Which is the main speaker: {names}? It gets {setting}. Now it is the first.', { names: speakers.join(', '), setting: '"main": true' }));
  }
  if (leaks.length) ask(say('Do these all notice a leak: {names}? One that notices rain doesn’t belong in the devices.', { names: leaks.join(', ') }));
  if (others.length) {
    const setting = '"entities"';
    ask([
      say('Which of these should be on the screens: {names}?', { names: others.join(', ') }),
      say('They show what they are doing, and a tap opens Home Assistant’s own details. Their {setting} can add facts and buttons.', { setting }),
    ].join(' '));
  }
  // Nothing that somebody owns just isn't there: what the cards have no kind for is asked about too.
  const quiet = (why: Why) => all.filter((device) => isDevice(hass, device) && whyNot(device) === why && !inRooms(device)).map(({ name }) => name);
  const [readings, moments] = [quiet('readings'), quiet('moments')];
  if (readings.length) {
    ask(say('These only have readings, so none was taken: {names}. Should some be on a screen? The Home Map has the tabs Security and Energy for that.',
      { names: some(readings) }));
  }
  if (moments.length) {
    const names = some(moments);
    ask(say('These tell only when something happens, like a doorbell: {names}. Should one be on a screen, with when it was?', { names }));
  }
  const people = of('person');
  for (const entity of people) {
    const name = String(stateObj(hass, entity)?.attributes?.friendly_name ?? entity.slice('person.'.length));
    add(name.split(' ')[0]!, { kind: 'person', entity });
  }
  if (people.length > 1) ask(say('Whose presence should show? Taken: everybody in Home Assistant, {n} people.', { n: people.length }));
  return devices;
}

export function draft(hass: SetupHass): { settings: Settings; questions: string[] } {
  const known = lookup(hass);
  const questions: string[] = [];
  const ask = (question: string) => { questions.push(question); };
  const rooms: Settings['rooms'] = {};
  const roomOf = new Map<string, string>();
  for (const [area, about] of Object.entries(hass.areas ?? {})) {
    if (!about) continue;
    const id = idFrom(about.name, new Set(Object.keys(rooms)), area);
    rooms[id] = roomFrom(known, area, about, ask);
    roomOf.set(area, id);
  }
  const homeless = roomEntities(hass).filter((id) => !known.areaOf(id));
  if (!roomOf.size) {
    ask(say('Home Assistant has no areas, so there are no rooms yet. Make them there first, and put the devices in them. Or name the rooms here.'));
  }
  if (homeless.length) {
    ask(say('Which rooms are these in: {names}? They have no area, so no room has them.', { names: some(homeless) }));
  }
  const taken = usedEntities(rooms);
  const areaOwn = Object.values(hass.areas ?? {}).flatMap((about) => [about?.temperature_entity_id, about?.humidity_entity_id]);
  const devices = devicesFrom(hass, known, roomOf, ({ entities }) => entities.some(({ id }) => taken.has(id) || areaOwn.includes(id)), ask);
  const [weather] = known.of('weather');
  const scripts = known.of('script');
  if (scripts.length) ask(say('Which of these should be buttons: {names}?', { names: scripts.slice(0, 12).join(', ') }));
  const setting = '"outdoor": true';
  ask(say('Is one of the rooms a balcony, terrace or garden? It gets {setting}, and home.outside if its sensors are the outside reading.', { setting }));
  ask(say('Is there a picture of the home for the floor plan, with one length you know?'));
  const settings = {
    version: 2, ...(weather && { home: { weather } }), rooms, ...(devices.length && { devices }),
    ...(Object.values(rooms).some(({ light }) => light)
      && { actions: [{ name: say('All off [button]'), icon: 'mdi:power', run: 'lights-off', message: say('Off requested') }] }),
  } as Settings;
  return { settings, questions };
}
