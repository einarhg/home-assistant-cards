// The humidity line: the last 24 hours as 48 half-hour averages.

import type { HistoryResult } from '../../core/history.ts';
import { averages } from '../../features/climate/history.ts';

/** A half hour with no reading keeps the last value. */
export function dayOfHumidity(history: HistoryResult, id: string) {
  const halfHours = averages(history, id, 48);
  const values: number[] = [];
  let last = halfHours.find((v) => v != null);
  for (const v of halfHours) {
    last = v ?? last;
    if (last != null) values.push(last);
  }
  return values;
}
