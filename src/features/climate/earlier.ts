// A connection owns only outstanding queries. Each view keeps its own completed history.
import { hourlyAverages, statesAt } from '../../core/history.ts';
import type { HassWebSocket, HistoryResult } from '../../core/history.ts';
import { HOUR } from '../../core/time.ts';

export interface Earlier {
  sensors?: HistoryResult;
  thermostats?: HistoryResult;
}

type Listener = (data: Earlier) => void;
interface Query {
  listeners: Set<Listener>;
  received: Earlier;
}
const pending = new WeakMap<object, Map<string, Query>>();

export function requestEarlier(hass: HassWebSocket, connection: object, viewer: string, ids: { sensors: string[]; thermostats: string[] },
  now: number, length: number, every: number, receive: Listener) {
  const key = JSON.stringify([viewer, ids, now, length, every]);
  const queries = pending.get(connection) ?? new Map<string, Query>();
  pending.set(connection, queries);
  const active = queries.get(key);
  const query = active ?? { listeners: new Set<Listener>(), received: {} };
  query.listeners.add(receive);
  const release = () => {
    if (queries.get(key) === query) queries.delete(key);
  };
  if (active) {
    if (Object.keys(active.received).length) receive(active.received);
  } else {
    queries.set(key, query);
    const publish = (data: Earlier) => {
      Object.assign(query.received, data);
      for (const listener of query.listeners) {
        try { listener(data); } catch { /* Other panels still receive the reply. */ }
      }
    };
    const start = now - length, end = now - 24 * HOUR;
    const times = Array.from({ length: Math.ceil((end - start) / every) }, (_, i) => end - (i + 0.5) * every);
    const thermostats = async () => {
      const readings = await statesAt(hass, ids.thermostats, times, () => query.listeners.size > 0);
      const around = Object.entries(readings).map(([id, samples]) => [id, samples.map(sample => ({ ...sample, at: sample.at - every / 2 }))]);
      publish({ thermostats: { start, end: now, r: Object.fromEntries(around) } });
    };
    const sensors = hourlyAverages(hass, ids.sensors, start, now).then(sensors => publish({ sensors }));
    void Promise.allSettled([sensors, thermostats()]).then(() => {
      release();
      query.listeners.clear();
    });
  }
  return () => {
    query.listeners.delete(receive);
    if (!query.listeners.size) release();
  };
}
