import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect } from '../../tools/connection.mts';
import { publishFiles } from '../../tools/files.mts';
import { gitProblems, planResource, withVersions } from '../../tools/deploy.mts';
import { differences } from '../../tools/settings.mts';

test('deployment repairs partial files, checks what is served and retries safely', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'card-deploy-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const www = join(dir, 'cards');
  mkdirSync(www, { recursive: true });
  const cards = { file: 'home-cards.js', path: join(dir, 'built.js'), url: '/home-cards.js?v=1' };
  const own = { file: 'modules/own.js', path: join(dir, 'own.js'), url: '/modules/own.js?v=1' };
  writeFileSync(cards.path, 'complete');
  writeFileSync(own.path, 'own');
  const live = join(www, cards.file);
  writeFileSync(live, 'comp');
  const run = (bad?: string) => publishFiles(www, [cards, own], async (url) => (url === bad ? Buffer.from('partial') : readFileSync(url === cards.url ? live : join(www, own.file))));
  assert.deepEqual(await publishFiles(www, [cards, own]), [cards.file, own.file]);
  assert.equal(readFileSync(live, 'utf8'), 'comp', 'only says what would change');
  await assert.rejects(run(cards.url), /home-cards.js.*does not serve/);
  assert.deepEqual(readdirSync(www), ['home-cards.js'], 'the next file waits');
  assert.deepEqual(await run(), [own.file]);
  assert.deepEqual(await run(), []);
  assert.equal(readFileSync(live, 'utf8'), 'complete');
});

test('the resource is added once, then updated, and never a second time from another place', () => {
  const url = '/local/cards/home-cards.js?v=2';
  const resource = (address: string) => ({ id: 'a', type: 'module', url: address });
  assert.deepEqual(planResource(url, [resource('/local/other.js')]), { do: 'create' });
  assert.equal(planResource(url, [resource('/local/cards/home-cards.js?v=1')]).do, 'update');
  assert.equal(planResource(url, [resource(url)]).do, 'nothing');
  assert.throws(() => planResource(url, [resource('/hacsfiles/home-assistant-cards/home-cards.js')]), /already loads the cards/);
});

test('own modules get their new address in the settings, and other addresses stay', () => {
  const built = [{ file: 'home-cards.js', path: '', url: '/local/cards/home-cards.js?v=9' }, { file: 'modules/a.js', path: '', url: '/local/cards/modules/a.js?v=9' }, { file: 'modules/b.js', path: '', url: '/local/cards/modules/b.js?v=9' }];
  assert.deepEqual(withVersions(['/local/cards/modules/a.js?v=1', '/local/mine.js'], built), ['/local/cards/modules/a.js?v=9', '/local/mine.js', '/local/cards/modules/b.js?v=9']);
});

test('settings are compared by place', () => {
  assert.deepEqual(differences({ rooms: { a: { name: 'A' }, b: {} }, x: [1, 2] }, { rooms: { a: { name: 'B' } }, x: [1, 3] }), ['rooms.a.name', 'rooms.b', 'x.1']);
  assert.deepEqual(differences(undefined, {}), ['everything']);
});

test('only the main branch as it is on GitHub may be deployed', t => {
  const dir = mkdtempSync(join(tmpdir(), 'card-git-'));
  const home = process.cwd();
  t.after(() => {
    process.chdir(home);
    rmSync(dir, { recursive: true, force: true });
  });
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], { stdio: 'pipe' });
  let changes = 0;
  // Each says something else: the same change made twice in one second would be one and the same commit.
  const commit = () => git('commit', '--quiet', '--allow-empty', '-m', `change ${++changes}`);
  process.chdir(dir);
  git('init', '--quiet', '--bare', '-b', 'main', 'github');
  git('clone', '--quiet', 'github', 'work');
  process.chdir('work');
  git('checkout', '--quiet', '-B', 'main');
  assert.match(gitProblems().join(), /no origin\/main/);
  commit();
  git('push', '--quiet', '-u', 'origin', 'main');
  assert.deepEqual(gitProblems(), []);

  // A pushed branch in step with its own copy on GitHub, while main moved on.
  git('checkout', '--quiet', '-b', 'old');
  git('push', '--quiet', '-u', 'origin', 'old');
  assert.deepEqual(gitProblems(), [], 'the same commit as main');
  git('checkout', '--quiet', 'main');
  commit();
  assert.match(gitProblems().join(), /1 commit\(s\) not on origin\/main/);
  git('push', '--quiet');
  git('checkout', '--quiet', 'old');
  assert.match(gitProblems().join(), /1 commit\(s\) behind origin\/main/);
  commit();
  git('push', '--quiet');
  assert.equal(gitProblems().length, 2);

  git('checkout', '--quiet', 'main');
  mkdirSync('src');
  writeFileSync('src/new.ts', '');
  assert.match(gitProblems().join(), /uncommitted changes: src/);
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
