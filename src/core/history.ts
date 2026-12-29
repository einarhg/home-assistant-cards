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

const period = (start: number, end: number) => ({ start_time: new Date(start).toISOString(), end_time: new Date(end).toISOString() });

/** The readings from `start` on, and the one before it, which was still true then. */
function since(samples: readonly Sample[], start: number) {
  const next = samples.findIndex(({ at }) => at > start);
  return samples.slice(Math.max(0, (next < 0 ? samples.length : next) - 1));
}

/** The last `length` milliseconds, from what was loaded before and a newer answer that begins where that ends, or earlier. */
export function joined(before: HistoryResult, newer: HistoryResult, length: number): HistoryResult {
  const start = newer.end - length;
  const ids = Object.keys({ ...before.r, ...newer.r });
  const all = (id: string) => [
    ...(before.r[id] ?? []).filter(({ at }) => at < newer.start),
    ...since(newer.r[id] ?? [], newer.start).map((sample) => ({ ...sample, at: Math.max(sample.at, newer.start) })),
  ];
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
        ...period(start, end),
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

/**
 * The averages of sensors for every hour, each as a reading that lasts its hour. Home Assistant keeps them for good, where it forgets
 * the readings themselves after some days. Not for a sensor that doesn't say what it measures (`state_class`).
 */
export async function hourlyAverages(hass: HassWebSocket, ids: string[], start: number, end: number): Promise<HistoryResult> {
  const answer = fields(await hass.callWS({
    type: 'recorder/statistics_during_period', ...period(start, end), statistic_ids: ids, period: 'hour', types: ['mean'],
  }));
  const samples = (rows: unknown) => (Array.isArray(rows) ? rows : []).map(fields)
    .filter((row): row is { start: number; end: number; mean: number } => [row.start, row.end, row.mean].every((v) => typeof v === 'number'))
    .flatMap(({ start: at, end: until, mean }, i, all): Sample[] =>
      [{ at, state: String(mean) }, ...(all[i + 1]?.start === until ? [] : [{ at: until, state: 'unavailable' }])]);
  return { start, end, r: Object.fromEntries(ids.map((id) => [id, samples(answer[id])])) };
}

export interface Spread { start: number; mean: number; min: number; max: number }

/** The average, the lowest and the highest of sensors in every five minutes, power in watts. Home Assistant keeps them as long as the readings. */
export async function fiveMinutes(hass: HassWebSocket, ids: string[], start: number, end: number): Promise<Record<string, Spread[] | undefined>> {
  const answer = fields(await hass.callWS({
    type: 'recorder/statistics_during_period', ...period(start, end), statistic_ids: ids, period: '5minute', types: ['mean', 'min', 'max'],
    units: { power: 'W' },
  }));
  return Object.fromEntries(ids.map((id) => [id, (Array.isArray(answer[id]) ? answer[id] : []).map(fields)
    .filter((row): row is Spread & Record<string, unknown> => [row.start, row.mean, row.min, row.max].every((v) => typeof v === 'number'))]));
}

/** So many questions wait at Home Assistant at the same time. */
const AT_ONCE = 12;

/**
 * What entities were at some times, with their attributes: much less than all that happened between them. It asks from the last one
 * back, and stops where Home Assistant has forgotten, or when the answer is no longer `wanted`.
 */
export async function statesAt(hass: HassWebSocket, ids: string[], times: readonly number[], wanted: () => boolean) {
  const r: Record<string, Sample[]> = Object.fromEntries(ids.map((id) => [id, []]));
  const left = [...times].sort((a, b) => b - a);
  while (left.length && ids.length && wanted()) {
    const answers = await Promise.all(left.splice(0, AT_ONCE).map(async (at) => {
      const told = samplesByEntity(await hass.callWS({
        type: 'history/history_during_period', ...period(at, at + 1), entity_ids: ids, minimal_response: true, no_attributes: false,
        significant_changes_only: false, include_start_time_state: true,
      }));
      return ids.flatMap((id) => {
        const [sample] = since(told[id] ?? [], at);
        return sample && sample.at <= at ? [{ id, sample: { ...sample, at } }] : [];
      });
    }));
    if (!answers.some(({ length }) => length)) break;
    for (const { id, sample } of answers.flat()) r[id]!.unshift(sample);
  }
  return r;
}
