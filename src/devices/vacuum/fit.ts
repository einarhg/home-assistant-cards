// How a robot's own map lies on the plan, worked out from places that somebody knows on both.

import type { Point } from '../../home/plan.ts';

/** The same place on the robot's map and on the plan. */
export type Pair = readonly [robot: Point, plan: Point];

/** Solves three equations with three unknowns, or nothing when they say too little (all places on one line). */
function solve(m: number[][], v: number[]) {
  const a = m.map((row, i) => [...row, v[i]!]);
  for (let c = 0; c < 3; c++) {
    const pivot = [0, 1, 2].slice(c).sort((p, q) => Math.abs(a[q]![c]!) - Math.abs(a[p]![c]!))[0]!;
    [a[c], a[pivot]] = [a[pivot]!, a[c]!];
    if (Math.abs(a[c]![c]!) < 1e-9) return undefined;
    for (let r = 0; r < 3; r++) if (r !== c) {
      const f = a[r]![c]! / a[c]![c]!;
      for (let k = c; k < 4; k++) a[r]![k] = a[r]![k]! - f * a[c]![k]!;
    }
  }
  return a.map((row, i) => row[3]! / row[i]!);
}

/** The matrix that fits the places best, and how far off each one is, in plan units. Nothing when they are fewer than three, or on one line. */
export function fitMatrix(pairs: readonly Pair[]) {
  if (pairs.length < 3) return undefined;
  // Around their middle the numbers stay small.
  const mean = (get: (p: Pair) => number) => pairs.reduce((s, p) => s + get(p), 0) / pairs.length;
  const [mx, my] = [mean((p) => p[0][0]), mean((p) => p[0][1])];
  const rows = pairs.map(([[x, y]]) => [x - mx, y - my, 1]);
  const normal = [0, 1, 2].map((i) => [0, 1, 2].map((j) => rows.reduce((s, r) => s + r[i]! * r[j]!, 0)));
  const fit = (axis: 0 | 1) => {
    const found = solve(normal, [0, 1, 2].map((i) => rows.reduce((s, r, n) => s + r[i]! * pairs[n]![1][axis], 0)));
    if (!found) return undefined;
    const [a, b, c] = found as [number, number, number];
    return [a, b, c - a * mx - b * my] as const;
  };
  const [across, down] = [fit(0), fit(1)];
  if (!across || !down) return undefined;
  const [a, b, c] = across, [d, e, f] = down;
  const matrix = [a, b, c, d, e, f].map((n) => Number(n.toPrecision(7)));
  const off = pairs.map(([[x, y], [px, py]]) => Math.hypot(a * x + b * y + c - px, d * x + e * y + f - py));
  return { matrix, off };
}
