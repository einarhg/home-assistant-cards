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
import { load, openPage, prepare, readCards } from '../test/page.mts';
import { coverSvg, screens } from './picture-scenes.mts';
import { pictures, artboard } from './picture-layout.mts';
import type { Screen } from './picture-layout.mts';

const font = readFileSync(createRequire(import.meta.url).resolve('@fontsource-variable/roboto/files/roboto-latin-wght-normal.woff2')).toString('base64');
const data = (type: string, bytes: Buffer) => `data:${type};base64,${bytes.toString('base64')}`;

/** Home Assistant's icons and font, before the harness puts something plain in their place, and covers for the music. */
async function dress(page: Page, screen: Screen) {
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
  await page.route('**/immich/**', (route) => route.fulfill({ contentType: 'image/webp', path: 'tools/fjord.webp' }));
  await load(page);
  await page.addStyleTag({ content: `@font-face{font-family:Roboto;font-weight:100 900;src:url(${data('font/woff2', Buffer.from(font, 'base64'))})}` });
  if (screen === 'editor') await page.addStyleTag({ content: ':root{--header-height:0px}' });
  await page.evaluate(() => document.fonts.load('16px Roboto'));
}

const cards = readCards();
const problems: string[] = [];
/** Draw each screen once from the same card bundle the browser tests use. */
async function shoot(screen: Screen) {
  const page = await openPage(browser, cards, { timezone: 'America/New_York', sharp: 2 }, (text) => problems.push(`${screen}: ${text}`));
  try {
    await dress(page, screen);
    const scenario = { name: screen, ...screens[screen] };
    const args = await prepare(page, { tag: 'floorplan-panel-card', scenarios: [] }, scenario);
    if (screen === 'ground' || screen === 'upper') await page.setViewportSize({ width: 1220, height: 840 });
    if (screen === 'editor') await page.setViewportSize({ width: 1150, height: 880 });
    await page.evaluate((args) => window.mount(...args), args);
    if (screen === 'idle') await page.locator('.photos img').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.waitForTimeout(1500); // the lamps fade in
    if (screen === 'styles') {
      const options = page.locator('.skies');
      await options.locator('input:focus').evaluateAll((fields) => fields.forEach(input => (input as HTMLElement).blur()));
      return data('image/png', await options.screenshot());
    }
    if (screen === 'ground' || screen === 'upper') {
      // Isolate the actual drawings for the exploded view on the cover.
      const plan = page.locator('#plan');
      await plan.evaluate((element) => {
        const style = document.createElement('style');
        style.textContent = ':host{visibility:hidden}#plan{visibility:visible}#over{display:none}';
        element.append(style);
        document.documentElement.style.background = document.body.style.background = 'transparent';
      });
      return data('image/png', await plan.screenshot({ omitBackground: true }));
    }
    return data('image/png', await page.screenshot());
  } finally {
    await page.close();
  }
}

/** Composite in the browser and encode once, at the final size. */
async function compose(name: string) {
  const { height, screens: names, layout } = pictures[name]!;
  const photos = await Promise.all(names.map(shoot));
  const page = await browser.newPage({ viewport: { width: 1680, height } });
  try {
    await page.setContent(artboard(font, layout(...photos)));
    await page.evaluate(() => document.fonts.ready);
    const png = data('image/png', await page.screenshot({ omitBackground: true }));
    const webp = await page.evaluate(async (png) => {
      const image = await createImageBitmap(await (await fetch(png)).blob());
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
      canvas.getContext('2d')!.drawImage(image, 0, 0);
      return canvas.toDataURL('image/webp', 0.92);
    }, png);
    return Buffer.from(webp.split(',')[1]!, 'base64');
  } finally {
    await page.close();
  }
}

const only = process.argv.slice(2);
const unknown = only.filter((name) => !Object.hasOwn(pictures, name));
if (unknown.length) throw new Error(`no such picture: ${unknown.join(', ')}. There are ${Object.keys(pictures).join(', ')}`);
const browser = await chromium.launch();
try {
  mkdirSync('docs/pictures', { recursive: true });
  for (const name of only.length ? only : Object.keys(pictures)) {
    const bytes = await compose(name);
    if (problems.length) throw new Error(problems.join('\n'));
    writeFileSync(`docs/pictures/${name}.webp`, bytes);
    console.log(`${name}.webp  ${Math.round(bytes.length / 1024)} kB`);
  }
} finally {
  await browser.close();
}
