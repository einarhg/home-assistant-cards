// Helps to draw a floor plan. docs/floor-plan.md says how.
//
//   npm run plan [-- <home>]                      checks the plan and says how big every room is, and draws each floor with a
//                                                 metre grid into config/<home>/preview/. With a picture of the home behind it if
//                                                 pictures.json in that folder names one
//   npm run plan -- robot 0,0=356,238 …           the matrix for a robot's map, from three or more places: x,y on the robot's
//                                                 map = x,y on the plan

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import type { Page } from 'playwright';
import { folderOf, loadHome, readSettings, selected } from '../config/load.mts';
import type { Settings } from '../config/load.mts';
import { checkPlan } from '../src/features/floorplan/check.ts';
import type { FloorCheck } from '../src/features/floorplan/check.ts';
import { furnitureSvg } from '../src/features/floorplan/furniture/index.ts';
import { lampPath } from '../src/features/floorplan/lamp-shape.ts';
import { isDrawn, tvScreen } from '../src/features/floorplan/tv.ts';
import { devicesOf } from '../src/home/home.ts';
import type { Home } from '../src/home/home.ts';
import { points } from '../src/home/plan.ts';
import type { Point } from '../src/home/plan.ts';

export type Pair = readonly [robot: Point, plan: Point];

/** Solves three equations with three unknowns, or nothing when they say too little (all places on one line). */
function solve(m: number[][], v: number[]) {
  const a = m.map((row, i) => [...row, v[i]!]);
  for (let c = 0; c < 3; c++) {
    const pivot = [0, 1, 2].slice(c).sort((p, q) => Math.abs(a[q]![c]!) - Math.abs(a[p]![c]!))[0]!;
    [a[c], a[pivot]] = [a[pivot]!, a[c]!];
    if (Math.abs(a[c]![c]!) < 1e-9) return undefined;
    for (let r = 0; r < 3; r++) if (r !== c) {
      const f = a[r]![c]! / a[c]![c]!;
      for (let k = c; k < 4; k++) a[r]![k] = a[r]![k]! - f * a[c]![k]!;
    }
  }
  return a.map((row, i) => row[3]! / row[i]!);
}

/** The matrix that fits the places best, and how far off each one is, in plan units. */
export function fitMatrix(pairs: readonly Pair[]) {
  if (pairs.length < 3) throw new Error('three places are needed, not on one line');
  // Around their middle the numbers stay small.
  const mean = (get: (p: Pair) => number) => pairs.reduce((s, p) => s + get(p), 0) / pairs.length;
  const [mx, my] = [mean((p) => p[0][0]), mean((p) => p[0][1])];
  const rows = pairs.map(([[x, y]]) => [x - mx, y - my, 1]);
  const normal = [0, 1, 2].map((i) => [0, 1, 2].map((j) => rows.reduce((s, r) => s + r[i]! * r[j]!, 0)));
  const fit = (axis: 0 | 1) => {
    const found = solve(normal, [0, 1, 2].map((i) => rows.reduce((s, r, n) => s + r[i]! * pairs[n]![1][axis], 0)));
    if (!found) throw new Error('the places are on one line: take one that is off it');
    const [a, b, c] = found as [number, number, number];
    return [a, b, c - a * mx - b * my] as const;
  };
  const [a, b, c] = fit(0);
  const [d, e, f] = fit(1);
  const matrix = [a, b, c, d, e, f].map((n) => Number(n.toPrecision(7)));
  const off = pairs.map(([[x, y], [px, py]]) => Math.hypot(a * x + b * y + c - px, d * x + e * y + f - py));
  return { matrix, off };
}

interface Picture { file: string; pixels_per_metre: number; origin: Point }

/** Text in the drawing. */
const esc = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

