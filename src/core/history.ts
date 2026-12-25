// What entities were in the last hours or days. Only the newest request can publish, and none after it was cancelled.

import { fields } from './ha.ts';

export interface HassWebSocket {
  callWS(message: Record<string, unknown>): PromiseLike<unknown>;
}

/** One reading: what it was, and since when, in milliseconds. With its attributes when they were asked for. */
export interface Sample { at: number; state: string; attributes?: Readonly<Record<string, unknown>> }

export interface HistoryResult {
  start: number;
  end: number;
  /** The readings of each entity, oldest first. */
  r: Record<string, Sample[] | undefined>;
  err?: true;
}

export interface HistoryOptions {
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
  const { s, state = s, a, attributes = a, lu, lc, last_updated: updated, last_changed: changed } = fields(raw);
  const seconds = typeof lu === 'number' ? lu : lc;
  const at = typeof seconds === 'number' ? Math.floor(seconds * 1000 + 0.001) : Date.parse(String(updated ?? changed));
  return typeof state === 'string' && Number.isFinite(at) ? [{ at, state, ...(attributes ? { attributes: fields(attributes) } : {}) }] : [];
}

const samplesByEntity = (raw: unknown): HistoryResult['r'] => Object.fromEntries(
  Object.entries(fields(raw)).flatMap(([id, samples]) => (Array.isArray(samples) ? [[id, samples.flatMap(sampleOf)]] : [])));

/** The readings from `start` on, and the one before it, which was still true then. */
function since(samples: readonly Sample[], start: number) {
  const next = samples.findIndex(({ at }) => at > start);
  return samples.slice(Math.max(0, (next < 0 ? samples.length : next) - 1));
}

/** The last `length` milliseconds, from what was loaded before and a newer answer that begins where that ends, or earlier. */
export function joined(before: HistoryResult, newer: HistoryResult, length: number): HistoryResult {
  const start = newer.end - length;
  const ids = Object.keys({ ...before.r, ...newer.r });
  const all = (id: string) => [...(before.r[id] ?? []).filter(({ at }) => at < newer.start), ...since(newer.r[id] ?? [], newer.start)];
  return { start, end: newer.end, r: Object.fromEntries(ids.map((id) => [id, since(all(id), start)])) };
}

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
