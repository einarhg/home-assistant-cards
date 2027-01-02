// The home's settings on this page, shared by every card. They live in Home Assistant, in the configuration of a
// dashboard that isn't in the sidebar (SETTINGS_PAGE), under the key SETTINGS_KEY. People can edit them there and an
// LLM through ha-mcp. Cards draw at once from the copy this browser kept, and again when the settings change.

import { viewerId } from '../core/ha.ts';
import type { HassConnection } from '../core/ha.ts';
import { LANGUAGES } from '../core/languages.ts';
import { say, speak } from '../core/say.ts';
import type { UnitSource } from '../core/units.ts';
import { bindModules, modulesFor } from './modules.ts';
import { readHome } from './home.ts';
import type { Home, Surroundings } from './home.ts';
import { ownWordsIn } from './own-words.ts';
import { isRecord } from './rules.ts';
import type { Problem } from './rules.ts';
import type { Settings } from './settings.ts';
import { readSettings, saveSettings, SETTINGS_PAGE } from './settings-io.ts';
import type { Ask } from './settings-io.ts';
import { FIRST_WAIT, watchSettings } from './watch.ts';

export { guardedSave, readSettings, saveSettings, SETTINGS_KEY, SETTINGS_PAGE } from './settings-io.ts';
export type { Ask } from './settings-io.ts';

const KEPT = 'home-cards-settings';
/** Up to 3.6.1 one copy was for everybody, or for a viewer whatever they may do. Nothing reads those any more. */
function discardOld(user: string | undefined) {
  try { for (const key of [KEPT, ...(user ? [`${KEPT}-${user}`] : [])]) localStorage.removeItem(key); } catch { /* Storage may be forbidden. */ }
}

export interface SettingsHass {
  callWS?: Ask;
  connection?: HassConnection | undefined;
  user?: { id?: string; is_admin?: boolean };
  areas?: Surroundings['areas'];
  config?: ({ time_zone?: string } & UnitSource['config']) | undefined;
  locale?: UnitSource['locale'];
}

