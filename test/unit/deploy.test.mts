import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { publishFiles } from '../../tools/files.mts';
import { planResource } from '../../tools/deploy.mts';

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
