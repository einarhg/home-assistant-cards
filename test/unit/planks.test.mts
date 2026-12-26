// The wooden boards on the plan: which way they run, where they are, and that they stay the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planksSvg } from '../../src/features/floorplan/planks.ts';
import { exampleHome } from '../example.mts';

const floor = exampleHome().floors[0]!;
const drawn = (run: 'across' | 'down') => planksSvg({ ...floor, planks: { run } });
/** The long gaps between rows of boards: from one end of the plan to the other. */
const rows = (svg: string) => [.../class="seams" d="([^"]+)"/.exec(svg)![1]!.matchAll(/M([\d.-]+) ([\d.-]+)L([\d.-]+) ([\d.-]+)/g)]
  .map((line) => line.slice(1).map(Number) as [number, number, number, number]).filter(([x1, y1, x2, y2]) => Math.hypot(x2 - x1, y2 - y1) >= Math.min(floor.view.w, floor.view.h));

test('boards run the way the home says, 20 cm wide', () => {
  const [across, down] = [rows(drawn('across')), rows(drawn('down'))];
  assert.ok(across.length > 10 && across.every(([, y1, , y2]) => y1 === y2));
  assert.ok(down.length > 10 && down.every(([x1, , x2]) => x1 === x2));
  assert.ok(Math.abs(across[1]![1] - across[0]![1] - 0.2 * floor.unitsPerMetre) < 0.2);
});

test('they are indoors only, not under furniture, and the same every time', () => {
  const svg = drawn('across');
  const [, clip = ''] = /<clipPath id="cl-planks">(.*?)<\/clipPath>/.exec(svg)!;
  assert.equal(clip.split('<polygon').length - 1, floor.rooms.filter(({ outdoor }) => !outdoor).length);
  assert.ok(/<mask id="planks-bare".*?transform="translate/.test(svg));
  assert.equal(svg, drawn('across'));
  assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
  assert.equal(planksSvg(floor), '', 'plain unless set');
});