/** Why there is no home to show. `wrong`: there may be one, from the settings before the mistake. */
export type Trouble = { kind: 'none' | 'loading' | 'missing' | 'unreachable' } | { kind: 'wrong'; problems: Problem[] };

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
  private connection: HassConnection | Ask | undefined;
  private readonly retiredConnections = new WeakSet<HassConnection | Ask>();
  private admin = false;
  /** Counts the viewers, rights and connections there were. */
  private session = 0;
  private operations = new AbortController();

  /** For work that may outlive its view but needs the same viewer, connection and resolved devices. */
  get operationSignal() { return this.operations.signal; }

  private retireOperations() {
    const previous = this.operations;
    this.operations = new AbortController();
    previous.abort();
  }

  private stopWatching: (() => void) | undefined;
  private shown = '';
  /** Counts what there was to show. Only the newest may show, also when an older one still loads its modules. */
  private turn = 0;
  private reading = 0;
  private cache: string | undefined;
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

  /** Whether another connection has taken the place of this one. Nothing may be drawn or asked with it any more. */
  isRetired(hass: Pick<SettingsHass, 'connection' | 'callWS'> | undefined) {
    const connection = hass?.callWS && (hass.connection ?? hass.callWS);
    return !!connection && this.retiredConnections.has(connection);
  }

  /** Called on every update by every card: reads the settings once per connection, and follows changes of them, the areas and the profile. */
  connect(hass: SettingsHass | undefined) {
    if (!hass?.callWS || this.isRetired(hass)) return;
    const connection = hass.connection ?? hass.callWS;
    if (this.connection && this.connection !== connection) this.retiredConnections.add(this.connection);
    this.hass = hass;
    const user = viewerId(hass);
    const privilege = hass.user?.is_admin;
    const cache = user ? KEPT + '-' + JSON.stringify([user, privilege]) : undefined;
    const admin = privilege === true;
    if (connection !== this.connection || cache !== this.cache || this.admin !== admin) {
      this.session++;
      this.retireOperations();
    }
    this.admin = admin;
    if (connection !== this.connection || cache !== this.cache) discardOld(user);
    if (cache !== this.cache) {
      this.evict();
      this.turn++;
      this.shown = '';
      this.settings = this.connection = undefined;
      this.cache = cache;
      if (this.home) this.tell(undefined, { kind: 'loading' });
    }
    if (connection === this.connection) {
      // Home Assistant hands over the same areas until somebody changes one.
      const changed = hass.areas !== this.areas || profileOf(hass) !== this.profile;
      if (changed && this.settings !== undefined) void this.show(this.settings);
      return;
    }
    this.stopWatching?.();
    this.wait = FIRST_WAIT;
    this.connection = connection;
    this.profile = profileOf(hass);
    if (!this.home) speakFor(undefined, hass);
    void this.restore();
    void this.load();
    this.stopWatching = watchSettings(hass.connection, SETTINGS_PAGE, () => this.load());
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
      if (stale()) return;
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
      return this.tell(undefined, { kind: 'missing' });
    }
    await this.show(settings);
  }

  /** Capture the connection and permissions before validation or waiting for another writer. */
  adminRequest(): Ask {
    const session = this.session;
    const check = () => {
      if (session !== this.session || !this.admin) throw new Error(say('Home Assistant refused'));
    };
    return async (message) => {
      check();
      const reply = await this.hass!.callWS!(message);
      check();
      return reply;
    };
  }

  /** Changes the settings in Home Assistant (an administrator only). Throws when it refuses, or somebody else was first. */
  async change(edit: (settings: Settings) => void) {
    const { hass, settings } = this;
    if (!hass?.callWS || !this.home) throw new Error(say('there is no connection'));
    if (this.trouble.kind === 'wrong') throw new Error(say('the settings have a mistake'));
    const ask = this.adminRequest();
    const next = structuredClone(settings) as Settings;
    edit(next);
    const warning = await saveSettings(ask, next, { settings });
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
    const modules = await modulesFor(settings);
    if (stale()) return;
    this.bind(home, modules);
    this.shown = kept;
    this.keep(kept);
    this.tell(home, { kind: 'none' });
  }

  private bind(home: Home, modules: Awaited<ReturnType<typeof modulesFor>>) {
    const { devices } = home;
    bindModules(home, modules, () => {
      if (this.home?.devices === devices) this.again();
    });
  }

  /** Starts every card over, although the settings are the same. */
  again() {
    if (this.home) this.tell({ ...this.home }, this.trouble);
  }

  private tell(home: Home | undefined, trouble: Trouble) {
    if (this.home?.devices !== home?.devices) this.retireOperations();
    this.home = home;
    this.trouble = trouble;
    for (const listener of [...this.listeners]) {
      try { listener(); } catch (error) { console.error('Home cards: settings listener failed', error); }
    }
  }

  /** The browser may refuse storage. The cards then wait for Home Assistant, that is all. */
  private evict() {
    if (!this.cache) return;
    try { localStorage.removeItem(this.cache); } catch { /* Storage may be forbidden. */ }
  }

  private keep(text: string) {
    if (!this.cache) return;
    try { localStorage.setItem(this.cache, text); } catch { /* full or forbidden */ }
  }

  /**
   * Shows the home that this browser kept, at once. One with private modules only as the `last` resort, when Home Assistant doesn't
   * answer or its settings have a mistake: a module that hangs would else come back from here on every page, also after it was mended.
   */
  private async restore(last = false, reading = this.reading) {
    if (this.home || !this.cache) return;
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
        const modules = await modulesFor(settings);
        if (this.home || turn !== this.turn || reading !== this.reading) return;
        this.bind(home, modules);
      }
      this.shown = text!;
      this.settings ??= settings; // what is in Home Assistant, also with its mistake, is what gets edited
      this.tell(home, this.trouble);
    } catch { /* nothing usable was kept */ }
  }
}

/** One for the whole page: the cards share this file. */
export const homeStore = new HomeStore();
