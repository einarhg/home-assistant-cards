// Plan geometry the map and its dashboard parts share (kept apart from plan.js, whose drawing is big).

/** The part of the plan that is drawn, in plan units. */
export const VIEW = { x: 40, y: 50, w: 1240, h: 910 };

/** Polygon points as SVG wants them. */
export const points = (poly) => poly.map((p) => p.join(',')).join(' ');

/** Whether point q is inside polygon pp (ray casting). */
export function inPolygon(q, pp) {
  let inside = false;
  for (let i = 0, j = pp.length - 1; i < pp.length; j = i++) {
    const xi = pp[i][0];
    const yi = pp[i][1];
    const xj = pp[j][0];
    const yj = pp[j][1];
    if (yi > q[1] !== yj > q[1] && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
