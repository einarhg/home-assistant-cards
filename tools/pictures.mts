// Draws the pictures in docs/pictures/ for README.md, which Home Assistant's Marketplace shows too.
//
//   npm run build && npm run pictures [-- <picture>]
//
// picture-scenes.mts says what is on them.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as mdi from '@mdi/js';
import { chromium } from 'playwright';
import type { Page } from 'playwright';
import type { Scenario } from '../test/fixture-types.mts';
import { load, openPage, prepare, readCards, VIEWPORTS } from '../test/page.mts';
import { coverSvg, screens } from './picture-scenes.mts';

type Screen = keyof typeof screens;
/** A screen in a frame, `width` pixels wide on the picture. */
interface Device { screen: Screen; width: number; size?: readonly [number, number]; left?: number; top?: number }
const WIDE = [1280, 800] as const;
const one = (screen: Screen): Device[] => [{ screen, width: 1200, size: WIDE }];
/** The devices on every picture, from back to front. */
const PICTURES: Record<string, Device[]> = {
  'home-map': [{ screen: 'home', width: 1400, size: WIDE }, { screen: 'phone', width: 300, left: 1280, top: 250 }],
  lights: one('lights'), climate: one('climate'), chores: one('chores'), music: one('music'), overview: one('overview'),
  phones: (['phone', 'phone-lights', 'phone-climate'] as const).map((screen, i) => ({ screen, width: 370, left: i * 415 })),
  panel: [{ screen: 'panel', width: 1200 }],
};

const font = readFileSync(createRequire(import.meta.url).resolve('@fontsource-variable/roboto/files/roboto-latin-wght-normal.woff2')).toString('base64');
const data = (type: string, bytes: Buffer) => `data:${type};base64,${bytes.toString('base64')}`;

/** Home Assistant's icons and font, before the harness puts something plain in their place, and covers for the music. */
async function dress(page: Page) {
  await page.addInitScript((icons: Record<string, unknown>) => customElements.define('ha-icon', class extends HTMLElement {
    static observedAttributes = ['icon'];
    attributeChangedCallback() {
      const path = icons[(this.getAttribute('icon') ?? '').replace(/[:-]+(\w)/g, (_, letter: string) => letter.toUpperCase())];
      if (!path) console.error('no such icon: ' + this.getAttribute('icon'));
      (this.shadowRoot ?? this.attachShadow({ mode: 'open' })).innerHTML = `<style>:host{display:inline-flex;vertical-align:middle;
        width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px)}svg{width:100%;height:100%;fill:currentColor}</style><svg viewBox="0 0 24 24"><path d="${path}"/></svg>`;
    }
  }), { ...mdi });
  await page.route('**/api/media_player_proxy/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: coverSvg(route.request().url()) }));
  await load(page);
  await page.addStyleTag({ content: `@font-face{font-family:Roboto;font-weight:100 900;src:url(${data('font/woff2', Buffer.from(font, 'base64'))})}` });
  await page.evaluate(() => document.fonts.load('16px Roboto'));
}

const browser = await chromium.launch();
const problems: string[] = [];
/** One screen as somebody sees it, twice as sharp. */
async function shoot(screen: Screen, size?: readonly [number, number]) {
  const page = await openPage(browser, readCards(), { timezone: 'America/New_York', sharp: 2 }, (text) => problems.push(`${screen}: ${text}`));
  await dress(page);
  const scenario = { name: screen, ...screens[screen] };
  const args = await prepare(page, { tag: 'floorplan-panel-card', scenarios: [] }, scenario);
  if (size) await page.setViewportSize({ width: size[0], height: size[1] });
  await page.evaluate((args) => window.mount(...args), args);
  await page.waitForTimeout(1500); // the lamps fade in
  const bytes = await page.screenshot();
  await page.close();
  return bytes;
}

/** Puts the screens in frames on nothing, so that a picture goes with a light page and a dark one. As WebP: a fifth of a PNG. */
async function compose(devices: Device[]) {
  const frames = await Promise.all(devices.map(async ({ screen, width, size, left = 0, top = 0 }) => {
    const [w, h] = size ?? VIEWPORTS[(screens[screen] as Pick<Scenario, 'viewport'>).viewport ?? 'wide'];
    const [bezel, corner] = w < h ? [10, 34] : [12, 18];
    const inside = `width:${width - 2 * bezel}px;height:${Math.round((width - 2 * bezel) * h / w)}px`;
    return `<img src="${data('image/png', await shoot(screen, size))}" style="position:absolute;left:${left}px;top:${top}px;${inside};
      padding:${bezel}px;border-radius:${corner + bezel}px;background:#05070c;border:1px solid #3a4358;clip-path:inset(0 round ${corner + bezel}px)">`;
  }));
  const page = await browser.newPage({ viewport: { width: 1700, height: 1000 } });
  await page.setContent(`<body style="margin:0;position:relative">${frames.join('')}</body>`);
  const { width, height } = await page.evaluate(() => {
    const boxes = Array.from(document.images, (image) => image.getBoundingClientRect());
    return { width: Math.max(...boxes.map(({ right }) => right)), height: Math.max(...boxes.map(({ bottom }) => bottom)) };
  });
  const png = data('image/png', await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width, height } }));
  const webp = await page.evaluate(async (png) => {
    const image = await createImageBitmap(await (await fetch(png)).blob());
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    canvas.getContext('2d')!.drawImage(image, 0, 0);
    return canvas.toDataURL('image/webp', 0.9);
  }, png);
  await page.close();
  return Buffer.from(webp.split(',')[1]!, 'base64');
}

const only = process.argv.slice(2);
const unknown = only.filter((name) => !PICTURES[name]);
if (unknown.length) throw new Error(`no such picture: ${unknown.join(', ')}. There are ${Object.keys(PICTURES).join(', ')}`);
try {
  mkdirSync('docs/pictures', { recursive: true });
  await Promise.all((only.length ? only : Object.keys(PICTURES)).map(async (name) => {
    const bytes = await compose(PICTURES[name]!);
    writeFileSync(`docs/pictures/${name}.webp`, bytes);
    console.log(`${name}.webp  ${Math.round(bytes.length / 1024)} kB`);
  }));
} finally {
  await browser.close();
}
if (problems.length) throw new Error(problems.join('\n'));
