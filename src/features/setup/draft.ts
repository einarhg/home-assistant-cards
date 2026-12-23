// First settings for a home, from what Home Assistant knows: areas become rooms, devices get their module and entities.
// It guesses where it has to, and says what somebody should look at. A floor plan needs a picture (docs/floor-plan.md).

import { stateObj } from '../../core/ha.ts';
import type { Settings } from '../../home/settings.ts';
import type { DeviceSettings } from '../../home/settings.ts';
import { inventory } from './inventory.ts';
import type { SetupHass } from './inventory.ts';
import { settingsFor } from './report.ts';

type AnyDevice = DeviceSettings[keyof DeviceSettings];

/** Letters that are not a letter with an accent. */
const LETTERS: Record<string, string> = { ð: 'd', þ: 'th', æ: 'ae', ø: 'o', ß: 'ss', ł: 'l' };
export function idFrom(text: string, taken: ReadonlySet<string> = new Set()) {
  const plain = text.toLowerCase().replace(/[ðþæøßł]/g, (c) => LETTERS[c]!).normalize('NFD').replace(/\p{M}/gu, '');
  const id = plain.replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '') || 'item';
  let n = 1;
  while (taken.has(n > 1 ? `${id}-${n}` : id)) n++;
  return n > 1 ? `${id}-${n}` : id;
}

export function draft(hass: SetupHass): { settings: Settings; questions: string[] } {
  const questions: string[] = [];
  const ids = Object.keys(hass.states ?? {}).sort();
  const hidden = (id: string) => !!hass.entities?.[id]?.hidden;
  const areaOf = (id: string) => {
    const entity = hass.entities?.[id];
    return entity?.area_id || (entity?.device_id ? hass.devices?.[entity.device_id]?.area_id : undefined) || undefined;
  };
  const classOf = (id: string) => String(stateObj(hass, id)?.attributes?.device_class ?? '');
  const members = (id: string) => {
    const list = stateObj(hass, id)?.attributes?.entity_id;
    return Array.isArray(list) ? list.map(String) : [];
  };

  const rooms: Settings['rooms'] = {};
  const roomOf = new Map<string, string>();
  for (const [area, about] of Object.entries(hass.areas ?? {})) {
    if (!about) continue;
    const id = idFrom(about.name || area, new Set(Object.keys(rooms)));
    const own = ids.filter((e) => areaOf(e) === area && !hidden(e));
    const pick = (domain: string, ...classes: string[]) => own.filter((e) => e.startsWith(domain + '.') && (!classes.length || classes.includes(classOf(e))));
    const lights = pick('light');
    // The biggest group: one in this area, or one without an area whose lights are all in it.
    // Also a hidden one: people hide the groups that they only use on dashboards.
    const belongs = (e: string) => areaOf(e) ? areaOf(e) === area : members(e).every((m) => areaOf(m) === area);
    const groups = ids.filter((e) => e.startsWith('light.') && members(e).length && belongs(e));
    const group = groups.sort((a, b) => members(b).length - members(a).length)[0];
    const inGroup = new Set(group && members(group));
    const light = group ?? lights[0];
    const more = lights.filter((e) => e !== light && !inGroup.has(e) && !members(e).length);
    if (lights.length > 1 && !group) {
      questions.push(`${about.name}: which light stands for the room? It has ${lights.length} and no group.`
        + ' A light group in Home Assistant works best.');
    }
    if (!lights.length) questions.push(`${about.name} has no light. Is that right, and should it be shown at all?`);
    const [climate] = pick('climate');
    const presence = pick('binary_sensor', 'occupancy', 'presence', 'motion');
    // A sensor for the room measures both. A thermostat's or a plug's own temperature comes last.
    const deviceOf = (e: string) => hass.entities?.[e]?.device_id;
    const measures = (e: string, other: string) => own.some((o) => o !== e && deviceOf(o) === deviceOf(e) && classOf(o) === other && o.startsWith('sensor.'));
    const best = (what: string, other: string) => pick('sensor', what).sort((a, b) => Number(measures(b, other)) - Number(measures(a, other)))[0];
    const temperature = about.temperature_entity_id ? undefined : best('temperature', 'humidity');
    const humidity = about.humidity_entity_id ? undefined : best('humidity', 'temperature');
    if (temperature && pick('sensor', 'temperature').length > 1) questions.push(`${about.name}: which temperature sensor counts? Taken: ${temperature}`);
    rooms[id] = {
      area, ...(light && { light }), ...(more.length && { more_lights: more }), ...(temperature && { temperature }), ...(humidity && { humidity }),
      ...(climate && { climate }), ...(presence.length && { presence }),
    };
    roomOf.set(area, id);
  }

  const devices: AnyDevice[] = [];
  const taken = new Set<string>();
  const add = (name: string, device: Record<string, unknown>) => {
    const id = idFrom(name, taken);
    taken.add(id);
    devices.push({ id, name, ...device } as unknown as AnyDevice);
  };
  const found = inventory(hass).filter(({ kind }) => kind);
  const library = found.some(({ kind, module }) => kind === 'player' && module);
  for (const device of found) {
    // With a music library, its players are the speakers: the others would show the same ones twice.
    if (device.kind === 'player' && library && !device.module) continue;
    add(device.name, settingsFor(device, device.area && roomOf.get(device.area)));
    if (device.kind === 'appliance') {
      questions.push(`${device.name}: is it a ${device.type}? Should the cards remember that the finished load is still inside?`);
    }
    if (device.kind === 'vacuum') {
      questions.push(`${device.name}: which rooms may it clean? Its page needs their numbers from the robot’s app,`
        + ' or areas matched in its settings in Home Assistant.');
    }
  }
  const people = ids.filter((e) => e.startsWith('person.'));
  for (const entity of people) {
    const name = String(stateObj(hass, entity)?.attributes?.friendly_name ?? entity.slice('person.'.length));
    add(name.split(' ')[0]!, { kind: 'person', entity });
  }
  if (people.length > 1) questions.push(`Whose presence should show? Taken: everybody in Home Assistant, ${people.length} people.`);
  const weather = ids.find((e) => e.startsWith('weather.'));
  const scripts = ids.filter((e) => e.startsWith('script.'));
  if (scripts.length) questions.push(`Which of these should be buttons: ${scripts.slice(0, 12).join(', ')}?`);
  questions.push('Is one of the rooms a balcony, terrace or garden? It gets "outdoor": true, and home.outside if its sensors are the outside reading.');
  questions.push('Is there a picture of the home for the floor plan, with one length you know?');
  return {
    settings: {
      version: 2, ...(weather && { home: { weather } }), rooms, ...(devices.length && { devices }),
      actions: [{ name: 'All off', icon: 'mdi:power', run: 'lights-off', message: 'All lights off' }],
    } as Settings,
    questions,
  };
}
