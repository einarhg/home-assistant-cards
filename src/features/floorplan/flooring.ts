// What the floors are like: their colour, wooden boards across the plan or down it, and tiles in the rooms that have them. The pattern lies over the
// light on the floor, only darker and lighter than what is below, so it shows in the light of a lamp as in that of the day. Light shows
// through furniture and rugs, so it is left out where those are.

import type { Floor, MapRoom } from '../../home/home.ts';
import { points } from '../../home/plan.ts';
import type { Point } from '../../home/plan.ts';
import { graded } from '../../ui/blend.ts';
import type { Rgb } from '../../ui/blend.ts';
import { rgbOf } from '../../ui/colors.ts';
import { outlinesSvg } from './furniture/index.ts';
import { randoms } from './outside/noise.ts';

/** A floor that a home says nothing about, in good daylight. Dark enough for the sun to show on it. */
export const PLAIN: Rgb = [70, 77, 90];

/** The colour of a floor in good daylight. */
export const floorColour = ({ flooring }: Pick<Floor, 'flooring'>): Rgb => (flooring ? rgbOf(flooring.colour) : PLAIN);

const isPlain = ({ outdoor, plain }: MapRoom) => outdoor || plain;

/** The colour of each room's floor. What is outdoors has none: it shows the sky. */
export const floorColours = (floor: Pick<Floor, 'rooms' | 'flooring'>): (Rgb | undefined)[] =>
  floor.rooms.map(({ outdoor, plain, tiles }) => (outdoor ? undefined : plain ? PLAIN : tiles ? rgbOf(tiles) : floorColour(floor)));

/** How much a floor throws back of the red, the green and the blue of a light, 0 to 1. A dark one swallows most of it. */
export const thrownBack = (colour: Rgb) => graded(colour, 1.5, 1.2).map((v) => v / 255);

/** In metres: how wide a board is, and how long the shortest is and how much longer the longest. */
const BOARD = { wide: 0.2, long: 1.1, more: 1.3 };
/** What the tones of the boards add to the floor, from dark to light. Close to each other: it is one calm floor, below all that matters. */
const TONES = ['rgba(0,0,0,.04)', 'rgba(0,0,0,.02)', '', 'rgba(255,246,230,.008)', 'rgba(255,246,230,.016)'];

/** The side of a tile, in metres. */
const TILE = 0.4;

type Drawn = Pick<Floor, 'view' | 'unitsPerMetre' | 'rooms' | 'furniture' | 'flooring'>;
/** What is drawn in some rooms only. */
function clipped(id: string, rooms: readonly MapRoom[], parts: string) {
  const shapes = rooms.map(({ outline }) => `<polygon points="${points(outline)}"/>`).join('');
  return shapes && `<clipPath id="${id}">${shapes}</clipPath><g clip-path="url(#${id})">${parts}</g>`;
}

/** The pattern of all floors that have one, for a drawing in plan coordinates. */
export function flooringSvg(floor: Drawn) {
  const { view, unitsPerMetre, rooms, furniture, flooring } = floor;
  const covered = rooms.filter((room) => !isPlain(room)), tiled = covered.filter(({ tiles }) => tiles);
  const between = tiled.map(({ outline }) => joints(outline, TILE * unitsPerMetre)).join('');
  const parts = clipped('cl-boards', flooring?.boards ? covered.filter(({ tiles }) => !tiles) : [], boards(floor))
    + clipped('cl-tiles', tiled, `<path class="joints" d="${between}"/>`);
  const box = `x="${view.x}" y="${view.y}" width="${view.w}" height="${view.h}"`;
  return parts && `<mask id="floor-bare" maskUnits="userSpaceOnUse" ${box}><rect fill="#fff" ${box}/>${outlinesSvg(furniture, unitsPerMetre)}</mask>`
    + `<g mask="url(#floor-bare)">${parts}</g>`;
}

/** The lines between the tiles of a room, whole tiles from its top left corner. */
function joints(outline: readonly Point[], side: number) {
  const [xs, ys] = [outline.map(([x]) => x), outline.map(([, y]) => y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let lines = '';
  for (let x = left + side; x < right; x += side) lines += `M${x.toFixed(1)} ${top}V${bottom}`;
  for (let y = top + side; y < bottom; y += side) lines += `M${left} ${y.toFixed(1)}H${right}`;
  return lines;
}

/** Boards over the whole plan. */
function boards({ view, unitsPerMetre, flooring }: Drawn) {
  if (!flooring?.boards) return '';
  const across = flooring.boards === 'across', random = randoms(7);
  const [length, width] = across ? [view.w, view.h] : [view.h, view.w];
  const wide = BOARD.wide * unitsPerMetre;
  const at = (x: number, y: number) => (across ? [view.x + x, view.y + y] : [view.x + y, view.y + x]).map((v) => v.toFixed(1)).join(' ');
  const tones = TONES.map(() => ''), lines: string[] = [], grain: string[] = [];
  for (let y = 0; y < width; y += wide) {
    lines.push(`M${at(0, y)}L${at(length, y)}`);
    for (let x = -random() * (BOARD.long + BOARD.more) * unitsPerMetre; x < length;) {
      const end = x + (BOARD.long + random() * BOARD.more) * unitsPerMetre;
      tones[Math.floor(random() * TONES.length)] += `M${at(x, y)}L${at(end, y)}L${at(end, y + wide)}L${at(x, y + wide)}Z`;
      lines.push(`M${at(end, y)}L${at(end, y + wide)}`);
      // The grain runs along the board, and bends a little on its way
      for (let n = 0; n < 3; n++) {
        const row = y + wide * (0.2 + 0.3 * n + 0.12 * random()), bend = () => row + (random() - 0.5) * wide * 0.3;
        const from = x + (end - x) * 0.35 * random(), to = end - (end - x) * 0.35 * random(), third = (to - from) / 3;
        grain.push(`M${at(from, row)}C${at(from + third, bend())} ${at(to - third, bend())} ${at(to, row)}`);
      }
      x = end;
    }
  }
  return TONES.map((tone, n) => (tone ? `<path fill="${tone}" d="${tones[n]}"/>` : '')).join('')
    + `<path class="grain" d="${grain.join('')}"/><path class="seams" d="${lines.join('')}"/>`;
}
