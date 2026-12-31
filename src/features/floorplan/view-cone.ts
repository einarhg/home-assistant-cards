// What a camera sees of a floor: a sector that ends at the walls and windows, and goes on through doorways and other gaps.

import type { Point } from '../../home/plan.ts';
import { cross, segments } from './light-grid.ts';
import type { LitFloor } from './light-grid.ts';

/** Degrees between two looks. The end of a wall is found by one just beside it, so that its edge is sharp. */
const STEP = 3, BESIDE = 0.05;
/** A camera hangs on a wall: what is this near, in metres, is behind it and not in its way. */
const MOUNT = 0.15;

interface Look { at: Point; direction: number; angle: number; radius: number }

const turnOf = ([x, y]: Point, [px, py]: Point) => Math.atan2(px - x, y - py) * 180 / Math.PI;

/** The corners of what is seen, from the camera round. `direction` is in degrees clockwise from up, and `radius` in plan units. */
export function viewCone(floor: Pick<LitFloor, 'walls' | 'windows' | 'unitsPerMetre'>, { at, direction, angle, radius }: Look): Point[] {
  const [x, y] = at, half = angle / 2, lines = [...floor.walls, ...floor.windows], solid = segments(lines, 0), near = MOUNT * floor.unitsPerMetre;
  const looks = [-half, half];
  for (let turn = -half + STEP; turn < half; turn += STEP) looks.push(turn);
  for (const end of lines.flat()) {
    const turn = ((turnOf(at, end) - direction) % 360 + 540) % 360 - 180;
    looks.push(...[turn - BESIDE, turn + BESIDE].filter((one) => Math.abs(one) < half));
  }
  return [at, ...looks.sort((a, b) => a - b).map((turn): Point => {
    const way = (direction + turn) * Math.PI / 180, dx = Math.sin(way), dy = -Math.cos(way);
    const hits = solid.map((wall) => cross(x, y, x + dx * radius, y + dy * radius, wall) * radius).filter((far) => far > near);
    const far = Math.min(radius, ...hits);
    return [x + dx * far, y + dy * far];
  })];
}
