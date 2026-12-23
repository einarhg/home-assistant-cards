// What a lamp is on the plan, and where its light comes from: a spot at its button, spots of its own, a strip, or a string
// of bulbs. It has one button, whatever its shape.

import type { Lamp } from '../../home/home.ts';
import { path, pieces } from '../../home/plan.ts';
import type { Line, Point } from '../../home/plan.ts';
import type { LampShape } from './lightmap.ts';

type Shaped = Pick<Lamp, 'x' | 'y' | 'glow' | 'string' | 'strip' | 'spots'>;

/** From one bulb of a string to the next, in plan units. */
export const BULBS_APART = 16;

/** What a lamp draws on the plan besides its button, if anything. A spot is a line without length: its round ends are a dot. */
export const lampPath = ({ string, strip, spots }: Shaped) =>
  string ?? (strip ? path([strip]) : spots?.map(([x, y]) => `M${x} ${y}h0`).join(''));

type Drawn = Pick<SVGPathElement, 'getTotalLength' | 'getPointAtLength'>;

/** A string from bulb to bulb, as it is drawn. After a gap it goes on with a bulb of its own. */
function bulbToBulb(drawn: Drawn): Line[] {
  const bulbs = Array.from({ length: Math.floor(drawn.getTotalLength() / BULBS_APART) + 1 }, (_, n): Point => {
    const { x, y } = drawn.getPointAtLength(n * BULBS_APART);
    return [x, y];
  });
  return bulbs.map((p, n) => {
    const before = bulbs[n - 1] ?? p;
    return [Math.hypot(p[0] - before[0], p[1] - before[1]) > BULBS_APART + 1 ? p : before, p];
  });
}

/**
 * Where a lamp's light on the floor comes from. Only the browser knows where a string runs, so it needs it as `drawn`. One that
 * can't be drawn shines from its button.
 */
export function lampShapes(lamp: Shaped, drawn?: Drawn | null): LampShape[] {
  const { x, y, glow: r, string, strip, spots } = lamp;
  if (!r) return [];
  if (strip) return [{ r, line: pieces([strip]) }];
  if (string && drawn?.getTotalLength()) return [{ r, line: bulbToBulb(drawn) }];
  return (spots ?? [[x, y] as const]).map((p) => ({ r, line: [[p, p]] }));
}
