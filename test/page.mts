// The page on which the browser tests draw cards: the harness, the built cards, pictures that stand in for Home Assistant's, and
// nothing from anywhere else.

import type { Browser, Page } from 'playwright';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSettings } from '../config/load.mts';
import type { Settings } from '../config/load.mts';
import { buildHarness } from './harness-bundle.mts';
import type { Fixture, Scenario } from './fixture-types.mts';

const HERE = dirname(fileURLToPath(import.meta.url));
const HARNESS = 'http://cards.test/harness.html';
const html = readFileSync(join(HERE, 'harness.html'));
const script = await buildHarness();

/** The cards as they were built, or another build of them. */
export function readCards(file = join(HERE, '..', 'dist', 'home-cards.js')) {
  if (!existsSync(file)) throw new Error(`${file} not found: run npm run build first`);
  return readFileSync(file);
}

export const VIEWPORTS = { wide: [1400, 900], tablet: [1024, 768], phone: [390, 844], panel: [667, 375], low: [667, 319], tiny: [480, 272] } as const;

const homes = { example: readSettings('example') as Settings, townhouse: readSettings('townhouse') as Settings };
/** The scenario's home, with what is different in it. */
export function settingsOf({ home, base = 'example' }: Scenario) {
  if (home === null) return undefined;
  const settings = structuredClone(homes[base]);
  home?.(settings);
  return settings;
}

const MAP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect width="400" height="300" fill="#24324a"/><path d="M40 40h200v120h120v100H40z" fill="#4b6a8f" stroke="#9fb7d6" stroke-width="4"/><circle cx="150" cy="120" r="12" fill="#fff"/></svg>`;

const ART_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"><rect width="300" height="300" fill="#7c2d12"/><circle cx="150" cy="150" r="90" fill="#f59e0b"/><circle cx="150" cy="150" r="20" fill="#111"/></svg>`;

/** A poster in Plex's place, light as real ones may be, in a colour that goes with its number. */
const posterSvg = (n: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="360" viewBox="0 0 240 360"><rect width="240" height="360" fill="hsl(${n * 47 % 360} 45% 62%)"/><circle cx="120" cy="130" r="70" fill="#fff8"/><path d="M0 260L90 170L160 250L240 190V360H0Z" fill="#0007"/></svg>`;

/** A photo in a library's place: 1 is wide, 2 is tall, 3 is nearly white, and 4 is one that no browser shows. */
const photoSvg = (n: number) => {
  const [w, h] = n === 2 ? [800, 1200] : [1500, 1000], [sky, sun, hills] = n === 3 ? ['#fff', '#f4f4f4', '#fafafa'] : ['#5b8fc7', '#ffe7a8', '#39624a'];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${sky}"/><circle cx="${w * 0.7}" cy="${h * 0.3}" r="110" fill="${sun}"/><path d="M0 ${h * 0.75}L${w * 0.35} ${h * 0.45}L${w * 0.6} ${h * 0.7}L${w * 0.8} ${h * 0.55}L${w} ${h * 0.72}V${h}H0Z" fill="${hills}"/></svg>`;
};

/** Loads the page anew, so that nothing is left on it. */
export const load = (page: Page) => page.goto(HARNESS);

/**
 * A page to draw on, which asks for less movement: nothing is caught halfway. `problem` hears of every error on it. `sharp`: how many
 * dots a picture of it has for each pixel.
 */
export async function openPage(browser: Browser, cards: Buffer, { timezone, sharp = 1 }: Pick<Fixture, 'timezone'> & { sharp?: number }, problem: (text: string) => void) {
  const page = await browser.newPage({
    viewport: { width: VIEWPORTS.wide[0], height: VIEWPORTS.wide[1] }, reducedMotion: 'reduce', deviceScaleFactor: sharp,
    ...(timezone ? { timezoneId: timezone } : {}),
  });
  page.on('pageerror', (e) => problem(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problem(`console error: ${m.text()}`); });
  await page.route('**/*', (route) => {
    const { origin, pathname: path, searchParams } = new URL(route.request().url());
    if (path === '/photo/:/transcode') return route.fulfill({ contentType: 'image/svg+xml', body: posterSvg(Number(/\d+/.exec(searchParams.get('url')!))) });
    if (origin !== new URL(HARNESS).origin) return route.abort();
    if (path === '/harness.html') return route.fulfill({ contentType: 'text/html', body: html });
    if (path === '/harness.js') return route.fulfill({ contentType: 'text/javascript', body: script });
    if (path === '/card.js') return route.fulfill({ contentType: 'text/javascript', body: cards });
    if (path.startsWith('/api/plex_image_proxy/')) {
      return searchParams.has('authSig') ? route.fulfill({ contentType: 'image/svg+xml', body: posterSvg(Number(/\d+$/.exec(path))) }) : route.fulfill({ status: 401, body: '' });
    }
    if (path.startsWith('/immich/')) {
      const n = Number(path.split('/')[3]);
      if (!searchParams.has('authSig') || !path.endsWith('/preview/image/jpeg')) return route.fulfill({ status: 401, body: '' });
      return n === 4 ? route.fulfill({ contentType: 'image/heic', body: 'no picture' }) : route.fulfill({ contentType: 'image/svg+xml', body: photoSvg(n) });
    }
    if (path.startsWith('/api/image_proxy/')) return route.fulfill({ contentType: 'image/svg+xml', body: MAP_SVG });
    if (path.startsWith('/api/media_player_proxy/')) return route.fulfill({ contentType: 'image/svg+xml', body: ART_SVG });
    return route.fulfill({ status: 404, body: '' });
  });
  await load(page);
  return page;
}

/** Sets the page's size and clock for a scenario, and says what to mount. */
export async function prepare(page: Page, fixture: Fixture, sc: Scenario) {
  const tag = sc.tag || fixture.tag;
  const config = { type: `custom:${tag}`, ...(sc.config || {}) };
  const [width, height] = VIEWPORTS[sc.viewport || 'wide'];
  await page.setViewportSize({ width, height });
  const time = sc.time || fixture.time;
  if (time) await page.clock.setFixedTime(new Date(time));
  const args: Parameters<Window['mount']> = [tag, config, sc.states, { ...sc.hass, settings: settingsOf(sc) }, sc.prep || []];
  return args;
}
