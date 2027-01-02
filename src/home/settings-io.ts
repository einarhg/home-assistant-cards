// Reads and writes the settings document on its Home Assistant dashboard.
import { say } from '../core/say.ts';
import { entity, isRecord } from './rules.ts';
import type { Problem } from './rules.ts';

export const SETTINGS_PAGE = 'home-cards';
export const SETTINGS_KEY = 'home_cards';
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
  try {
    await ask({ type: 'lovelace/config/save', url_path: SETTINGS_PAGE, config: { ...page, views, [SETTINGS_KEY]: settings } });
  } catch (error) {
    // The server may have committed before the response was lost. Never replay the write.
    const actual = await readSettings(ask).catch(() => { throw error; });
    if (JSON.stringify(actual) !== JSON.stringify(settings)) throw error;
    return;
  }
  check(await readSettings(ask), settings);
}
