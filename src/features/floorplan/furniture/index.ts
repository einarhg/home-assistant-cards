// Furniture on the plan: which symbols there are, and how they lie on, under and beside each other.

import { DEFAULTS } from '../../../home/defaults.ts';
import { PLAN_DEFAULTS } from '../../../home/settings.ts';
import type { Floor } from '../../../home/home.ts';
import { turned } from '../../../home/plan.ts';
import type { Point } from '../../../home/plan.ts';
import { bath, cornerShower, shower, toilet } from './bathroom.ts';
import { bed, nightstand, wardrobe } from './bedroom.ts';
import { christmasTree } from './christmas-tree.ts';
import { basin, counter, fridge, sink, stove, washingMachine } from './kitchen.ts';
import { grill, plant, roundRug, rug, speaker, stairs, tv } from './other.ts';
import { draw } from './pen.ts';
import type { Draw } from './pen.ts';
import { armchair, chair, chaiseSofa, officeChair, sofa, stool } from './seats.ts';
import { cabinet, shelf } from './storage.ts';
import { coffeeTable, cornerDesk, desk, roundTable, table } from './tables.ts';

/** What can lie on what: everything on a rug, and a table over a chair, or a sink in a worktop. */
const RUG = 0, UNDER = 1, OVER = 2;

interface Furniture {
  /** How wide and deep it usually is, in metres. */
  size: readonly [w: number, h: number];
  draw: Draw;
  /** `OVER` unless set. */
  level?: typeof RUG | typeof UNDER;
  /** As high as a door: light doesn't get through it, and it throws light back like a wall. */
  tall?: true;
  /** What is on which side of it, for whoever places it. */
  about?: string;
}
/** Each symbol, with its back at the top. */
export const SYMBOLS: Readonly<Record<string, Furniture>> = {
  bed: { size: [1.6, 2], draw: bed, about: 'The pillows are at its back' },
  'single-bed': { size: [0.9, 2], draw: bed },
  nightstand: { size: [0.45, 0.4], draw: nightstand },
  wardrobe: { size: [1.8, 0.6], draw: wardrobe, tall: true },
  sofa: { size: [2.2, 0.9], draw: sofa, about: 'A wider one has more cushions' },
  'chaise-sofa': { size: [2.8, 1.6], draw: chaiseSofa, about: 'Its chaise longue is on the right, seen from the front. `mirror` puts it on the left' },
  armchair: { size: [0.9, 0.9], draw: armchair },
  chair: { size: [0.45, 0.45], draw: chair, level: UNDER },
  stool: { size: [0.35, 0.35], draw: stool, level: UNDER },
  table: { size: [1.6, 0.9], draw: table },
  'round-table': { size: [1.1, 1.1], draw: roundTable },
  'coffee-table': { size: [1.1, 0.6], draw: coffeeTable },
  desk: { size: [1.4, 0.7], draw: desk },
  'corner-desk': { size: [1.8, 1.4], draw: cornerDesk, about: 'Along its back and down its right side' },
  'office-chair': { size: [0.7, 0.7], draw: officeChair, level: UNDER },
  shelf: { size: [1, 0.3], draw: shelf, about: 'With books' },
  cabinet: { size: [1.6, 0.4], draw: cabinet, level: UNDER, about: 'A sideboard, a chest of drawers or the bench under a TV' },
  counter: { size: [2.4, 0.6], draw: counter, level: UNDER, about: 'A worktop. `sink` and `stove` go on it' },
  stove: { size: [0.6, 0.6], draw: stove },
  sink: { size: [0.6, 0.5], draw: sink },
  fridge: { size: [0.6, 0.65], draw: fridge },
  'washing-machine': { size: [0.6, 0.6], draw: washingMachine },
  toilet: { size: [0.4, 0.65], draw: toilet },
  basin: { size: [0.8, 0.48], draw: basin, about: 'A washbasin' },
  shower: { size: [0.9, 0.9], draw: shower, about: 'Its glass is in front' },
  'corner-shower': { size: [0.9, 0.9], draw: cornerShower, about: 'With a round front. Its walls are at its back and left, and the water comes from the back' },
  bath: { size: [1.7, 0.75], draw: bath, about: 'Its taps are on the left' },
  tv: { size: [1.3, 0.1], draw: tv, about: 'Only for one that isn\'t in `devices`' },
  speaker: { size: [0.3, 0.35], draw: speaker },
  stairs: { size: [1, 2.8], draw: stairs, about: 'They go up towards its back' },
  plant: { size: [0.5, 0.5], draw: plant },
  'christmas-tree': { size: [1.1, 1.1], draw: christmasTree },
  rug: { size: [2, 1.4], draw: rug, level: RUG },
  'round-rug': { size: [1.6, 1.6], draw: roundRug, level: RUG },
  grill: { size: [1.4, 0.65], draw: grill },
};

