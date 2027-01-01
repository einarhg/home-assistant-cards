// A connection owns only outstanding queries. Each view keeps its own completed history. Two panels never ask at the same millisecond: the later
// one takes the answer to the earlier question, whose last day begins that much sooner.
import { hourlyAverages, statesAt } from '../../core/history.ts';
import type { HassWebSocket, HistoryResult } from '../../core/history.ts';
import { sharedBy } from '../../core/shared-work.ts';
import { HOUR, MINUTE } from '../../core/time.ts';

export interface Earlier {
  sensors?: HistoryResult;
  thermostats?: HistoryResult;
}

type Listener = (data: Earlier) => void;
/** An older question may hang, or be about another time. */
const SHARED = MINUTE;
interface Query {
  asked: number;
  listeners: Set<Listener>;
  received: Earlier;
}
const pending = sharedBy<Query>();

export function requestEarlier(hass: HassWebSocket, connection: object, viewer: string, ids: { sensors: string[]; thermostats: string[] },
  now: number, length: number, every: number, receive: Listener) {
  const key = JSON.stringify([viewer, ids, length, every]);
  const { work: query, joined, leave } = pending(connection).join(key, ({ over }) => {
    const query: Query = { asked: now, listeners: new Set([receive]), received: {} };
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
      over();
      query.listeners.clear();
    });
    return query;
  }, ({ asked }) => Math.abs(now - asked) < SHARED);
  if (joined) {
    query.listeners.add(receive);
    if (Object.keys(query.received).length) receive(query.received);
  }
  return () => {
    query.listeners.delete(receive);
    leave();
  };
}
