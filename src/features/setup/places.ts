// Where in the settings an entity is, in words: the room, device or button that needs it. And another entity in its place, everywhere.

import { say } from '../../core/say.ts';
import type { HassRegistry } from '../../core/ha.ts';
import { settings as rules } from '../../home/settings.ts';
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
    const [room = '', ...inside] = named, what = inside.length === 1 ? WHAT()[inside[0]!] : undefined;
    return { where: roomName(room), room, ...(what ? { what } : { key: inside.join('.').replace(/\.entity$/, '') }) };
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

/** What Home health ignores of an entity: every kind of problem, or only one (`light.lamp#offline`). It is about the entity, and needs it for nothing. */
export const ignoredOf = (settings: Settings, entity: string) => (settings.home?.ignored_findings ?? []).filter((key) => key.split('#')[0] === entity);

/** What the rules say about a part of the settings (home/rules.ts), as far as it matters here. */
interface Shape {
  required?: string[];
  properties?: Record<string, Shape>;
  additionalProperties?: Shape | false;
  items?: Shape;
  oneOf?: Shape[];
  enum?: unknown[];
}

/**
 * The settings with another entity in the place of one, everywhere that it stands for something, or with nothing in its place. Then what
 * is nothing without it goes too: `gone` has the place of each, such as a lamp without lights. The rules say what a thing needs, so an
 * alarm keeps its times when only the helper for its lights goes.
 */
export function withReplaced(settings: Settings, entity: string, by?: string): { settings: Settings; gone: string[] } {
  const paths = new Set(pathsOf(settings, entity));
  let gone: string[] = [];
  const put = (value: unknown, path: string, rule?: Shape): unknown => {
    if (paths.has(path)) return by;
    if (Array.isArray(value)) {
      const list = value.map((item, i) => put(item, `${path}[${i}]`, rule?.items)).filter((item) => item !== undefined);
      // A lamp has each of its lights once.
      const once = list.filter((item, i) => item !== by || list.indexOf(item) === i);
      return once.length || !value.length ? once : undefined;
    }
    if (!isRecord(value)) return value;
    const shape = rule?.oneOf?.find(({ properties }) => properties?.kind?.enum?.includes(value.kind)) ?? rule;
    const entries = Object.entries(value).map(([key, item]) =>
      [key, put(item, path ? `${path}.${key}` : key, shape?.properties?.[key] ?? (shape?.additionalProperties || undefined))] as const);
    if (entries.some(([key, item]) => item === undefined && shape?.required?.includes(key))) {
      // What was in it goes with it.
      gone = [...gone.filter((inside) => !inside.startsWith(path)), path];
      return undefined;
    }
    return Object.fromEntries(entries.filter(([, item]) => item !== undefined));
  };
  const left = put(settings, '', rules.schema) as Settings, films = withoutHalfLights(left.films);
  if (films === left.films) return { settings: left, gone };
  const { films: _, ...others } = left, place = films ? 'films.lamps' : 'films';
  return { settings: films ? { ...left, films } : others, gone: [...gone.filter((path) => !path.startsWith(place)), place] };
}

/** The lights for a film take their lamps, the script and the scene. Without one of them all go, and the menu too when nothing plays the film. */
function withoutHalfLights(films: Settings['films']): Settings['films'] {
  if (!films) return films;
  const { lamps, script, saved, levels: _, mode: __, artwork: ___, ...menu } = films, all = [lamps, script, saved].filter(Boolean).length;
  if (all === 3 || (!all && films.player)) return films;
  return menu.player ? menu : undefined;
}
export const replaceEntity = (settings: Settings, entity: string, by?: string) => withReplaced(settings, entity, by).settings;
