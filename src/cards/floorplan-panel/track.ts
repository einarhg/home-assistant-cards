// A robot on the plan: from its own map to plan units, and the track of its clean.

import { DEFAULTS } from '../../home/defaults.ts';
import { stateObj } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';
import { moduleOf, readVacuum } from '../../devices/vacuum/index.ts';
import type { Place, Vacuum } from '../../devices/vacuum/index.ts';
import { crossesWall } from '../../features/floorplan/light-grid.ts';
import type { Floor } from '../../home/home.ts';
import type { Point } from '../../home/plan.ts';

type Matrix = NonNullable<Vacuum['map']>['matrix'];
/** Positions further apart in time aren't joined, and one this old no longer says where the robot is. */
export const GAP = 30_000;

/** Whether the robot is on the move but its position is old. */
export function isDelayed(hass: HassStates | undefined, vacuum: Vacuum) {
  const track = moduleOf(vacuum).track(vacuum);
  if (!track) return false;
  const pos = stateObj(hass, track.entity);
  const updated = Date.parse(pos?.last_updated || pos?.last_changed || '');
  if (!Number.isFinite(updated) || Date.now() - updated < GAP) return false;
  const { cleaning, returning } = readVacuum(hass, vacuum);
  return cleaning || returning;
}

/** The direction it faces, in plan units, without the map's shift. */
export function planDirection(m: Matrix, heading: number): Point {
  const x = Math.cos(heading), y = Math.sin(heading);
  return [m[0] * x + m[1] * y, m[3] * x + m[4] * y];
}

/** Its place on the plan, kept inside the drawing. */
export const toPlan = (m: Matrix, { view }: Pick<Floor, 'view'>, { x, y }: Pick<Place, 'x' | 'y'>): [number, number] =>
  [clamp(m[0] * x + m[1] * y + m[2], view.x, view.x + view.w), clamp(m[3] * x + m[4] * y + m[5], view.y, view.y + view.h)];

export const atDock = (place: Place, dock: Place | null, radius: number = DEFAULTS.dockRadius) =>
  !!dock && Math.hypot(place.x - dock.x, place.y - dock.y) < radius;

export type TrackPoint = [time: number, position: Point | null];

/** Break the line at the dock, gaps in telemetry and walls. Keep short mid-clean dock visits. */
export function route(track: TrackPoint[], floor: Floor) {
  let d = '';
  let docked = 0;
  let previous: Point | null = null;
  let lastTime = 0;
  let direction: Point | null = null;
  for (const [time, pt] of track) {
    if (!pt) {
      if (previous) docked = time;
      previous = direction = null;
      continue;
    }
    if (docked && time - docked > 15 * 60_000) d = '';
    docked = 0;
    const join = previous && time - lastTime < GAP && !crossesWall(floor, previous, pt);
    if (previous && join) {
      const dx = pt[0] - previous[0], dy = pt[1] - previous[1];
      if (Math.hypot(dx, dy) > 4) direction = [dx, dy];
    } else direction = null;
    d += (join ? 'L' : 'M') + pt[0].toFixed(0) + ' ' + pt[1].toFixed(0);
    previous = pt;
    lastTime = time;
  }
  return { d, docked, direction };
}
