// Compares two folders of screenshots pixel by pixel (e.g. the live card before a move and the new build):
//   node test/compare-shots.mjs <folder A> <folder B> [names...]
// For each PNG in A: identical, or how many pixels differ, the largest channel difference and where.
import { chromium } from 'playwright';
import { readFileSync, readdirSync } from 'node:fs';
const [, , A, B, ...only] = process.argv;
const names = only.length ? only : readdirSync(A).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4));
const b = await chromium.launch();
const page = await b.newPage();
await page.setContent('<html><body></body></html>');
let bad = 0;
for (const n of names) {
  const a64 = readFileSync(`${A}/${n}.png`).toString('base64');
  const b64 = readFileSync(`${B}/${n}.png`).toString('base64');
  const r = await page.evaluate(async ([x, y]) => {
    const load = (s) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = 'data:image/png;base64,' + s; });
    const [ia, ib] = await Promise.all([load(x), load(y)]);
    if (ia.width !== ib.width || ia.height !== ib.height) return { size: [ia.width, ia.height, ib.width, ib.height] };
    const px = (im) => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; };
    const da = px(ia), db = px(ib);
    let n = 0, mx = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let i = 0; i < da.length; i += 4) {
      const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]), Math.abs(da[i + 3] - db[i + 3]));
      if (d) { n++; mx = Math.max(mx, d); const p = i / 4, x = p % ia.width, y = Math.floor(p / ia.width); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    }
    return { n, mx, box: n ? [x0, y0, x1, y1] : null, w: ia.width, h: ia.height };
  }, [a64, b64]);
  if (r.size || r.n) bad++;
  console.log(n.padEnd(34), r.size ? `SIZE ${r.size}` : r.n ? `${r.n} px differ, max ${r.mx}, box ${r.box}` : 'identical');
}
console.log(bad ? `${bad} differ` : 'all identical');
await b.close();
