// What a lamp is on the plan, and where its light comes from: a spot at its button, spots of its own, spotlights, a strip, or a string
// of bulbs. It has one button, whatever its shape.

import type { Beam, Lamp } from '../../home/home.ts';
import { path, pieces } from '../../home/plan.ts';
import type { Line, Point } from '../../home/plan.ts';
import type { LampShape } from './lightmap.ts';

type Shaped = Pick<Lamp, 'x' | 'y' | 'glow' | 'string' | 'strip' | 'spots' | 'beams'> & Partial<Pick<Lamp, 'twinkle'>>;

/** From one bulb of a string to the next, in plan units. */
export const BULBS_APART = 16;
/** How strong the light of a small bulb is. There are many on a tree, and all of theirs together must not bleach the floor. */
const SMALL_BULB = 0.22;

/** A spot is a line without length: its round ends are a dot. */
export const spotPath = ([x, y]: Point) => `M${x} ${y}h0`;
/** How long the head of a spotlight is, in plan units. */
const HEAD = 5;
/** A spotlight is a short line towards what it points at. */
export function beamPath({ at: [x, y], to }: Beam) {
  const [dx, dy] = [to[0] - x, to[1] - y], part = HEAD / (Math.hypot(dx, dy) || 1);
  return `M${x} ${y}l${[dx, dy].map((v) => Number((v * part).toFixed(1))).join(' ')}`;
}
/** The path of each bulb of a lamp that has them in places of their own. */
export const bulbPaths = ({ spots, beams }: Pick<Shaped, 'spots' | 'beams'>) => spots?.map(spotPath) ?? beams?.map(beamPath);
/** What a lamp draws on the plan besides its button, if anything. */
export const lampPath = ({ string, strip, ...lamp }: Shaped) => string ?? (strip ? path([strip]) : bulbPaths(lamp)?.join(''));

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
 * Where a lamp's light on the floor comes from: one shape, or one for each of its spots or spotlights, in their order. Only the browser knows
 * where a string runs, so it needs it as `drawn`. One that can't be drawn shines from its button.
 */
export function lampShapes(lamp: Shaped, drawn?: Drawn | null): LampShape[] {
  const { x, y, glow: r, string, strip, spots, beams, twinkle } = lamp;
  if (!r) return [];
  if (strip) return [{ r, line: pieces([strip]) }];
  if (string && drawn?.getTotalLength()) return [{ r, line: bulbToBulb(drawn) }];
  if (beams) return beams.map(({ at, to }) => ({ r, line: [[at, at]], to }));
  return (spots ?? [[x, y] as const]).map((p) => ({ r, line: [[p, p]], ...(twinkle && { strength: SMALL_BULB }) }));
}
