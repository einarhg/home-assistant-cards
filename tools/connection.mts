// Home Assistant's WebSocket API, for the tools.

export interface Connection {
  send(message: { type?: string } & Record<string, unknown>): Promise<unknown>;
  close(): void;
}

type Socket = Pick<WebSocket, 'addEventListener' | 'send' | 'close'>;

export function connect(url: string, token: string, timeoutMs = 15000,
  open: (url: string) => Socket = (address) => new WebSocket(address)): Promise<Connection> {
  return new Promise((resolve, reject) => {
    const ws = open(url.replace(/^http/, 'ws') + '/api/websocket');
    const waiting = new Map<number, {
      resolve(value: unknown): void;
      reject(error: Error): void;
      timer: ReturnType<typeof setTimeout>;
    }>();
    let id = 0;
    let closed = false;
    const authTimer = setTimeout(() => stop('HA authentication timed out'), timeoutMs);

    function stop(message: string) {
      if (closed) return;
      closed = true;
      clearTimeout(authTimer);
      const error = new Error(message);
      reject(error);
      for (const pending of waiting.values()) {
        clearTimeout(pending.timer);
        pending.reject(error);
      }
      waiting.clear();
      ws.close();
    }

    const send: Connection['send'] = (msg) => new Promise((resolve, reject) => {
      if (closed) return reject(new Error('HA connection closed'));
      const n = ++id;
      const timer = setTimeout(() => stop('HA request timed out: ' + String(msg.type)), timeoutMs);
      waiting.set(n, { resolve, reject, timer });
      try {
        ws.send(JSON.stringify({ ...msg, id: n }));
      } catch {
        stop('Could not send HA request');
      }
    });

    ws.addEventListener('error', () => stop('HA WebSocket error'));
    ws.addEventListener('close', () => stop('HA connection closed'));
    ws.addEventListener('message', (ev) => {
      if (closed) return;
      let msg: unknown;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return stop('Invalid HA response');
      }
      if (!msg || typeof msg !== 'object' || !('type' in msg)) return stop('Invalid HA response');
      if (msg.type === 'auth_required') {
        try {
          ws.send(JSON.stringify({ type: 'auth', access_token: token }));
        } catch {
          stop('Could not send HA authentication');
        }
      } else if (msg.type === 'auth_invalid') stop('HA refused the token (HA_TOKEN)');
      else if (msg.type === 'auth_ok') {
        clearTimeout(authTimer);
        resolve({ send, close: () => stop('HA connection closed') });
      } else if (msg.type === 'result' && 'id' in msg && typeof msg.id === 'number') {
        const pending = waiting.get(msg.id);
        if (!pending) return;
        waiting.delete(msg.id);
        clearTimeout(pending.timer);
        if ('success' in msg && msg.success === true) pending.resolve('result' in msg ? msg.result : undefined);
        else {
          const error = 'error' in msg && msg.error;
          pending.reject(Object.assign(new Error(error && typeof error === 'object' && 'message' in error
            ? String(error.message) : 'HA request failed'), { code: error && typeof error === 'object' && 'code' in error ? error.code : undefined }));
        }
      }
    });
  });
}
