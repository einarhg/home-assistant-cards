// One settings subscription per active connection. Recover events missed while disconnected or in the background.
import type { HassConnection } from '../core/ha.ts';
import { isRecord } from './rules.ts';

export const FIRST_WAIT = 2000;

export function watchSettings(connection: HassConnection | undefined, page: string, reload: () => Promise<void>) {
  let closed = false, queued = false, reading = false, again = false;
  let end: (() => void) | undefined, timer: ReturnType<typeof setTimeout> | undefined;
  let delay = FIRST_WAIT;

  const refresh = () => {
    if (closed || queued) return;
    if (reading) { again = true; return; }
    queued = true;
    queueMicrotask(async () => {
      if (closed) return;
      queued = false;
      reading = true;
      try { await reload(); }
      finally {
        reading = false;
        if (again) { again = false; refresh(); }
      }
    });
  };
  const visible = () => { if (!document.hidden) refresh(); };
  const event = (message: unknown) => {
    if (isRecord(message) && isRecord(message.data) && message.data.url_path === page) refresh();
  };
  const stop = (unsubscribe: () => unknown) => {
    try { void Promise.resolve(unsubscribe()).catch(() => {}); } catch { /* already disconnected */ }
  };
  async function subscribe(retry = false) {
    if (!connection?.subscribeEvents || closed) return;
    try {
      const handle = await connection.subscribeEvents(event, 'lovelace_updated');
      if (typeof handle === 'function') {
        const dispose = () => stop(() => handle());
        if (closed) dispose();
        else end = dispose;
      }
      if (retry) refresh();
    } catch {
      if (closed) return;
      timer = setTimeout(() => void subscribe(true), delay);
      delay = Math.min(2 * delay, 60_000);
    }
  }
  const listens = connection?.addEventListener && connection.removeEventListener;
  if (listens) connection.addEventListener!('ready', refresh);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', visible);
  void subscribe();
  return () => {
    closed = true;
    clearTimeout(timer);
    if (listens) connection.removeEventListener!('ready', refresh);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', visible);
    end?.();
  };
}
