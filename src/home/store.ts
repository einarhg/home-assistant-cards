// The home's settings on this page, shared by every card. They live in Home Assistant, in the configuration of a
// dashboard that isn't in the sidebar (SETTINGS_PAGE), under the key SETTINGS_KEY. People can edit them there and an
// LLM through ha-mcp. Cards draw at once from the copy this browser kept, and again when the settings change.

import type { HassConnection } from '../core/ha.ts';
import { LANGUAGES } from '../core/languages.ts';
import { say, speak } from '../core/say.ts';
import type { UnitSource } from '../core/units.ts';
import { loadModules, onFailure, useModules } from './modules.ts';
import { readHome } from './home.ts';
import type { Home, Surroundings } from './home.ts';
import { ownWordsIn } from './own-words.ts';
import { entity, isRecord } from './rules.ts';
import type { Problem } from './rules.ts';
import type { Settings } from './settings.ts';

export const SETTINGS_PAGE = 'home-cards';
export const SETTINGS_KEY = 'home_cards';
const KEPT = 'home-cards-settings';
/** What people see on that page. */
const view = () => ({ title: say('Home settings'), path: 'settings', type: 'panel', cards: [{ type: 'custom:home-settings-card' }] });

/** Sends a message to Home Assistant and gives its answer. */
export type Ask = (message: { type: string } & Record<string, unknown>) => PromiseLike<unknown>;

/** What is on the settings' page: nothing while there is no page, or nothing on it yet. */
async function readPage(ask: Ask): Promise<Record<string, unknown>> {
  try {
    const page = await ask({ type: 'lovelace/config', url_path: SETTINGS_PAGE, force: true });
    if (!isRecord(page)) throw new Error(say('The home’s settings can’t be read'));
    return page;
  } catch (error) {
    if (isRecord(error) && error.code === 'config_not_found') return {};
    throw error;
  }
}

/** The settings, or undefined when this home has none. */
export const readSettings = async (ask: Ask): Promise<unknown> => (await readPage(ask))[SETTINGS_KEY];

const newPage = () => ({
  url_path: SETTINGS_PAGE, title: say('Home settings'), icon: 'mdi:home-edit', show_in_sidebar: false, require_admin: false, mode: 'storage',
});

// Keep the caller's original base throughout the queue. Web Locks also cover other tabs of the same origin.
let saving = Promise.resolve();
export function saveSettings(ask: Ask, settings: unknown, from: { settings: unknown }) {
  const write = () => guardedSave(ask, settings, from.settings);
  const job = saving.then(async () => {
    if (globalThis.navigator?.locks) return navigator.locks.request('home-cards-save', write);
    return write();
  });
  saving = job.then(() => {}, () => {});
  return job;
}

/** Only the already saved home can select a lock. Its queued script checks ownership and updates the helper in one turn. */
export async function guardedSave(ask: Ask, settings: unknown, original: unknown): Promise<string | undefined> {
  const lock = isRecord(original) && isRecord(original.home) ? original.home.settings_lock : undefined;
  if (lock === undefined) {
    await writeSettings(ask, settings, original);
    return undefined;
  }
  const busy = () => new Error(say('another editor is saving or the settings lock needs attention'));
  const wrong: Problem[] = [];
  entity('script').check(lock, 'home.settings_lock', wrong);
  if (wrong.length || typeof lock !== 'string') throw busy();
  // Refuse stale options before even calling a script. Check again inside the critical section.
  if (JSON.stringify(await readSettings(ask)) !== JSON.stringify(original)) throw new Error(say('somebody changed the settings meanwhile'));
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const writer = 'w' + Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('').slice(1);
  const claim = async (release: boolean) => {
    const reply = await ask({
      type: 'call_service', domain: 'script', service: lock.slice('script.'.length), service_data: { writer, release }, return_response: true,
    });
    return isRecord(reply) && isRecord(reply.response) && reply.response.granted === true;
  };
  if (!await claim(false)) throw busy();
  let released = false;
  try {
    await writeSettings(ask, settings, original);
  } finally {
    released = await claim(true).catch(() => false);
  }
  return released ? undefined : say('Saved. Check the settings lock before saving again');
}

async function writeSettings(ask: Ask, settings: unknown, original: unknown) {
  const check = (actual: unknown, expected: unknown) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(say('somebody changed the settings meanwhile'));
  };
  const pages = await ask({ type: 'lovelace/dashboards/list' });
  const exists = !Array.isArray(pages) || pages.some((page) => isRecord(page) && page.url_path === SETTINGS_PAGE);
  if (!exists) check(undefined, original);
  if (!exists) await ask({ type: 'lovelace/dashboards/create', ...newPage() });
  const page = exists ? await readPage(ask) : {};
  check(page[SETTINGS_KEY], original);
  const views = Array.isArray(page.views) && page.views.length ? page.views : [view()];
  if (exists) check(await readPage(ask), page);
  await ask({ type: 'lovelace/config/save', url_path: SETTINGS_PAGE, config: { ...page, views, [SETTINGS_KEY]: settings } });
  check(await readSettings(ask), settings);
}

