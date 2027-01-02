import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import type { Page } from 'playwright';
import { readSettings } from '../../config/load.mts';
import { earlier } from '../earlier.mts';
import { cardTags } from '../card-tags.mts';
import { saveSettings } from '../../src/home/settings-io.ts';
import { withHost } from './frontend-host.mts';
import { watchRejections } from './rejections.mts';

const settings = readSettings('example');
const changed = readSettings('studio');
const admin = { name: 'Fixture administrator', username: 'fixture-admin', password: randomUUID() };
const resident = { name: 'Fixture resident', username: 'fixture-resident', password: randomUUID() };
const settingsPath = 'home-cards', dashboardPath = 'fixture-cards';
const settingsView = { path: 'settings', title: 'Settings', type: 'panel', cards: [{ type: 'custom:home-settings-card' }] };
const cards = cardTags.map(tag => ({ type: 'custom:' + tag }));
const appliance = earlier.find(example => example.release === '3.6.1')!;
const dashboard = { views: [
  { path: 'all', title: 'Fixture cards', type: 'masonry', cards },
  { path: 'pair', title: 'Two appliances', type: 'masonry', cards: [appliance.card, appliance.card] },
] };
const save = (path: string, config: object) => ({ type: 'lovelace/config/save', url_path: path, config });

async function onboard(url: string) {
  const clientId = url + '/';
  const post = async (path: string, data: object, token?: string) => {
    const reply = await fetch(url + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      body: JSON.stringify(data), signal: AbortSignal.timeout(30_000),
    });
    assert.ok(reply.ok, `${path} returned ${reply.status}`);
    return await reply.json();
  };
  const { auth_code } = await post('/api/onboarding/users', { ...admin, client_id: clientId, language: 'en' });
  assert.equal(typeof auth_code, 'string');
  const reply = await fetch(url + '/auth/token', {
    method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code: auth_code, client_id: clientId }),
    signal: AbortSignal.timeout(30_000),
  });
  assert.ok(reply.ok, `Token exchange returned ${reply.status}`);
  const { access_token } = await reply.json();
  assert.equal(typeof access_token, 'string');
  await post('/api/onboarding/core_config', {}, access_token);
  await post('/api/onboarding/analytics', {}, access_token);
  await post('/api/onboarding/integration', { client_id: clientId, redirect_uri: clientId }, access_token);
}

type Host = HTMLElement & {
  hass?: { user?: { id: string; is_admin: boolean }; callWS(message: object): Promise<unknown> };
};

async function login(page: Page, url: string, account: typeof admin) {
  await page.goto(url);
  await page.locator('input[name=username]').fill(account.username);
  await page.locator('input[name=password]').fill(account.password);
  await page.getByRole('button', { name: /^(log in|next)$/i }).click();
  await page.waitForFunction(() => !!(document.querySelector('home-assistant') as Host | null)?.hass?.user, undefined, { timeout: 30_000 });
  return page.locator('home-assistant').evaluate(host => (host as Host).hass!.user!);
}

async function ask(page: Page, message: object): Promise<unknown> {
  const reply = await page.locator('home-assistant').evaluate(async (host, command) => {
    try {
      return { ok: true as const, value: await (host as Host).hass!.callWS(command) };
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error) return { ok: false as const, code: String(error.code) };
      throw error;
    }
  }, message);
  if (!reply.ok) throw Object.assign(new Error(reply.code), { code: reply.code });
  return reply.value;
}

// Keep the same tab, cookies and card caches. Drop only the disposable frontend login,
// then authenticate through the real sign-in form again.
async function switchAccount(page: Page, url: string, account: typeof admin) {
  await page.evaluate(() => {
    localStorage.removeItem('hassTokens');
    sessionStorage.removeItem('hassTokens');
  });
  await page.goto('about:blank');
  return login(page, url, account);
}

async function pair(page: Page, url: string, status: string, recovery = false) {
  await page.goto(url + '/' + dashboardPath + '/pair' + (recovery ? '?disable_home_modules' : ''));
  const labels = page.locator('fancy-washer-card .status');
  await labels.nth(1).waitFor({ state: 'attached' });
  assert.equal(await labels.count(), 2);
  for (const index of [0, 1]) {
    await labels.nth(index).filter({ hasText: status }).waitFor({ state: 'attached' });
  }
  assert.deepEqual((await labels.allTextContents()).map(text => text.trim()), [status, status]);
}

async function allCards(page: Page, url: string) {
  await page.goto(`${url}/${dashboardPath}/all`);
  await Promise.all(cardTags.map(tag => page.locator(tag + ' :not(style)').first().waitFor({ state: 'attached', timeout: 30_000 })));
}

