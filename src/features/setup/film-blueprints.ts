// What somebody fills in to make the script and the automation for films (home-assistant/): the blueprints take the same things as the settings,
// so nobody has to copy them by hand. It only says so, and makes nothing.

import { attrOf, fields } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { filmModule, filmSetup } from '../../devices/player/film.ts';
import type { Home } from '../../home/home.ts';
import type { Ask } from '../../home/store.ts';

export interface Filled { blueprint: 'film-lights' | 'film-follow'; domain: 'script' | 'automation'; input: Record<string, unknown> }

const known = (all: Record<string, unknown>) => Object.fromEntries(Object.entries(all).filter(([, value]) => value !== undefined));

/** The name of the player among the options of the drop-down, "Film · Plex". Without the helper, what the project calls the player, if it knows it. */
type Resolve = (id: string | undefined) => ReturnType<typeof filmModule> | undefined;

function followed(home: Home, hass: HassStates | undefined, resolve: Resolve) {
  const { mode, module } = home.films!, options = [attrOf(hass, mode, 'options') ?? []].flat().map(String);
  const names = options.filter((one) => one.startsWith('Film · ')).map((one) => one.slice('Film · '.length));
  return names.length === 1 ? names[0] : module && !options.length ? resolve(module)?.name : undefined;
}
/** What the TV has to show for the player's film, asked of the module: the project's modules know, and nobody else has to. '' for any. */
function sourceOf(home: Home, hass: HassStates | undefined, resolve: Resolve) {
  const setup = filmSetup(home), module = resolve(setup.module);
  if (!module) return undefined;
  if (module.shows('', 'playing')) return '';
  return [module.name, ...[attrOf(hass, setup.tv, 'source_list') ?? []].flat().map(String)].find((source) => module.shows(source, 'playing'));
}

/** Without a script for the lights there is nothing to make. The second one is only for lights that follow a player. */
export function filmBlueprints(home: Home, hass?: HassStates, resolve: Resolve = (module) => filmModule({ ...filmSetup(home), module })): Filled[] {
  const { films } = home;
  if (!films?.script) return [];
  const { lamps, levels, mode, saved, script } = films, { player: own, tv } = filmSetup(home), player = own ?? tv;
  const lights: Filled = { blueprint: 'film-lights', domain: 'script',
    input: known({ lamps, levels, mode, saved: saved?.replace(/^scene\./, ''), follow: followed(home, hass, resolve) }) };
  if (!mode || !player || !tv) return [lights];
  return [lights, { blueprint: 'film-follow', domain: 'automation', input: known({ script, mode, player, tv, source: sourceOf(home, hass, resolve) }) }];
}

/** Where Home Assistant keeps an imported blueprint. Before the import: where its own import puts this one. */
export async function blueprintPath(ask: Ask, { blueprint, domain }: Pick<Filled, 'blueprint' | 'domain'>) {
  const file = `${blueprint}.yaml`, list = fields(await Promise.resolve(ask({ type: 'blueprint/list', domain })).catch(() => undefined));
  const is = (one: unknown) => typeof one === 'string' && (one === file || one.endsWith(`/${file}`));
  const path = Object.entries(list).find(([path, entry]) => is(path) || is(fields(fields(entry).metadata).source_url))?.[0];
  return { path: path ?? `einarhg/${file}`, imported: !!path };
}
