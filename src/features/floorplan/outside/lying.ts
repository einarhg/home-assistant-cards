// Snow that lies outside: how much there is, from the weather of the last days, and how it looks on the floor of a balcony or a garden.

import { between, clamp, smooth } from '../../../core/num.ts';
import { HOUR } from '../../../core/time.ts';
import type { Floor } from '../../../home/home.ts';
import { inside } from '../../../home/plan.ts';
import { rgbOf } from '../../../ui/colors.ts';
import { blend } from '../../../ui/blend.ts';
import { field, valueAt } from './noise.ts';
import { blurred, paint, shade } from './picture.ts';

/** The weather from a moment on: a condition, and °C where they are known. */
export interface Spell { at: number; condition: string; warmth: number | undefined }

/** So long ago is far enough: what fell before has been snowed on, or is as deep as the picture shows. */
export const REMEMBERED = 7 * 24 * HOUR;

/** Keep the weather at the start of the window and every later change. */
export function trimWeather(spells: Spell[], now: number) {
  const start = now - REMEMBERED;
  let before = 0;
  while (before + 1 < spells.length && spells[before + 1]!.at <= start) before++;
  if (before) spells.splice(0, before);
  if (spells[0] && spells[0].at < start) spells[0] = { ...spells[0], at: start };
}

/** How much more, or less, there is after an hour of this weather. */
function change({ condition, warmth }: Spell) {
  const above = Math.max(0, (warmth ?? 0) - 0.5);
  const melts = 0.06 * above + (above && /rain|pour|hail/.test(condition) ? 0.2 : 0);
  // A little is blown away even in frost
  const falls = condition === 'snowy' && above <= 1 ? 0.2 : condition === 'snowy-rainy' && !above ? 0.07 : 0;
  return falls - melts - 0.004;
}

/** How much snow lies, 0 to 1. `spells`: the weather since then, oldest first. */
export function snowLying(spells: readonly Spell[], now: number) {
  let much = 0;
  spells.forEach((spell, i) => {
    const until = Math.min(now, spells[i + 1]?.at ?? now);
    much = clamp(much + (change(spell) * Math.max(0, until - spell.at)) / HOUR, 0, 1);
  });
  // The first flakes show at once
  const last = spells[spells.length - 1];
  return last?.condition === 'snowy' && change(last) > 0 ? Math.max(0.3, much) : much;
}

/** What the light falls on and what it doesn't. Nearly grey at every hour: it lies on the sky, which makes it as blue as it should be. */
export const snowColours = (day: number) => ({
  light: blend(rgbOf('#d8dce5'), rgbOf('#f1f4fa'), day), dark: blend(rgbOf('#878c99'), rgbOf('#bcc6d6'), day),
});

/** A cell, in metres. */
const CELL = 0.06;

/** Paints it over the plan's view, the way the plan lies on the screen: drifts along the walls and the railing, thin in the middle. */
export function paintLying(on: HTMLCanvasElement, { view, unitsPerMetre, rooms }: Floor, turned: boolean, much: number, day: number) {
  const cell = CELL * unitsPerMetre, outside = rooms.filter(({ outdoor }) => outdoor);
  const [across, down] = turned ? [view.h, view.w] : [view.w, view.h];
  const width = Math.ceil(across / cell), height = Math.ceil(down / cell);
  on.width = width;
  on.height = height;
  const open = new Float32Array(width * height);
  for (let k = 0; k < open.length; k++) {
    const [x, y] = [((k % width) + 0.5) * cell, (Math.floor(k / width) + 0.5) * cell];
    const at = turned ? [view.x + view.w - y, view.y + x] as const : [view.x + x, view.y + y] as const;
    if (outside.some(({ outline }) => inside(at, outline))) open[k] = 1;
  }
  const soft = blurred(open, width, height, 0.4 / CELL);
  const { heights } = field();
  const deep = open.map((there, k) => {
    if (!there) return 0;
    const [x, y] = [k % width, Math.floor(k / width)], edge = 1 - smooth(0.42, 0.98, soft[k]!);
    const drifts = 1.1 * valueAt(heights, Math.round(x * 1.1), Math.round(y * 1.1)) + 0.35 * valueAt(heights, x * 3, y * 3);
    return clamp(1.4 * much - 1 + 0.95 * edge + drifts, 0, 1);
  });
  const { light, dark } = snowColours(day);
  return paint(on, (x, y) => {
    const k = y * width + x, here = deep[k]!;
    if (!here) return undefined;
    return [shade(dark, light, clamp(0.62 + 1.5 * (here - (deep[k + 1 + width] || here)), 0, 1)), smooth(0.06, 0.75, here) * between(0.62, 0.74, day)];
  });
}