await withHost(process.argv[2] ?? '', async url => {
  await onboard(url);
  const browser = await chromium.launch();
  try {
    const owner = await browser.newPage({ reducedMotion: 'reduce' }), visitor = await browser.newPage({ reducedMotion: 'reduce' });
    owner.setDefaultTimeout(15_000);
    visitor.setDefaultTimeout(15_000);
    const errors: string[] = [];
    let stage = 'administrator setup';
    for (const [account, page] of [['administrator', owner], ['resident', visitor]] as const) {
      page.on('websocket', socket => {
        const sent = new Map<number, string>();
        socket.on('framesent', ({ payload }) => {
          const { id, type } = JSON.parse(String(payload));
          if (typeof id === 'number' && typeof type === 'string') sent.set(id, type);
        });
        socket.on('framereceived', ({ payload }) => {
          const frames = JSON.parse(String(payload));
          for (const { id, type, success, error } of Array.isArray(frames) ? frames : [frames]) {
            if (type !== 'result') continue;
            if (success === false) console.log(account, stage, 'WebSocket rejection', sent.get(id), error?.code);
            sent.delete(id);
          }
        });
      });
      await watchRejections(page, process.argv[2], text => console.log(account, stage, text));
      page.on('pageerror', error => errors.push(`${account} during ${stage}: ${error.stack || error.message || 'a rejection, described above'}`));
    }
    let disconnectResident: (() => void) | undefined;
    await visitor.routeWebSocket(url.replace('http:', 'ws:') + '/api/websocket', socket => {
      const server = socket.connectToServer();
      disconnectResident = () => {
        socket.close();
        server.close();
      };
    });
    const ownerUser = await login(owner, url, admin);
    assert.equal(ownerUser.is_admin, true);
    stage = 'initial dashboard';
    await ask(owner, { type: 'lovelace/resources/create', res_type: 'module', url: '/local/home-cards.js' });
    await ask(owner, { type: 'lovelace/dashboards/create', url_path: dashboardPath, title: dashboardPath,
      mode: 'storage', show_in_sidebar: false, require_admin: false });
    await ask(owner, save(dashboardPath, dashboard));
    await owner.goto(`${url}/${dashboardPath}/all`);
    await owner.locator('home-settings-card').getByText('Start with one room', { exact: true }).waitFor({ state: 'attached' });
    await saveSettings(message => ask(owner, message), settings, { settings: undefined });
    await allCards(owner, url);

    stage = 'resident login';
    const created = await ask(owner, { type: 'config/auth/create', name: resident.name, group_ids: ['system-users'], local_only: true });
    const { user } = created as { user: { id: string } };
    await ask(owner, { type: 'config/auth_provider/homeassistant/create', user_id: user.id, username: resident.username, password: resident.password });
    const residentUser = await login(visitor, url, resident);
    assert.equal(residentUser.is_admin, false);
    assert.notEqual(residentUser.id, ownerUser.id);
    await allCards(visitor, url);
    await assert.rejects(ask(visitor, save(settingsPath, { home_cards: changed, views: [settingsView] })), /unauthorized/i);
    stage = 'WebSocket reconnection';
    const reconnected = visitor.waitForEvent('websocket');
    assert.ok(disconnectResident);
    disconnectResident();
    await reconnected;
    await ask(visitor, { type: 'get_config' });
    stage = 'settings save and reload';
    await saveSettings(message => ask(owner, message), changed, { settings });
    await assert.rejects(saveSettings(message => ask(owner, message), settings, { settings }), /changed the settings meanwhile/i);
    await allCards(visitor, url);
    const persisted = await ask(visitor, { type: 'lovelace/config', url_path: settingsPath, force: true });
    assert.deepEqual((persisted as { home_cards: unknown }).home_cards, changed);
    stage = 'private module failure on two mounted cards';
    const broken = { ...appliance.settings, modules: {
      'home-connect': 'export default () => ({ read() { throw new Error("fixture read failed"); } });',
    } };
    const failed = owner.waitForEvent('console', message => message.type() === 'error' &&
      message.text().includes('Device module "home-connect"') && message.text().includes('fixture read failed'));
    await saveSettings(message => ask(owner, message), broken, { settings: changed });
    await Promise.all([failed, pair(owner, url, 'Offline')]);

    stage = 'corrected module and recovery mode';
    await saveSettings(message => ask(owner, message), appliance.settings, { settings: broken });
    await pair(owner, url, 'Error');
    await pair(owner, url, 'Offline', true);
    await pair(owner, url, 'Error');

    stage = 'administrator to resident in the same tab';
    const switched = await switchAccount(owner, url, resident);
    assert.equal(switched.id, residentUser.id);
    assert.equal(switched.is_admin, false);
    await pair(owner, url, 'Error');
    await assert.rejects(ask(owner, save(settingsPath, { home_cards: changed, views: [settingsView] })), /unauthorized/i);
    stage = 'resident back to administrator in the same tab';
    const returned = await switchAccount(owner, url, admin);
    assert.equal(returned.id, ownerUser.id);
    assert.equal(returned.is_admin, true);
    await saveSettings(message => ask(owner, message), changed, { settings: appliance.settings });
    assert.deepEqual(errors, []);
    console.log(`Home Assistant ${process.argv[2]} authenticated frontend verified with ${cardTags.length} cards and two accounts`);
  } finally {
    await browser.close();
  }
});
