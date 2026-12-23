// The tools' connection to Home Assistant: what it does when that goes wrong.
import assert from 'node:assert/strict';
import test from 'node:test';
import { connect } from '../../tools/connection.mts';

function socket() {
  const ws = Object.assign(new EventTarget(), {
    closes: 0,
    send() {},
    close() { this.closes++; },
    receive(data: object) { ws.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(data) })); },
  });
  const connected = connect('http://example.invalid', '', 50, () => ws);
  return { ws, connected };
}

test('disconnect rejects every pending request and prevents further sends', async () => {
  const { ws, connected } = socket();
  ws.receive({ type: 'auth_ok' });
  const ha = await connected;
  const pending = [ha.send({}), ha.send({})];
  ws.dispatchEvent(new Event('close'));
  await Promise.all(pending.map((request) => assert.rejects(request, /closed/)));
  await assert.rejects(ha.send({}), /closed/);
  assert.equal(ws.closes, 1);
});

test('silent authentication and request timeouts close the connection', async () => {
  const first = socket();
  await assert.rejects(first.connected, /authentication timed out/);
  assert.equal(first.ws.closes, 1);
  const { ws, connected } = socket();
  ws.receive({ type: 'auth_ok' });
  const ha = await connected;
  await assert.rejects(ha.send({ type: 'resources' }), /timed out: resources/);
  assert.equal(ws.closes, 1);
});

test('out-of-order responses settle the correct requests', async () => {
  const { ws, connected } = socket();
  ws.receive({ type: 'auth_required' });
  ws.receive({ type: 'auth_ok' });
  const ha = await connected;
  const first = ha.send({});
  const second = ha.send({});
  ws.receive({ type: 'result', id: 2, success: true, result: 42 });
  ws.receive({ type: 'result', id: 1, success: false, error: { message: 'denied' } });
  await assert.rejects(first, /denied/);
  assert.equal(await second, 42);
  ha.close();
  assert.equal(ws.closes, 1);
});
