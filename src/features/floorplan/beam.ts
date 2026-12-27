// The light of a spotlight, seen from above: a cone from its bulb towards what it points at.

import { smooth } from '../../core/num.ts';
import type { Point } from '../../home/plan.ts';

/** From the middle of a cone to where its light begins to fade, and to where it ends, in degrees. It fades over nearly all of it: no edge. */
const FULL = 4, END = 60;
/** So far behind the bulb the cone comes to a point, in plan units: a bulb has some width. */
const BEHIND = 20;
/** What the floor and the walls throw back in every direction, next to what is in the cone. */
const THROWN = 0.45;
/** How far around a place its light is averaged, in cells. */
const SOFT = 1.3;
/** How much longer it stays bright on its way than the light of an open bulb, which is spread in a circle. */
const FAR = 1.55;

/**
 * How much of its light goes to a cell of this size, 0 to 1: `straight`, and what comes round corners and back from the room (`round`).
 * A cell gets the average of what is around it, so that the light is soft beside the bulb too, and no edge looks like stairs.
 */
export function beamLight([x, y]: Point, to: Point, cell: number) {
  const long = Math.hypot(to[0] - x, to[1] - y) || 1, [dx, dy] = [(to[0] - x) / long, (to[1] - y) / long];
  const [fromX, fromY] = [x - dx * BEHIND, y - dy * BEHIND], soft = cell * SOFT;
  const inside = (px: number, py: number) => {
    const [ax, ay] = [px - fromX, py - fromY];
    return 1 - smooth(FULL, END, (Math.atan2(Math.abs(ax * dy - ay * dx), ax * dx + ay * dy) * 180) / Math.PI);
  };
  const parts = [-soft, 0, soft].flatMap((right) => [-soft, 0, soft].map((down) => [right, down] as const));
  return ([px, py]: Point) => {
    const straight = parts.reduce((sum, [right, down]) => sum + inside(px + right, py + down), 0) / parts.length;
    return { straight, round: Math.max(straight, THROWN) };
  };
}

/** How far away a place in a cone of this reach is as bright as in the light of an open bulb. */
export const beamAway = (away: number, reach: number) => reach * Math.min(1, away / reach) ** FAR;
