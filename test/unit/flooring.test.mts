// Wooden boards and tiles on the plan: which way boards run, where each is, and that they stay the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { floorColours, flooringSvg, PLAIN } from '../../src/features/floorplan/flooring.ts';
import { rgbOf } from '../../src/ui/colors.ts';
import { exampleHome } from '../example.mts';

const floor = exampleHome().floors[0]!;
const drawn = (run: 'across' | 'down') => flooringSvg({ ...floor, flooring: { colour: '#c4a27a', boards: run } });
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
  const [, clip = ''] = /<clipPath id="cl-boards">(.*?)<\/clipPath>/.exec(svg)!;
  assert.equal(clip.split('<polygon').length - 1, floor.rooms.filter(({ outdoor }) => !outdoor).length);
  assert.ok(/<mask id="floor-bare".*?transform="translate/.test(svg));
  assert.equal(svg, drawn('across'));
  assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
  assert.equal(flooringSvg(floor), '', 'plain unless set');
});

test('a room with tiles has those instead of boards, and its own colour', () => {
  const rooms = floor.rooms.map((room) => (room.id === 'bathroom' ? { ...room, tiles: '#d6d8d9' } : room));
  const svg = flooringSvg({ ...floor, rooms, flooring: { colour: '#c4a27a', boards: 'across' } }), polygons = (id: string) => new RegExp(`<clipPath id="${id}">(.*?)</clipPath>`).exec(svg)?.[1]?.split('<polygon').length;
  const indoors = floor.rooms.filter(({ outdoor }) => !outdoor).length;
  assert.equal(polygons('cl-boards'), indoors); // one less, and what is before the first
  assert.equal(polygons('cl-tiles'), 2);
  assert.match(svg, /class="joints" d="M/);
  assert.doesNotMatch(flooringSvg({ ...floor, rooms }), /cl-boards/, 'tiles alone');
  const colours = floorColours({ rooms, flooring: { colour: '#443328', boards: 'across' } });
  rooms.forEach(({ id, outdoor }, i) => assert.deepEqual(colours[i], outdoor ? undefined : rgbOf(id === 'bathroom' ? '#d6d8d9' : '#443328'), id));
});

test('a plain room has neither boards nor tiles', () => {
  const rooms = floor.rooms.map((room) => ({ ...room, plain: room.id !== 'kitchen' }));
  const svg = flooringSvg({ ...floor, rooms, flooring: { colour: '#c4a27a', boards: 'across' } });
  assert.equal(/<clipPath id="cl-boards">(.*?)<\/clipPath>/.exec(svg)![1]!.split('<polygon').length, 2);
  assert.equal(floorColours({ rooms, flooring: { colour: '#c4a27a', boards: 'across' } }).filter((colour) => colour && colour !== PLAIN).length, 1);
});

test('a floor can have a colour and no boards', () => {
  const flooring = { colour: '#3d3631' };
  assert.equal(flooringSvg({ ...floor, flooring }), '', 'nothing is drawn on it');
  assert.deepEqual(floorColours({ ...floor, flooring })[floor.rooms.findIndex(({ outdoor }) => !outdoor)], rgbOf('#3d3631'));
});
