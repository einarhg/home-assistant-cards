// What the sensors of the rooms said in the last 24 hours, and its averages.

import type { HassStates } from '../../core/ha.ts';
import { HistoryRequest } from '../../core/history.ts';
import type { HassWebSocket, HistoryResult } from '../../core/history.ts';

export const HOUR = 3600000;
const HOURS = 24;

/**
 * The averages of so many equal parts of the time. Home Assistant records changes, not evenly spaced samples: each reading counts
 * for as long as it lasted, and a part without a usable one is a gap.
 */
export function averages(history: HistoryResult, id: string, parts: number) {
  const part = (history.end - history.start) / parts;
  const bins = Array.from({ length: parts }, () => ({ total: 0, duration: 0 }));
  const samples = history.r[id] ?? [];
  samples.forEach(({ at: t, state }, i) => {
    const v = parseFloat(state);
    if (!Number.isFinite(v)) return;
    const end = Math.min(history.end, samples[i + 1]?.at ?? history.end);
    for (let j = Math.max(0, Math.floor((t - history.start) / part)); j < bins.length; j++) {
      const start = history.start + j * part;
      if (start >= end) break;
      const duration = Math.min(end, start + part) - Math.max(t, start);
      if (duration <= 0) continue;
      bins[j]!.total += duration * v;
      bins[j]!.duration += duration;
    }
  });
  return bins.map((b) => (b.duration ? b.total / b.duration : null));
}

/** The average of each hour of a day. */
export const hourly = (history: HistoryResult, id: string) => averages(history, id, HOURS);

/** The day of some sensors, for as long as a screen shows it. */
export class SensorDay {
  history: HistoryResult | undefined;
  private changed: () => void;
  private request = new HistoryRequest();
  private hass: (HassStates & HassWebSocket) | undefined;
  private shown: string | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(changed: () => void) {
    this.changed = changed;
  }

  /** Loads the day of these sensors, and again every five minutes. Goes with every update. */
  connect(hass: (HassStates & HassWebSocket) | undefined, ids: string[]) {
    this.hass = hass;
    const shown = ids.join();
    if (!hass?.callWS || this.shown === shown) return;
    this.close();
    this.shown = shown;
    if (!ids.length) return;
    const load = () => {
      if (this.hass) void this.request.load(this.hass, ids, HOURS * HOUR, (result) => {
        this.history = result;
        this.changed();
      }, { include_start_time_state: true });
    };
    this.timer = setInterval(load, 300000);
    load();
  }

  /** Stops loading. The day it has stays until there is a newer one. */
  close() {
    clearInterval(this.timer);
    this.request.cancel();
    this.shown = undefined;
  }
}
