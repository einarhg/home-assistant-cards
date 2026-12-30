// The dashboards that show the home: which of them have a card of this project, and a ready-made one for a home that has none.

import type { Word } from '../../core/languages.ts';
import { say } from '../../core/say.ts';
import { devicesOf, lightRooms } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { isRecord } from '../../home/rules.ts';
import { SETTINGS_PAGE } from '../../home/store.ts';
import type { Ask } from '../../home/store.ts';
import { same } from './merge.ts';

/** Where a card is: the names of its dashboard and view, and their address. */
export interface CardPlace { card: string; title: string; path: string }

/** Every card of the project's own in a view, also inside other cards. */
function cardsIn(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(cardsIn);
  if (!isRecord(value)) return [];
  const own = typeof value.type === 'string' && value.type.startsWith('custom:') ? [value.type.slice('custom:'.length)] : [];
  return [...own, ...['card', 'cards', 'sections', 'elements'].flatMap((key) => cardsIn(value[key]))];
}

/** Which of these cards are on a dashboard that is kept in Home Assistant. One written in YAML says it too, as far as it can be read. */
export async function cardPlaces(ask: Ask, tags: readonly string[]): Promise<CardPlace[]> {
  const pages = await ask({ type: 'lovelace/dashboards/list' });
  if (!Array.isArray(pages)) return [];
  const all = [{ url_path: null, title: 'Lovelace' }, ...pages.filter(isRecord)].filter(({ url_path: path }) => path !== SETTINGS_PAGE);
  const found = await Promise.all(all.map(async ({ url_path: path, title }) => {
    // Without a dashboard of its own Home Assistant makes the first one up, and has no configuration for it.
    const config = await Promise.resolve(ask({ type: 'lovelace/config', url_path: path })).catch(() => undefined);
    const views = isRecord(config) && Array.isArray(config.views) ? config.views.filter(isRecord) : [];
    return views.flatMap((view, n) => [...new Set(cardsIn(view))].filter((tag) => tags.includes(tag)).map((card): CardPlace => ({
      card, title: [title, views.length > 1 ? view.title : ''].filter(Boolean).join(' · '), path: `/${String(path ?? 'lovelace')}/${String(view.path ?? n)}`,
    })));
  }));
  return found.flat();
}

/** `missing`: the rooms that none of its cards shows. */
export interface PlannedDashboard { title: string; icon: string; path: string; views: Record<string, unknown>[]; cards: Word[]; missing?: string[] }

/** A dashboard with what this home has: the map in a view of its own, or without a floor plan the small cards. */
export function planDashboard(home: Home): PlannedDashboard {
  const card = (tag: string, options: object = {}) => ({ type: `custom:${tag}`, ...options });
  const page = (title: string, path: string, icon: string, tag: string) => ({ title, path, icon, type: 'panel', cards: [card(tag)] });
  const about = { title: say('Home [tab]'), icon: 'mdi:home' };
  if (home.floors.length) {
    return { ...about, path: 'home-map', views: [page(about.title, 'home', 'mdi:floor-plan', 'floorplan-panel-card')], cards: ['Home Map'] };
  }
  const heated = home.rooms.some(({ climate }) => climate);
  const each = (kind: 'appliance' | 'vacuum' | 'player', tag: string, name: Word) =>
    devicesOf(home, kind).map(({ id }) => ({ name, card: card(tag, { device: id }) }));
  const small: { name: Word; card: object }[] = [
    { name: 'Fancy hero banner', card: card('fancy-hero-card') },
    ...(home.lit.length ? [{ name: 'Fancy room tiles' as const, card: card('fancy-rooms-card') }] : []),
    ...(heated ? [{ name: 'Fancy climate dials' as const, card: card('fancy-climate-card') }] : []),
    ...each('appliance', 'fancy-washer-card', 'Fancy washing machine'), ...each('vacuum', 'fancy-vacuum-card', 'Fancy robot vacuum'),
    ...each('player', 'fancy-music-card', 'Fancy music'),
    // What none of the others shows: a lock, a charger, a camera.
    ...(home.devices.some(({ kind }) => !['appliance', 'vacuum', 'player', 'person'].includes(kind))
      ? [{ name: 'Fancy device list' as const, card: card('fancy-devices-card') }] : []),
  ];
  return {
    ...about, path: 'home-cards-view',
    missing: home.rooms.filter(({ light, moreLights, climate }) => !light && !moreLights.length && !climate).map(({ name }) => name),
    views: [
      {
        title: about.title, path: 'home', icon: 'mdi:home', type: 'sections', max_columns: 3,
        sections: [{ type: 'grid', column_span: 3, cards: small.map((one) => one.card) }],
      },
      ...(lightRooms(home).length ? [page(say('Lights'), 'lights', 'mdi:lightbulb-outline', 'lights-panel-card')] : []),
      ...(heated ? [page(say('Heating by room'), 'heating', 'mdi:radiator', 'heating-history-card')] : []),
    ],
    cards: [...new Set([
      ...small.map(({ name }) => name), ...(lightRooms(home).length ? ['Lights panel' as const] : []), ...(heated ? ['Heating by room' as const] : []),
    ])],
  };
}

/** What Home Assistant knows about a dashboard itself. */
interface About { url_path: string; title: string; icon: string; show_in_sidebar: boolean; require_admin: boolean }
/** A dashboard that was made here, for the way to it and to take it away again: also what it was like then. */
export interface MadeDashboard { id: string; path: string; about: About; views: unknown }

const deleteDashboard = (ask: Ask, id: string) => ask({ type: 'lovelace/dashboards/delete', dashboard_id: id });

/** Makes it, at an address that nothing has yet. No dashboard that is there already is touched. `adminOnly`: nobody else sees it. */
export async function makeDashboard(ask: Ask, { title, icon, path, views }: PlannedDashboard, adminOnly = false): Promise<MadeDashboard> {
  const pages = await ask({ type: 'lovelace/dashboards/list' });
  if (!Array.isArray(pages)) throw new Error(say('Home Assistant didn’t answer.'));
  const taken = new Set(pages.filter(isRecord).map((page) => page.url_path));
  let free = path;
  for (let n = 2; taken.has(free); n++) free = `${path}-${n}`;
  const about: About = { url_path: free, title, icon, show_in_sidebar: true, require_admin: adminOnly };
  const made = await ask({ type: 'lovelace/dashboards/create', ...about, mode: 'storage' });
  const id = isRecord(made) && typeof made.id === 'string' ? made.id : free.replace(/-/g, '_');
  try {
    await ask({ type: 'lovelace/config/save', url_path: free, config: { views } });
  } catch (error) {
    await deleteDashboard(ask, id);
    throw error;
  }
  return { id, path: `/${free}/home`, about, views };
}

/** Whether nobody has changed a dashboard since it was made here. False also when Home Assistant doesn't say. */
export async function isUntouched(ask: Ask, { id, about, views }: MadeDashboard) {
  try {
    const pages = await ask({ type: 'lovelace/dashboards/list' });
    const config = await ask({ type: 'lovelace/config', url_path: about.url_path, force: true });
    const now = Array.isArray(pages) ? pages.filter(isRecord).find((page) => page.id === id) : undefined;
    return !!now && Object.entries(about).every(([key, value]) => now[key] === value) && same(config, { views });
  } catch {
    return false;
  }
}

/** Takes it away for good, but only as it was made: then nothing is lost, because it can be made again. False when it stays. */
export async function removeDashboard(ask: Ask, made: MadeDashboard) {
  if (!await isUntouched(ask, made)) return false;
  await deleteDashboard(ask, made.id);
  return true;
}