/** A drawing for checking, not for looking at: walls, outlines, names, sizes, lamps and devices on a metre grid. */
function drawingOf({ floor, rooms }: FloorCheck, home: Home, picture?: Picture & { data: string }) {
  const { view: { x, y, w, h }, unitsPerMetre: u, paths } = floor;
  const lines: string[] = [];
  const text = (tx: number, ty: number, words: string, size = 18, more = '') => `<text x="${tx}" y="${ty}" font-size="${size}" ${more}>${esc(words)}</text>`;
  for (let n = Math.ceil(x / 100) * 100; n <= x + w; n += 100) lines.push(`<path d="M${n} ${y}v${h}" class="g"/>${text(n + 3, y + 16, String(n), 15, 'class="n"')}`);
  for (let n = Math.ceil(y / 100) * 100; n <= y + h; n += 100) lines.push(`<path d="M${x} ${n}h${w}" class="g"/>${text(x + 3, n - 4, String(n), 15, 'class="n"')}`);
  const scale = picture ? u / picture.pixels_per_metre : 1;
  const devices = home.devices.flatMap((d) => {
    const at = 'at' in d ? d.at : undefined;
    return at && floor.rooms.some(({ id }) => id === d.room?.id) ? [`<rect x="${at[0] - 9}" y="${at[1] - 9}" width="18" height="18" class="d"/>${text(at[0] + 13, at[1] + 5, d.id, 14)}`] : [];
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}" font-family="sans-serif">
  <style>.g{stroke:#0a62;fill:none}.n{fill:#064}.room{fill:#2a7bff18;stroke:#2a7bff;stroke-width:2}.wall{fill:none;stroke:#111;stroke-width:7}.win{fill:none;stroke:#19b5e8;stroke-width:7}.rail{fill:none;stroke:#888;stroke-width:4}.door{fill:none;stroke:#d2691e;stroke-width:3}.s{fill:none;stroke:#f5a800;stroke-width:5;stroke-linecap:round}.l{fill:#f5a80055;stroke:#c77700;stroke-width:2}.d{fill:#c2185b}.f{fill:none;stroke:#777}.shade{display:none}.tv{stroke:#333;stroke-width:7}</style>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>
  ${picture ? `<image href="${picture.data}" x="0" y="0" transform="scale(${scale}) translate(${-picture.origin[0]} ${-picture.origin[1]})" opacity=".55"/>` : ''}
  ${lines.join('')}
  ${floor.rooms.map((r) => `<polygon points="${points(r.outline)}" class="room"/>`).join('')}
  ${furnitureSvg(floor.furniture, u)}
  ${devicesOf(home, 'tv').filter(isDrawn).filter(({ room }) => floor.rooms.some(({ id }) => id === room?.id)).map((tv) => tvScreen(tv, u)).join('')}
  <path d="${paths.outer} ${paths.inner}" class="wall"/><path d="${paths.windows}" class="win"/><path d="${paths.railing}" class="rail"/>
  ${floor.doors.map((d) => `<path d="${d.leaf}" class="door"/><path d="${d.arc}" class="door" stroke-dasharray="6 6"/>`).join('')}
  ${floor.rooms.flatMap((r) => r.lamps.map((l) => `<path d="${esc(lampPath(l) ?? '')}" class="s"/><circle cx="${l.x}" cy="${l.y}" r="10" class="l"/>${text(l.x + 13, l.y + 5, l.name, 13)}`)).join('')}
  ${devices.join('')}
  ${floor.rooms.map((r, i) => text(r.label[0], r.label[1], `${r.name} · ${rooms[i]!.squareMetres.toFixed(1)} m²`, 20, 'text-anchor="middle" font-weight="700"')).join('')}
</svg>`;
}

/** The map as an address in the drawing. The browser goes by its bytes, whatever the file is called, and leaves out what it can't draw. */
export async function pictureData(page: Pick<Page, 'evaluate'>, folder: string, file: string) {
  const data = `data:image/png;base64,${readFileSync(folder + file, 'base64')}`;
  const drawn = await page.evaluate((src) => Object.assign(new Image(), { src }).decode().then(() => true, () => false), data);
  if (!drawn) throw new Error(`${file} can't be drawn under the plan. Save it as a PNG, JPEG or WebP, and measure in that one`);
  return data;
}

async function preview(name: string, checks: FloorCheck[], home: Home) {
  const folder = folderOf(name);
  const file = folder + 'pictures.json';
  const pictures = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as Record<string, Picture | undefined> : {};
  mkdirSync(folder + 'preview', { recursive: true });
  const browser = await chromium.launch();
  try {
    await Promise.all(checks.map(async (check) => {
      const { floor } = check;
      const p = pictures[floor.id];
      const page = await browser.newPage({ viewport: { width: Math.ceil(floor.view.w), height: Math.ceil(floor.view.h) } });
      const svg = drawingOf(check, home, p && { ...p, data: await pictureData(page, folder, p.file) });
      await page.setContent(`<body style="margin:0">${svg}</body>`);
      await page.waitForFunction(() => [...document.querySelectorAll('image')].length === 0 || document.readyState === 'complete');
      writeFileSync(`${folder}preview/${floor.id}.png`, await page.screenshot());
      console.log(`  drawn: config/${name}/preview/${floor.id}.png${p ? ` over ${p.file}` : ''}`);
    }));
  } finally {
    await browser.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === 'robot') {
    const pairs = args.slice(1).map((pair): Pair => {
      const n = pair.split(/[=,]/).map(Number);
      if (n.length !== 4 || !n.every(Number.isFinite)) throw new Error(`"${pair}" should be x,y=x,y: on the robot's map, then on the plan`);
      return [[n[0]!, n[1]!], [n[2]!, n[3]!]];
    });
    const { matrix, off } = fitMatrix(pairs);
    console.log(`"matrix": [${matrix.join(', ')}]`);
    if (Math.max(...off) > 1) console.log(`The places are off by ${off.map((n) => n.toFixed(0)).join(', ')} plan units. Over 40 for one of them: that place is probably wrong`);
    return;
  }
  const name = args[0] ?? selected;
  const home = loadHome(name);
  const checks = checkPlan(home, (readSettings(name) as Settings).plan?.floors ?? []);
  if (!checks.length) return console.log(`${name} has no floor plan yet`);
  for (const { floor, rooms, problems } of checks) {
    console.log(`${floor.name}\n${rooms.map((r) => `  ${r.squareMetres.toFixed(1).padStart(6)} m²  ${r.name}`).join('\n')}`);
    console.log(problems.length ? problems.map((p) => '  LOOK AT  ' + p).join('\n') : '  nothing looks wrong');
  }
  const missing = home.rooms.filter(({ id }) => !home.floors.some((f) => f.rooms.some((r) => r.id === id)));
  if (missing.length) console.log(`Not on the plan: ${missing.map((r) => r.name).join(', ')}`);
  await preview(name, checks, home);
}

if (/plan\.mts$/.test(process.argv[1] || '')) {
  main().catch((error: unknown) => {
    console.error(`plan: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
