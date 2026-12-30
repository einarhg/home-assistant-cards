// The humidity line: the last 24 hours as 48 half-hour averages.

import { HistoryRequest } from '../../core/history.ts';
import type { HassWebSocket, HistoryResult } from '../../core/history.ts';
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

/** The line, asked for again every 15 minutes while it is on the page. */
export class HumidityLine {
  /** None until Home Assistant has answered. */
  values: number[] | null = null;
  private request = new HistoryRequest();
  private changed: () => void;
  private at = 0;

  constructor(changed: () => void) {
    this.changed = changed;
  }

  tick(hass: HassWebSocket | undefined, id: string | undefined) {
    if (Date.now() - this.at <= 9e5) return;
    this.at = Date.now();
    if (!hass?.callWS || !id) return;
    void this.request.load(hass, [id], 864e5, (history) => {
      if (history.err) return;
      this.values = dayOfHumidity(history, id);
      this.changed();
    }, { include_start_time_state: true });
  }

  /** Nobody waits for the answer any more. */
  stop() {
    this.request.cancel();
    this.at = 0;
  }

  reset() {
    this.stop();
    this.values = null;
  }
}
