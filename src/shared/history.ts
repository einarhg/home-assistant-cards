// Only the newest request can publish. Disposal invalidates outstanding responses.
export interface HassWebSocket {
  callWS(message: Record<string, unknown>): PromiseLike<unknown>;
}

interface HistorySample {
  s?: string;
  state?: string;
  lu?: number;
  lc?: number | string;
  last_updated?: string;
  last_changed?: string;
}

export interface HistoryResult {
  start: number;
  end: number;
  r: Record<string, HistorySample[] | undefined>;
  err?: true;
}

interface HistoryOptions {
  include_start_time_state?: boolean;
  minimal_response?: boolean;
  no_attributes?: boolean;
  significant_changes_only?: boolean;
}

function isSample(sample: unknown): sample is HistorySample {
  if (typeof sample !== 'object' || sample === null) return false;
  for (const key of ['s', 'state', 'last_updated', 'last_changed'] as const) {
    if (key in sample && typeof Reflect.get(sample, key) !== 'string') return false;
  }
  return (!('lu' in sample) || typeof sample.lu === 'number') &&
    (!('lc' in sample) || typeof sample.lc === 'number' || typeof sample.lc === 'string');
}

function samplesByEntity(raw: unknown): HistoryResult['r'] {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).flatMap(([id, samples]) =>
    Array.isArray(samples) ? [[id, samples.filter(isSample)]] : []));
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