export interface SettingsHass {
  callWS?: Ask;
  connection?: HassConnection | undefined;
  areas?: Surroundings['areas'];
  config?: ({ time_zone?: string } & UnitSource['config']) | undefined;
  locale?: UnitSource['locale'];
}

/** Why there is no home to show. `wrong`: there may be one, from the settings before the mistake. */
export type Trouble = { kind: 'none' | 'loading' | 'missing' | 'unreachable' } | { kind: 'wrong'; problems: Problem[] };

const FIRST_WAIT = 2000;

/** From now on the page speaks the language that the home wants, else that of whoever is signed in, with the home's own words. */
function speakFor(settings: unknown, profile: UnitSource | undefined) {
  const { home, texts } = isRecord(settings) ? settings : {};
  const wish = isRecord(home) ? LANGUAGES.find(({ id }) => id === home.language)?.id : undefined;
  speak(wish ?? profile?.locale?.language, (language) => ownWordsIn(texts, language));
}
/** What the cards take from the profile of whoever is signed in. */
const profileOf = ({ locale, config }: SettingsHass) => {
  const { temperature, area, length } = config?.unit_system ?? {};
  return JSON.stringify([locale?.language, locale?.time_format, config?.time_zone, temperature, area, length]);
};

export class HomeStore {
  home: Home | undefined;
  trouble: Trouble = { kind: 'loading' };
  /** As they are in Home Assistant, right or wrong. */
  settings: unknown;
  private listeners = new Set<() => void>();
  private connection: unknown;
  private shown = '';
  /** Counts what there was to show. Only the newest may show, also when an older one still loads its modules. */
  private turn = 0;
  private reading = 0;
  private cache = KEPT;
  private hass: SettingsHass | undefined;
  private areas: Surroundings['areas'];
  private profile = '';
  private retry: ReturnType<typeof setTimeout> | undefined;
  /** How long until the next try when Home Assistant doesn't answer, in ms. Twice as long each time, up to a minute. */
  private wait = FIRST_WAIT;

  /** Tells `listener` when there is another home, or something wrong with it. Returns how to stop. */
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /** Called on every update by every card: reads the settings once per connection, and follows changes of them, the areas and the profile. */
  connect(hass: SettingsHass | undefined) {
    if (!hass?.callWS) return;
    this.hass = hass;
    const connection = hass.connection ?? hass.callWS;
    const user = 'user' in hass && isRecord(hass.user) ? hass.user.id : undefined;
    const cache = typeof user === 'string' ? KEPT + '-' + user : KEPT;
    if (cache !== this.cache) {
      this.evict();
      this.turn++;
      this.shown = '';
      this.settings = this.connection = undefined;
      useModules(new Map());
      this.cache = cache;
      if (this.home) this.tell(undefined, { kind: 'loading' });
    }
    if (connection === this.connection) {
      // Home Assistant hands over the same areas until somebody changes one.
      const changed = hass.areas !== this.areas || profileOf(hass) !== this.profile;
      if (changed && this.settings !== undefined) void this.show(this.settings);
      return;
    }
    this.connection = connection;
    this.profile = profileOf(hass);
    if (!this.home) speakFor(undefined, hass);
    void this.restore();
    void this.load();
    void Promise.resolve(hass.connection?.subscribeEvents?.((event) => {
      const changed = isRecord(event) && isRecord(event.data) ? event.data.url_path : undefined;
      if (changed === SETTINGS_PAGE && connection === this.connection) void this.load();
    }, 'lovelace_updated')).catch(() => { /* The page then shows new settings after a reload. */ });
  }

  /** Reads the settings from Home Assistant. */
  async load() {
    const { connection, hass } = this;
    if (!hass?.callWS) return;
    const reading = ++this.reading;
    const stale = () => reading !== this.reading || connection !== this.connection;
    clearTimeout(this.retry);
    let settings: unknown;
    try {
      settings = await readSettings((message) => hass.callWS!(message));
    } catch {
      if (stale()) return;
      await this.restore(true, reading);
      if (stale()) return;
      if (this.trouble.kind !== 'wrong' && this.trouble.kind !== 'unreachable') this.tell(this.home, { kind: 'unreachable' });
      this.retry = setTimeout(() => void this.load(), this.wait);
      this.wait = Math.min(2 * this.wait, 60e3);
      return;
    }
    if (stale()) return;
    this.wait = FIRST_WAIT;
    if (settings === undefined) {
      this.turn++;
      this.settings = undefined;
      this.shown = '';
      this.evict();
      useModules(new Map());
      return this.tell(undefined, { kind: 'missing' });
    }
    await this.show(settings);
  }