/** Each piece where it stands: its outline (`body`), and all of it. */
const piecesOf = (items: Floor['furniture'], unitsPerMetre: number) => items.flatMap(({ symbol, at, size, turn = DEFAULTS.furnitureTurn, mirror }) => {
  const known = SYMBOLS[symbol];
  if (!known) return [];
  const [w, h] = size ?? [known.size[0] * unitsPerMetre, known.size[1] * unitsPerMetre];
  const { body, parts } = known.draw(w, h, unitsPerMetre / 100);
  const place = `translate(${at[0]} ${at[1]})${turn ? ` rotate(${turn})` : ''}${mirror ? ' scale(-1 1)' : ''}`;
  const { level = OVER } = known, look = level === RUG ? 'rug' : 'base';
  return [{ level, body: `<${body} transform="${place}"/>`, whole: `<g transform="${place}">${draw(look, body)}${parts}</g>` }];
});

/** The corners of each piece as high as a door, where it stands. */
export const tallPieces = (items: Floor['furniture'], unitsPerMetre: number) => items.flatMap(({ symbol, at: [x, y], size, turn = DEFAULTS.furnitureTurn }) => {
  const known = SYMBOLS[symbol];
  if (!known?.tall) return [];
  const [w, h] = size ?? [known.size[0] * unitsPerMetre, known.size[1] * unitsPerMetre];
  const round = (v: number) => Math.round(v * 100) / 100;
  return [[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([right, back]): Point => {
    const [dx, dy] = turned([(right! * w) / 2, (back! * h) / 2], turn);
    return [round(x + dx), round(y + dy)];
  })];
});

/** One symbol for itself, to choose from, as the inside of an <svg>. */
export const symbolSvg = (symbol: string, unitsPerMetre: number) => {
  const { size: [w, h], draw: shape, level } = SYMBOLS[symbol]!, { body, parts } = shape(w * unitsPerMetre, h * unitsPerMetre, unitsPerMetre / 100);
  return draw(level === RUG ? 'rug' : 'base', body) + parts;
};

/** The outlines of all pieces, rugs too: where no floor shows. */
export const outlinesSvg = (items: Floor['furniture'], unitsPerMetre: number) => piecesOf(items, unitsPerMetre).map(({ body }) => body).join('');

/**
 * The light and the colour of the room show through furniture. So what is below a piece is left out where the piece stands: rugs and shadows
 * below all of it, chairs and worktops below the rest.
 */
export function furnitureSvg(items: Floor['furniture'], unitsPerMetre: number = PLAN_DEFAULTS.units_per_metre) {
  const pieces = piecesOf(items, unitsPerMetre);
  if (!pieces.length) return '';
  const all = (level: number, what: 'body' | 'whole') => pieces.filter((piece) => piece.level === level).map((piece) => piece[what]).join('');
  const bodies = (levels: readonly number[]) => levels.map((level) => `<use href="#furniture-${level}"/>`).join('');
  const beside = (name: string, ...levels: number[]) => [
    `<mask id="furniture-${name}" x="-25%" y="-25%" width="150%" height="150%">`,
    `<path fill="#fff" d="M-9999-9999H9999V9999H-9999Z"/>${bodies(levels)}</mask>`,
  ].join('');
  return [
    `<defs>${[UNDER, OVER].map((level) => `<g id="furniture-${level}">${all(level, 'body')}</g>`).join('')}`,
    `${beside('floor', UNDER, OVER)}${beside('free', OVER)}</defs>`,
    `<g mask="url(#furniture-floor)">${all(RUG, 'whole')}<g class="shade" transform="translate(0 4)">${bodies([UNDER, OVER])}</g></g>`,
    `<g mask="url(#furniture-free)">${all(UNDER, 'whole')}</g>${all(OVER, 'whole')}`,
  ].join('');
}
