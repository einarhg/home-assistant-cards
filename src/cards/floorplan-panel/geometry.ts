import { profile } from '../../shared/profile.ts';
// Coordinates shared by the renderer, lighting grid and robot tracker.

/** The part of the plan that is drawn, in plan units. */
export const VIEW = profile.plan.view;

/** A size on the plan: n plan units at the plan's current scale. */
export const k = (n: number) => `calc(var(--k)*${n}px)`;

/** Polygon points as SVG wants them. */
export type Point = readonly [number, number];
export const points = (poly: readonly Point[]) => poly.map((p) => p.join(',')).join(' ');

/** Whether point q is inside polygon pp (ray casting). */
export function inPolygon(q: Point, pp: readonly Point[]) {
  let inside = false;
  for (let i = 0, j = pp.length - 1; i < pp.length; j = i++) {
    const xi = pp[i]![0];
    const yi = pp[i]![1];
    const xj = pp[j]![0];
    const yj = pp[j]![1];
    if (yi > q[1] !== yj > q[1] && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
