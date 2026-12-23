// The humidity line: the last 24 hours as 48 half-hour averages.

import type { HistoryResult } from '../../core/history.ts';
import { clamp } from '../../core/num.ts';

/** A half hour with no reading keeps the last value. */
export function dayOfHumidity({ r, start, end }: HistoryResult, id: string) {
  const points: [number, number][] = [];
  (r[id] ?? []).forEach((o) => {
    const v = parseFloat(String(o.s ?? o.state));
    let t = o.lu != null ? 1e3 * o.lu : Date.parse(String(o.last_updated || o.last_changed || o.lc || ''));
    if (o.lc != null && typeof o.lc === 'number') t = 1e3 * o.lc;
    if (Number.isFinite(v) && Number.isFinite(t)) points.push([t, v]);
  });
  const sums = new Array<number>(48).fill(0);
  const counts = new Array<number>(48).fill(0);
  points.forEach(([t, v]) => {
    const i = clamp(Math.floor(((t - start) / (end - start)) * 48), 0, 47);
    sums[i]! += v;
    counts[i]!++;
  });
  const values: number[] = [];
  let last = points.length ? points[0]![1] : null;
  for (let i = 0; i < 48; i++) {
    if (counts[i]!) last = sums[i]! / counts[i]!;
    if (last != null) values.push(last);
  }
  return values;
}
