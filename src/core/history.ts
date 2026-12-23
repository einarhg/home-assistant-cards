// What entities were in the last hours or days. Only the newest request can publish, and none after it was cancelled.

import { fields } from './ha.ts';

export interface HassWebSocket {
  callWS(message: Record<string, unknown>): PromiseLike<unknown>;
}

/** One reading: what it was, and since when, in milliseconds. */
export interface Sample { at: number; state: string }

export interface HistoryResult {
  start: number;
  end: number;
  /** The readings of each entity, oldest first. */
  r: Record<string, Sample[] | undefined>;
  err?: true;
}

interface HistoryOptions {
  include_start_time_state?: boolean;
  minimal_response?: boolean;
  no_attributes?: boolean;
  significant_changes_only?: boolean;
}

/**
 * Home Assistant shortens its answers: `s` is the state, `lu` when it was updated and `lc` when it changed, in seconds and
 * only where that differs. The long names come with a date. The time is cut to whole milliseconds like the one of a live
 * state, so a reading that comes both ways has one time.
 */
function sampleOf(raw: unknown): Sample[] {
  const { s, state = s, lu, lc, last_updated: updated, last_changed: changed } = fields(raw);
  const seconds = typeof lu === 'number' ? lu : lc;
  const at = typeof seconds === 'number' ? Math.floor(seconds * 1000 + 0.001) : Date.parse(String(updated ?? changed));
  return typeof state === 'string' && Number.isFinite(at) ? [{ at, state }] : [];
}

const samplesByEntity = (raw: unknown): HistoryResult['r'] => Object.fromEntries(
  Object.entries(fields(raw)).flatMap(([id, samples]) => (Array.isArray(samples) ? [[id, samples.flatMap(sampleOf)]] : [])));

export class HistoryRequest {
  revision = 0;

  cancel() {
    this.revision++;
  }

  async load(
    hass: HassWebSocket, ids: string[], duration: number,
    publish: (result: HistoryResult) => void, options: HistoryOptions = {},
  ) {
    const revision = ++this.revision;
    const end = Date.now();
    const start = end - duration;
    let r: unknown;
    try {
      r = await hass.callWS({
        type: 'history/history_during_period',
        start_time: new Date(start).toISOString(),
        end_time: new Date(end).toISOString(),
        entity_ids: ids,
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
        ...options,
      });
    } catch {
      if (revision === this.revision) publish({ start, end, r: {}, err: true });
      return;
    }
    if (revision === this.revision) publish({ start, end, r: samplesByEntity(r) });
  }
}
