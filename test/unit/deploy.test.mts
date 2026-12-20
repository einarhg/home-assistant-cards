import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect } from '../../deploy-connection.mts';
import { publishFiles } from '../../deploy-files.mts';

test('deployment repairs partial chunks, verifies before publishing and retries safely', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'card-deploy-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const www = join(dir, 'cards');
  mkdirSync(join(www, 'chunks'), { recursive: true });
  const chunk = { file: 'chunks/shared.js', path: join(dir, 'shared.js'), url: '/chunks/shared.js' };
  const entry = { file: 'panel.js', path: join(dir, 'panel.js'), url: '/panel.js?v=test' };
  writeFileSync(chunk.path, 'complete');
  writeFileSync(entry.path, 'new');
  const liveChunk = join(www, chunk.file);
  const liveEntry = join(www, entry.file);
  writeFileSync(liveChunk, 'comp');
  writeFileSync(liveEntry, 'old');
  assert.deepEqual(await publishFiles(www, [chunk], [entry]), [chunk.file, entry.file]);
  assert.equal(readFileSync(liveChunk, 'utf8'), 'comp'); // preview only

  const urls: string[] = [];
  const run = (bad?: string) => publishFiles(www, [chunk], [entry], async url => {
    urls.push(url);
    if (url === bad) return Buffer.from('partial');
    return readFileSync(url === chunk.url ? liveChunk : liveEntry);
  });
  await assert.rejects(run(chunk.url), /shared.js does not serve/);
  assert.deepEqual(urls, [chunk.url]);
  assert.equal(readFileSync(liveChunk, 'utf8'), 'complete');
  assert.equal(readFileSync(liveEntry, 'utf8'), 'old');
  await assert.rejects(run(entry.url), /panel.js.*does not serve/);
  assert.equal(readFileSync(liveEntry, 'utf8'), 'new');
  assert.deepEqual(await run(), []);
  assert.deepEqual(urls.slice(-2), [chunk.url, entry.url]);
  assert.deepEqual(readdirSync(join(www, 'chunks')), ['shared.js']);
});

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

test('disconnect rejects every pending deployment request and prevents further sends', async () => {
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

test('out-of-order deployment responses settle the correct requests', async () => {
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
