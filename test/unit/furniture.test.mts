// Furniture on the plan: each piece is drawn for its size, and leaves out what lies under it.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import type { Browser } from 'playwright';
import { furnitureSvg, SYMBOLS } from '../../src/features/floorplan/furniture/index.ts';

let browser: Browser;
before(async () => { browser = await chromium.launch(); });
after(() => browser.close());

const count = (svg: string, look: string) => svg.split(`class="f ${look}"`).length - 1;

test('each piece is as large as its size says, at any size', async () => {
  const page = await browser.newPage();
  for (const part of [0.6, 1, 1.7]) {
    const pieces = Object.entries(SYMBOLS).map(([symbol, { size: [w, h] }]) => ({ symbol, size: [w * 85 * part, h * 85 * part] as const }));
    await page.setContent(pieces.map(({ symbol, size }) => `<svg>${furnitureSvg([{ symbol, at: [0, 0], size }])}</svg>`).join(''));
    const drawn = await page.evaluate(() => Array.from(document.querySelectorAll('svg'), (svg) => {
      // Without the shadow, which falls beside the piece
      const boxes = Array.from(svg.querySelectorAll<SVGGElement>('g[transform]:not(.shade)')).filter((g) => !g.closest('defs')).map((g) => g.getBBox());
      return boxes.map(({ x, y, width, height }) => [x, y, x + width, y + height]);
    }));
    pieces.forEach(({ symbol, size: [w, h] }, i) => {
      const [box] = drawn[i]!, edges = [-w / 2, -h / 2, w / 2, h / 2];
      assert.ok(box, `${symbol} is drawn`);
      box.forEach((edge, n) => {
        const over = (edge - edges[n]!) * (n < 2 ? -1 : 1);
        assert.ok(over < 2 && over > -0.09 * Math.max(w, h) - 1, `${symbol} at ${part}: its edge ${n} is ${over.toFixed(1)} off`);
      });
    });
  }
  await page.close();
});

test('a wider sofa has more cushions, and a wider bed another pillow', () => {
  const soft = (symbol: string, metres: number, deep: number) => count(furnitureSvg([{ symbol, at: [0, 0], size: [metres * 85, deep * 85] }]), 'soft');
  assert.deepEqual([1.4, 2.2, 3].map((wide) => soft('sofa', wide, 0.9)), [2, 4, 6], 'a seat and a back for each person');
  assert.deepEqual([2.4, 3].map((wide) => soft('chaise-sofa', wide, 1.7)), [4, 6], 'and the chaise longue with its own');
  assert.deepEqual([0.9, 1.6].map((wide) => soft('bed', wide, 2)), [2, 3], 'the duvet and the pillows');
});

test('a piece is turned, mirrored and coloured, and one that nobody knows is left out', () => {
  const svg = furnitureSvg([{ symbol: 'chaise-sofa', at: [300, 200], turn: 270, mirror: true, colour: '#2f6470' }, { symbol: 'piano', at: [1, 1] }]);
  assert.match(svg, /<g transform="translate\(300 200\) rotate\(270\) scale\(-1 1\)"><path d="[^"]+" class="f base" style="fill:#2f64708c"\/>/);
  assert.doesNotMatch(svg, /translate\(1 1\)|NaN|undefined|Infinity/);
  assert.equal(furnitureSvg([{ symbol: 'piano', at: [1, 1] }]), '');
});

test('rugs lie under everything, and chairs and worktops under tables and sinks', () => {
  const all = ['sink', 'counter', 'table', 'chair', 'rug'].map((symbol, i) => ({ symbol, at: [i, 0] as const }));
  const places = [...furnitureSvg(all.map((one) => ({ ...one, at: [...one.at] }))).replace(/<defs>.*<\/defs>/, '').matchAll(/<g transform="translate\((\d) 0\)">|mask="url\(#([\w-]+)\)"/g)];
  assert.deepEqual(places.map(([, at, mask]) => mask ?? all[Number(at)]!.symbol),
    ['furniture-floor', 'rug', 'furniture-free', 'counter', 'chair', 'sink', 'table']);
});
