// A floor of wooden boards: rows across the plan or down it, each board with a tone and a grain of its own. It lies over the light on the
// floor, only darker and lighter than what is below, so boards show in the light of a lamp as in that of the day. Light shows through
// furniture and rugs, so the boards are left out where those are.

import type { Floor } from '../../home/home.ts';
import { graded } from '../../ui/blend.ts';
import type { Rgb } from '../../ui/blend.ts';
import { rgbOf } from '../../ui/colors.ts';
import { outlinesSvg } from './furniture/index.ts';
import { randoms } from './outside/noise.ts';

/** The colour of the wood of a floor in good daylight, if it has any. */
export const woodOf = ({ planks }: Pick<Floor, 'planks'>): Rgb | undefined => planks && rgbOf(planks.colour ?? '#c4a27a');

/** What a wooden floor throws back of a light. A dark one swallows most of it. */
export function onWood(light: readonly number[], wood: Rgb | undefined) {
  const back = wood && graded(wood, 1.45, 0.75);
  return back ? light.map((v, n) => (v * back[n]!) / 255) : light;
}

/** In metres: how wide a board is, and how long the shortest is and how much longer the longest. */
const BOARD = { wide: 0.2, long: 1.1, more: 1.3 };
/** What the tones of the boards add to the floor, from dark to light. Close to each other: it is one calm floor, below all that matters. */
const TONES = ['rgba(0,0,0,.05)', 'rgba(0,0,0,.025)', '', 'rgba(255,246,230,.01)', 'rgba(255,246,230,.02)'];

/** The boards of a floor, for a drawing in plan coordinates. */
export function planksSvg({ view, unitsPerMetre, rooms, furniture, planks }: Pick<Floor, 'view' | 'unitsPerMetre' | 'rooms' | 'furniture' | 'planks'>) {
  if (!planks) return '';
  const across = planks.run === 'across', random = randoms(7);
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
  const indoors = rooms.filter(({ outdoor }) => !outdoor).map(({ outline }) => `<polygon points="${outline.map((corner) => corner.join()).join(' ')}"/>`);
  const box = `x="${view.x}" y="${view.y}" width="${view.w}" height="${view.h}"`;
  return `<clipPath id="cl-planks">${indoors.join('')}</clipPath><mask id="planks-bare" maskUnits="userSpaceOnUse" ${box}><rect fill="#fff" ${box}/>`
    + `${outlinesSvg(furniture, unitsPerMetre)}</mask><g clip-path="url(#cl-planks)" mask="url(#planks-bare)">`
    + TONES.map((tone, n) => (tone ? `<path fill="${tone}" d="${tones[n]}"/>` : '')).join('')
    + `<path class="grain" d="${grain.join('')}"/><path class="seams" d="${lines.join('')}"/></g>`;
}
