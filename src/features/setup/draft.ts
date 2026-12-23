// First settings for a home, from what Home Assistant knows: areas become rooms, devices get their module and entities.
// It guesses where it has to, and says what somebody should look at. A floor plan needs a picture (docs/floor-plan.md).

import { areaOf, stateObj } from '../../core/ha.ts';
import type { DeviceSettings, RoomSettings, Settings } from '../../home/settings.ts';
import { inventory, roomEntities } from './inventory.ts';
import type { SetupHass } from './inventory.ts';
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

/** What Home Assistant knows, asked by entity ID. */
function lookup(hass: SetupHass) {
  const ids = Object.keys(hass.states ?? {}).sort();
  const deviceOf = (id: string) => hass.entities?.[id]?.device_id || undefined;
  const members = (id: string) => {
    const list = stateObj(hass, id)?.attributes?.entity_id;
    return Array.isArray(list) ? list.map(String) : [];
  };
  const classOf = (id: string) => String(stateObj(hass, id)?.attributes?.device_class ?? '');
  // A light that shows whether a plug is on, or the temperature of a chip, is no light or temperature of the room.
  const isHidden = (id: string) => !!(hass.entities?.[id]?.hidden || hass.entities?.[id]?.entity_category);
  return {
    ids, of: (domain: string) => ids.filter((id) => id.startsWith(domain + '.')), areaOf: (id: string) => areaOf(hass, id),
    deviceOf, members, classOf, isHidden,
  };
}
type Lookup = ReturnType<typeof lookup>;
type Ask = (question: string) => void;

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
  const { ids, areaOf, deviceOf, classOf, isHidden } = known;
  const own = ids.filter((id) => areaOf(id) === area && !isHidden(id));
  const pick = (domain: string, ...classes: string[]) =>
    own.filter((id) => id.startsWith(domain + '.') && (!classes.length || classes.includes(classOf(id))));
  const lights = pick('light');
  const { group, light, more } = roomLights(known, area, lights);
  if (!lights.length) ask(`${about.name} has no light. Is that right, and should it be shown at all?`);
  if (lights.length > 1 && !group) {
    ask(`${about.name}: which light stands for the room? It has ${lights.length} and no group. A light group in Home Assistant works best.`);
  }
  // A sensor for the room measures both. A thermostat's or a plug's own temperature comes last.
  const measures = (id: string, what: string) => pick('sensor', what).some((other) => other !== id && deviceOf(other) === deviceOf(id));
  const best = (what: string, other: string) => pick('sensor', what).sort((a, b) => Number(measures(b, other)) - Number(measures(a, other)))[0];
  const temperature = about.temperature_entity_id ? undefined : best('temperature', 'humidity');
  const humidity = about.humidity_entity_id ? undefined : best('humidity', 'temperature');
  if (temperature && pick('sensor', 'temperature').length > 1) ask(`${about.name}: which temperature sensor counts? Taken: ${temperature}`);
  const [climate, ...others] = pick('climate');
  if (others.length) ask(`${about.name}: which thermostat counts? Taken: ${climate}, not ${others.join(', ')}`);
  const presence = pick('binary_sensor', 'occupancy', 'presence', 'motion');
  return {
    area, ...(light && { light }), ...(more.length && { more_lights: more }), ...(temperature && { temperature }), ...(humidity && { humidity }),
    ...(climate && { climate }), ...(presence.length && { presence }),
  };
}

/** The devices a card has something for, and the people. `roomOf`: the rooms by their area. */
function devicesFrom(hass: SetupHass, { of }: Lookup, roomOf: ReadonlyMap<string, string>, ask: Ask) {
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
  const names = (kind: AnyDevice['kind']) => devices.filter((device) => device.kind === kind).map(({ name, id }) => name ?? id);
  if (unclear.length) ask(`Is one of these a washer, dryer or dishwasher: ${unclear.join(', ')}? They say what they are doing, but not what they are.`);
  const library = found.some(({ kind, module }) => kind === 'player' && module);
  for (const device of found) {
    // With a music library, its players are the speakers: the others would show the same ones twice.
    if (device.kind === 'player' && library && !device.module) continue;
    add(device.name, settingsFor(device, device.area && roomOf.get(device.area)));
    if (device.kind === 'appliance') {
      ask(`${device.name}: is it a ${device.type}? Should the cards remember that the finished load is still inside?`);
    } else if (device.kind === 'vacuum') {
      ask(`${device.name}: which rooms may it clean? Its page needs their numbers from the robot’s app,`
        + ' or areas matched in its settings in Home Assistant.');
    }
  }
  const [doors, speakers, leaks, others] = [names('door'), names('player'), names('leak'), names('other')];
  if (doors.length) ask(`Which of these doors are inside the home: ${doors.join(', ')}? They get "inside": true, so that an open one is no warning.`);
  if (speakers.length > 1) ask(`Which is the main speaker: ${speakers.join(', ')}? It gets "main": true. Now it is the first.`);
  if (leaks.length) ask(`Do these all notice a leak: ${leaks.join(', ')}? One that notices rain doesn't belong in the devices.`);
  if (others.length) {
    ask(`Which of these should be on the screens: ${others.join(', ')}? They show what they are doing, and a tap opens Home Assistant’s own details.`
      + ' Their "entities" can add facts and buttons.');
  }
  const people = of('person');
  for (const entity of people) {
    const name = String(stateObj(hass, entity)?.attributes?.friendly_name ?? entity.slice('person.'.length));
    add(name.split(' ')[0]!, { kind: 'person', entity });
  }
  if (people.length > 1) ask(`Whose presence should show? Taken: everybody in Home Assistant, ${people.length} people.`);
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
    ask('Home Assistant has no areas, so there are no rooms yet. Make them there first, and put the devices in them. Or name the rooms here.');
  }
  if (homeless.length) {
    const more = homeless.length > 20 ? ` and ${homeless.length - 20} more` : '';
    ask(`Which rooms are these in: ${homeless.slice(0, 20).join(', ')}${more}? They have no area, so no room has them.`);
  }
  const devices = devicesFrom(hass, known, roomOf, ask);
  const [weather] = known.of('weather');
  const scripts = known.of('script');
  if (scripts.length) ask(`Which of these should be buttons: ${scripts.slice(0, 12).join(', ')}?`);
  ask('Is one of the rooms a balcony, terrace or garden? It gets "outdoor": true, and home.outside if its sensors are the outside reading.');
  ask('Is there a picture of the home for the floor plan, with one length you know?');
  const settings = {
    version: 2, ...(weather && { home: { weather } }), rooms, ...(devices.length && { devices }),
    actions: [{ name: 'All off', icon: 'mdi:power', run: 'lights-off', message: 'All lights off' }],
  } as Settings;
  return { settings, questions };
}
