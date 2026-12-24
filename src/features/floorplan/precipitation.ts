// Snow and rain over a part of the plan that is outside. Every flake and drop is a small box, which the graphics card moves:
// in the plan's drawing, the whole plan would be painted again for each frame.

import { inside, pieces } from '../../home/plan.ts';
import type { Point } from '../../home/plan.ts';
import { k } from '../../ui/styles.ts';

/** How many fall over each part, and how fast, in plan units a second. */
const KINDS = [
  { look: 'sn', count: 40, slowest: 28, fastest: 50 },
  { look: 'rn', count: 26, slowest: 170, fastest: 300 },
] as const;
/** How long a drop is drawn, in plan units. */
const DROP = 11;

/** How far down the edges of an outline are, at a place across it. */
const edgesAt = (x: number, outline: readonly Point[]) => pieces([[...outline, outline[0]!]]).flatMap(([[x1, y1], [x2, y2]]) =>
  ((x1 <= x) === (x2 <= x) ? [] : [y1 + ((x - x1) / (x2 - x1)) * (y2 - y1)]));

/**
 * Snow and rain in the part of a room between two corners, at spots that stay the same between redraws. They fall from the
 * room's edge to the one below, so nothing has to be cut off. All places are as on the screen, in plan units.
 */
export function precipitation([[x1, y1], [x2, y2]]: readonly [Point, Point], outline: readonly Point[]) {
  let seed = 7;
  const between = (from: number, to: number) => {
    seed = (16807 * seed) % 2147483647;
    return from + ((to - from) * seed) / 2147483647;
  };
  const [top, bottom] = [Math.min(y1, y2), Math.max(y1, y2)];
  return KINDS.flatMap(({ look, count, slowest, fastest }) => Array.from({ length: count }, () => {
    const [x, y] = [between(x1, x2), between(top, bottom)];
    const size = look === 'rn' ? DROP : between(3.2, 6.4);
    const pace = between(slowest, fastest);
    const start = between(0, 1);
    if (!inside([x, y], outline)) return '';
    const edges = edgesAt(x, outline);
    const from = Math.max(top, ...edges.filter((edge) => edge <= y));
    const way = Math.min(bottom, ...edges.filter((edge) => edge > y)) - from - size;
    if (way < size) return '';
    const time = way / pace;
    return `<i class="${look}" style="left:${k(Math.round(x))};top:${k(Math.round(from))};height:${k(Number(size.toFixed(1)))};`
      + `--way:${k(Math.round(way))};animation-duration:${time.toFixed(2)}s;animation-delay:-${(start * time).toFixed(2)}s"></i>`;
  })).join('');
}

export const precipitationCss = [
  '.wxp{position:absolute;inset:0;pointer-events:none}',
  '.wxp i{display:none;position:absolute;animation:fall linear infinite}',
  '.wxp.snow .sn{display:block;aspect-ratio:1;border-radius:50%;background:rgba(255,255,255,.75)}',
  `.wxp.rain .rn{display:block;width:max(1px,${k(1.3)});--lean:10deg;background:rgba(170,215,255,.36)}`,
  '@keyframes fall{from{transform:rotate(var(--lean,0deg))}to{transform:translateY(var(--way)) rotate(var(--lean,0deg))}}',
].join('');