  /** Changes the settings in Home Assistant (an administrator only). Throws when it refuses, or somebody else was first. */
  async change(edit: (settings: Settings) => void) {
    const { hass, settings } = this;
    if (!hass?.callWS || !this.home) throw new Error(say('there is no connection'));
    if (this.trouble.kind === 'wrong') throw new Error(say('the settings have a mistake'));
    const next = structuredClone(settings) as Settings;
    edit(next);
    const warning = await saveSettings((message) => hass.callWS!(message), next, { settings });
    await this.load();
    return warning;
  }

  /**
   * Shows a home. The same settings again change nothing, so no card is drawn anew. With a mistake in them, the home before stays:
   * somebody's slip must not take the light switches off every wall.
   */
  async show(settings: unknown) {
    const turn = ++this.turn, reading = this.reading;
    const stale = () => turn !== this.turn || reading !== this.reading;
    const { areas, config, locale } = this.hass ?? {};
    this.areas = areas;
    this.profile = profileOf({ locale, config });
    // Only the areas the settings use, so a change elsewhere in Home Assistant isn't a change here.
    const used = new Set(isRecord(settings) && isRecord(settings.rooms) ? Object.values(settings.rooms).map((r) => isRecord(r) ? r.area : undefined) : []);
    const surroundings: Surroundings = {
      timeZone: config?.time_zone,
      shows: { config: { unit_system: config?.unit_system ?? {} }, locale: { language: locale?.language ?? '', time_format: locale?.time_format ?? '' } },
      areas: areas && Object.fromEntries(Object.entries(areas).filter(([id]) => used.has(id)).map(([id, a]) => [id, a && {
        name: a.name, icon: a.icon ?? null, temperature_entity_id: a.temperature_entity_id ?? null, humidity_entity_id: a.humidity_entity_id ?? null,
      }])),
    };
    this.settings = settings;
    const kept = JSON.stringify([settings, surroundings]);
    if (this.home && kept === this.shown) {
      if (this.trouble.kind === 'wrong' || this.trouble.kind === 'unreachable') this.tell(this.home, { kind: 'none' });
      else this.trouble = { kind: 'none' };
      return;
    }
    speakFor(settings, surroundings.shows);
    const { home, problems } = readHome(settings, surroundings);
    if (!home) {
      if (this.home) {
        const [before, around] = JSON.parse(this.shown) as [unknown, Surroundings];
        speakFor(before, around.shows);
      } else await this.restore(true, reading);
      return stale() ? undefined : this.tell(this.home, { kind: 'wrong', problems });
    }
    const modules = await loadModules(isRecord(settings) ? settings.modules : undefined);
    if (stale()) return;
    useModules(modules);
    this.shown = kept;
    this.tell(home, { kind: 'none' });
    this.keep(kept);
  }

  /** Starts every card over, although the settings are the same. */
  again() {
    if (this.home) this.tell({ ...this.home }, this.trouble);
  }

  private tell(home: Home | undefined, trouble: Trouble) {
    this.home = home;
    this.trouble = trouble;
    for (const listener of [...this.listeners]) {
      try { listener(); } catch (error) { console.error('Home cards: settings listener failed', error); }
    }
  }

  /** The browser may refuse storage. The cards then wait for Home Assistant, that is all. */
  private evict() {
    try { localStorage.removeItem(this.cache); } catch { /* Storage may be forbidden. */ }
  }

  private keep(text: string) {
    try { localStorage.setItem(this.cache, text); } catch { /* full or forbidden */ }
  }

  /**
   * Shows the home that this browser kept, at once. One with private modules only as the `last` resort, when Home Assistant doesn't
   * answer or its settings have a mistake: a module that hangs would else come back from here on every page, also after it was mended.
   */
  private async restore(last = false, reading = this.reading) {
    if (this.home) return;
    const { turn } = this;
    try {
      const text = localStorage.getItem(this.cache);
      const [settings, surroundings] = text ? JSON.parse(text) as [Record<string, unknown>, Surroundings] : [undefined, {}];
      const own = isRecord(settings?.modules) && Object.keys(settings.modules).length > 0;
      if (!settings || own && !last) return;
      speakFor(settings, surroundings.shows);
      const { home } = readHome(settings, surroundings);
      if (!home) return;
      if (own) {
        const modules = await loadModules(settings.modules);
        if (this.home || turn !== this.turn || reading !== this.reading) return;
        useModules(modules);
      }
      this.shown = text!;
      this.settings ??= settings; // what is in Home Assistant, also with its mistake, is what gets edited
      this.tell(home, this.trouble);
    } catch { /* nothing usable was kept */ }
  }
}

/** One for the whole page: the cards share this file. */
export const homeStore = new HomeStore();
onFailure(() => homeStore.again());
