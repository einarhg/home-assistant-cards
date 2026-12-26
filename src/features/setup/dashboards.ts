// The dashboards that show the home: which of them have a card of this project, and a ready-made one for a home that has none.

import type { Word } from '../../core/languages.ts';
import { say } from '../../core/say.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { isRecord } from '../../home/rules.ts';
import { SETTINGS_PAGE } from '../../home/store.ts';
import type { Ask } from '../../home/store.ts';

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

export interface PlannedDashboard { title: string; icon: string; path: string; views: Record<string, unknown>[]; cards: Word[] }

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
  ];
  return {
    ...about, path: 'home-cards-view',
    views: [
      {
        title: about.title, path: 'home', icon: 'mdi:home', type: 'sections', max_columns: 3,
        sections: [{ type: 'grid', column_span: 3, cards: small.map((one) => one.card) }],
      },
      ...(home.lit.length ? [page(say('Lights'), 'lights', 'mdi:lightbulb-outline', 'lights-panel-card')] : []),
      ...(heated ? [page(say('Heating by room'), 'heating', 'mdi:radiator', 'heating-history-card')] : []),
    ],
    cards: [...new Set([
      ...small.map(({ name }) => name), ...(home.lit.length ? ['Lights panel' as const] : []), ...(heated ? ['Heating by room' as const] : []),
    ])],
  };
}

/** A dashboard that was made here, for the way to it and to take it away again. */
export interface MadeDashboard { id: string; path: string }

/** Makes it, at an address that nothing has yet. No dashboard that is there already is touched. */
export async function makeDashboard(ask: Ask, { title, icon, path, views }: PlannedDashboard): Promise<MadeDashboard> {
  const pages = await ask({ type: 'lovelace/dashboards/list' });
  if (!Array.isArray(pages)) throw new Error(say('Home Assistant didn’t answer.'));
  const taken = new Set(pages.filter(isRecord).map((page) => page.url_path));
  let free = path;
  for (let n = 2; taken.has(free); n++) free = `${path}-${n}`;
  const made = await ask({ type: 'lovelace/dashboards/create', url_path: free, title, icon, show_in_sidebar: true, require_admin: false, mode: 'storage' });
  const id = isRecord(made) && typeof made.id === 'string' ? made.id : free.replace(/-/g, '_');
  try {
    await ask({ type: 'lovelace/config/save', url_path: free, config: { views } });
  } catch (error) {
    await removeDashboard(ask, { id });
    throw error;
  }
  return { id, path: `/${free}/home` };
}

export const removeDashboard = (ask: Ask, { id }: Pick<MadeDashboard, 'id'>) => ask({ type: 'lovelace/dashboards/delete', dashboard_id: id });
