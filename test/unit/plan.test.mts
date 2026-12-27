// Floor plans: walls with their openings cut out, doors that turn, what the checker finds, and lining up a robot's map.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { loadHome, readSettings } from '../../config/load.mts';
import type { Settings } from '../../config/load.mts';
import { fitMatrix } from '../../src/devices/vacuum/fit.ts';
import { checkPlan } from '../../src/features/floorplan/check.ts';
import { readHome } from '../../src/home/home.ts';
import { areaOf, cut, door, geometry } from '../../src/home/plan.ts';
import { pictureData } from '../../tools/plan.mts';

test('openings are cut out of a wall at any angle, and a wall that is whole stays whole', () => {
  assert.deepEqual(cut([[[0, 0], [100, 0], [100, 80]]], [[[20, 0], [40, 0]]]), [[[0, 0], [20, 0]], [[40, 0], [100, 0], [100, 80]]]);
  assert.deepEqual(cut([[[0, 0], [100, 100]]], [[[30, 30], [50, 50]]]), [[[0, 0], [30, 30]], [[50, 50], [100, 100]]]);
  assert.deepEqual(cut([[[0, 0], [100, 0]]], [[[20, 5], [40, 5]]]), [[[0, 0], [100, 0]]], 'an opening beside the wall');
  assert.deepEqual(cut([[[0, 0], [50, 0]]], [[[50, 0], [80, 0]]]), [[[0, 0], [50, 0]]], 'a wall that ends at the door');
});

test('a door turns on its hinge, to the side it opens', () => {
  const opening = { type: 'door', from: [0, 0], to: [80, 0] } as const;
  assert.deepEqual(door(opening, 0), { id: 'door-0', leaf: 'M0 0H80', arc: 'M80 0A80 80 0 0 0 0 -80', hinge: [0, 0], turn: -90 });
  assert.deepEqual([door({ ...opening, swing: 'right' }, 0).arc, door({ ...opening, swing: 'right' }, 0).turn], ['M80 0A80 80 0 0 1 0 80', 90]);
  assert.deepEqual(door({ ...opening, id: 'front', hinge: 'to', leaf: 'open' }, 0).leaf, 'M80 0V-80');
});

test('the examples have plans that nothing is wrong with', () => {
  for (const name of ['example', 'studio', 'townhouse']) {
    for (const { floor, problems } of checkPlan(loadHome(name), (readSettings(name) as Settings).plan!.floors)) assert.deepEqual(problems, [], `${name} ${floor.id}`);
  }
});

test('rooms are as big as on the map, and mistakes in a drawing are named with a place', () => {
  assert.equal(areaOf([[0, 0], [100, 0], [100, 50], [0, 50]]), 5000);
  const settings = readSettings('studio') as Settings;
  settings.rooms.nook = { name: 'Nook' };
  const [floor] = settings.plan!.floors;
  const loft = floor!.rooms.loft!;
  loft.outline = [[20, 20], [500, 20], [500, 420], [20, 420]];
  loft.label = [600, 100];
  floor!.rooms.nook = { outline: [[400, 20], [560, 20], [560, 200], [400, 200]], label: [520, 100] };
  floor!.openings!.push({ id: 'lost', type: 'door', from: [300, 200], to: [380, 200] }, { id: 'wide', type: 'door', from: [20, 100], to: [20, 300] });
  floor!.furniture = [{ symbol: 'piano', at: [100, 100] }];
  loft.lamps!.push({ name: 'Shelf', lights: ['light.shelf'], at: [100, 60], strip: [[30, 40], [30, 22], [700, 60]] },
    { name: 'Globes', lights: ['light.globes'], at: [100, 200], spots: [[100, 260], [690, 260]] },
    { name: 'Track', lights: ['light.track'], at: [100, 140], beams: [{ at: [100, 140], to: [690, 140] }, { at: [690, 150], to: [100, 150] }] });
  const { home } = readHome(settings);
  const [{ rooms, problems } = { rooms: [], problems: [] }] = checkPlan(home!, settings.plan!.floors);
  assert.equal(rooms[0]!.squareMetres.toFixed(1), '26.6');
  assert.match(problems[0]!, /^loft and nook overlap by 2\.\d m², at \[\d+, \d+\]$/);
  assert.match(problems[1]!, /^\d\.\d m² inside the walls belongs to no room, at \[5\d\d, \d+\]$/);
  assert.deepEqual(problems.slice(2), ['door lost is on no wall, at [300, 200]', 'door wide is 2.35 m wide', 'the label is outside loft, at [600, 100]',
    'the strip Shelf is under a wall, at [30, 22]', 'the strip Shelf is outside loft, at [700, 60]', 'a bulb of Globes is outside loft, at [690, 260]',
    'a bulb of Track is outside loft, at [690, 150]',
    'there is no symbol "piano"']);
});

test('a map that can’t be drawn is refused, not left out, and its name says nothing', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'plan-')) + '/';
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 40, height: 30 } });
    writeFileSync(folder + 'photo.png', await page.screenshot({ type: 'jpeg' }));
    assert.match(await pictureData(page, folder, 'photo.png'), /^data:image\/png;base64,/);
    writeFileSync(folder + 'map.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><path d="M0 0h40"/></svg>');
    writeFileSync(folder + 'map.pdf', '%PDF-1.7');
    writeFileSync(folder + 'renamed.png', '%PDF-1.7');
    for (const file of ['map.svg', 'map.pdf', 'renamed.png']) {
      await assert.rejects(pictureData(page, folder, file), { message: `${file} can't be drawn under the plan. Save it as a PNG, JPEG or WebP, and measure in that one` });
    }
  } finally {
    await browser.close();
    rmSync(folder, { recursive: true });
  }
});

test('three places line up a robot’s map, turned, mirrored and scaled, and a fourth shows a mistake', () => {
  const place = ([x, y]: [number, number]): [number, number] => [0.1 * y + 350, -0.1 * x + 240];
  const robot: [number, number][] = [[0, 0], [2000, 500], [-1000, 3000]];
  const { matrix, off } = fitMatrix(robot.map((p) => [p, place(p)] as const))!;
  assert.deepEqual(matrix.map((n) => Number(n.toFixed(6)) + 0), [0, 0.1, 350, -0.1, 0, 240]);
  assert.ok(Math.max(...off) < 0.001);
  const wrong = fitMatrix([...robot.map((p) => [p, place(p)] as const), [[1000, 1000], [900, 900]]])!;
  assert.ok(Math.max(...wrong.off) > 40);
  assert.equal(fitMatrix([[[0, 0], [0, 0]], [[1, 1], [1, 1]]]), undefined, 'two are too few');
  assert.equal(fitMatrix([[[0, 0], [0, 0]], [[1, 1], [1, 1]], [[2, 2], [2, 2]]]), undefined, 'and so are three on one line');
});

test('a plan’s walls block, its windows and railings don’t', () => {
  const { walls, windows, railing, paths } = geometry({ id: 'a', view: [0, 0, 100, 100], walls: { outer: [[[0, 0], [100, 0]]], railing: [[[0, 50], [100, 50]]] }, openings: [{ type: 'window', from: [40, 0], to: [60, 0] }], rooms: {} });
  assert.deepEqual([walls.length, windows.length, railing.length], [2, 1, 1]);
  assert.equal(paths.outer, 'M0 0H40 M60 0H100');
});
