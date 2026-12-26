// Where in the settings an entity is, in words: the room, device or button that needs it. And another entity in its place, everywhere.

import { say } from '../../core/say.ts';
import type { HassRegistry } from '../../core/ha.ts';
import type { Settings } from '../../home/settings.ts';
import { mentions } from '../../home/used.ts';
import { isRecord } from '../../home/rules.ts';
import { html } from '../../ui/html.ts';

/** `where`: what somebody knows it by, such as a room. `what`: what it is for there, or else `key`, the name of the setting. */
export interface Place { where: string; what?: string | undefined; key?: string | undefined; room?: string | undefined }

const WHAT = () => ({
  light: say('Light or switch'), climate: say('Thermostat'), temperature: say('Temperature'), humidity: say('Humidity'),
} as Record<string, string | undefined>);

export function placeOf(settings: Settings, path: string, areas: HassRegistry['areas'] = {}): Place {
  const roomName = (id: string) => settings.rooms[id]?.name ?? areas?.[settings.rooms[id]?.area ?? '']?.name ?? id;
  const [first = '', ...keys] = path.split(/[.[\]]+/).filter(Boolean);
  const named = keys.filter((one) => !/^\d+$/.test(one)), [key] = named.slice(-1);
  if (first === 'rooms') {
    const [room = '', setting = ''] = keys, what = WHAT()[setting];
    return { where: roomName(room), room, ...(what ? { what } : { key: setting }) };
  }
  if (first === 'devices') {
    const device = settings.devices?.[Number(keys[0])];
    const where = device && ('name' in device && device.name || device.id) || path;
    return { where, room: device?.room, ...(keys[1] !== 'entity' && { key: named.join('.') }) };
  }
  if (first === 'plan' && keys[2] === 'rooms') {
    const room = keys[3]!, lamp = settings.plan?.floors[Number(keys[1])]?.rooms[room]?.lamps?.[Number(keys[5])];
    return { where: roomName(room), room, ...(lamp ? { what: say('{name} on the plan', { name: lamp.name }) } : { key }) };
  }
  if (first === 'actions') return { where: say('Buttons'), what: settings.actions?.[Number(keys[0])]?.name };
  return { where: say(first === 'films' ? 'Films' : 'The home'), key };
}

/** A place in one line. */
export const placeHtml = ({ where, what, key }: Place) => html`${where}${what ? ` · ${what}` : ''}${key ? html` · <code>${key}</code>` : ''}`;

/** Every place in the settings that names an entity. */
export const pathsOf = (settings: unknown, entity: string) => mentions(settings).filter((one) => one.entity === entity).map(({ path }) => path);

/** Without these a thing in the settings is nothing: a device without its entity, a button that runs nothing, a lamp without lights. */
const NEEDED = new Set(['entity', 'run', 'lights', 'time', 'active']);
/** Has nothing to do with entities, whatever is in it. */
const NOT = new Set(['modules', 'texts']);

/** The settings with another entity in the place of one, everywhere, or with nothing in its place. */
export function replaceEntity(settings: Settings, entity: string, by?: string): Settings {
  const put = (value: unknown): unknown => {
    if (value === entity) return by;
    if (Array.isArray(value)) {
      const list = value.map(put).filter((item) => item !== undefined);
      // A lamp has each of its lights once.
      const once = list.filter((item, i) => item !== by || list.indexOf(item) === i);
      return once.length || !value.length ? once : undefined;
    }
    if (!isRecord(value)) return value;
    const entries = Object.entries(value).map(([key, item]) => [key, NOT.has(key) ? item : put(item)] as const);
    if (entries.some(([key, item]) => item === undefined && NEEDED.has(key))) return undefined;
    return Object.fromEntries(entries.filter(([, item]) => item !== undefined));
  };
  return put(settings) as Settings;
}
