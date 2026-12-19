// Puts the cards into Home Assistant:
//   0. checks that what goes out is what is on GitHub: no uncommitted changes to the source, and the
//      branch neither behind nor ahead of its upstream (git fetch first); then builds and tests the cards,
//   1. copies the shared chunks (dist/chunks) that HA doesn't have yet to www/cards/chunks, then each card
//      whose file changed to www/cards,
//   2. points its dashboard resource at the new ?v= address (HA's WebSocket API),
//   3. fetches the new addresses from HA and checks they serve the new files (the chunks too),
//   4. removes the chunks in www/cards/chunks that no card uses any more.
// Cards that haven't changed are left alone. Dry runs only build.
//
//   npm run deploy                     deploy every changed card (the cards share code, so always all)
//   npm run deploy -- --dry-run        say what would change, change nothing (git problems are only warnings)
//   npm run deploy -- --force          deploy even with uncommitted or unpushed changes (e.g. trying something out)
//
// Settings come from the environment:
//   HA_TOKEN   a long-lived access token (HA: your profile > Security). Never put it in a file in git.
//   HA_URL and HA_WWW override the selected private profile's deploy.json.

import { selected, profilePath } from './config/load.mts';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const force = args.includes('--force');
if (args.some((a) => !a.startsWith('--'))) {
  console.error('deploy: the cards share code, so they are deployed together: run npm run deploy without card names');
  process.exit(1);
}
const settings = join(profilePath(selected), 'deploy.json');
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, 'utf8'));
}

const target = existsSync(settings) ? readJson(settings) : {};
if (!record(target)) throw new Error('Invalid deploy.json');
const settingsString = (key: string) => {
  const value = target[key];
  if (value != null && typeof value !== 'string') throw new Error(`Invalid deploy.json field ${key}`);
  return value;
};
const HA_URL = (process.env.HA_URL || settingsString('url') || '').replace(/\/+$/, '');
const www = settingsString('www');
const HA_WWW = process.env.HA_WWW || (www && existsSync(www) ? www : settingsString('fallback') || www);
const HA_TOKEN = process.env.HA_TOKEN || '';

const sha8 = (buf: Buffer) => createHash('sha256').update(buf).digest('hex').slice(0, 8);
const fail = (msg: string): never => {
  console.error(`deploy: ${msg}`);
  process.exit(1);
};

const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8' }).replace(/\s+$/, ''); // keep leading spaces: git status puts the state there

/**
 * What stops a deploy: uncommitted changes to what goes into the cards, or a branch that is behind its
 * upstream (it would put back older code that another session deployed) or ahead of it (code that is
 * not on GitHub yet). Returns the problems as sentences; none means it is safe.
 */
export function gitProblems() {
  const out = [];
  const dirty = git('status', '--porcelain', '--', 'src', 'test', 'config', 'deploy.mts', 'build.mts', 'package.json', 'package-lock.json', 'tsconfig.*.json');
  if (dirty) out.push(`uncommitted changes: ${dirty.split('\n').map((l) => l.slice(3)).join(', ')}: commit them first`);
  let upstream = '';
  try {
    upstream = git('rev-parse', '--abbrev-ref', '@{upstream}');
  } catch {
    return [...out, 'this branch has no upstream on GitHub: push it first'];
  }
  try {
    git('fetch', '--quiet');
  } catch {
    out.push(`can't fetch ${upstream}: checked against the last fetched copy`);
  }
  const [behind, ahead] = git('rev-list', '--left-right', '--count', `${upstream}...HEAD`).split(/\s+/).map(Number);
  if (behind) out.push(`${behind} commit(s) behind ${upstream}: git pull first, or this deploy puts back older code`);
  if (ahead) out.push(`${ahead} commit(s) not pushed to ${upstream}: git push first`);
  return out;
}

/** The cards to deploy: { file, path, version, url } from dist/versions.json, checked against the files. */
export function builtCards(only: string[] = []) {
  if (!existsSync('dist/versions.json')) fail('no dist/versions.json: run npm run build first');
  const versions = readJson('dist/versions.json');
  if (!record(versions)) return fail('invalid dist/versions.json: run npm run build');
  const cards = Object.entries(versions)
    .filter(([file]) => !only.length || only.includes(file.replace(/\.js$/, '')))
    .map(([file, url]) => {
      const path = join('dist', file);
      if (!existsSync(path)) fail(`${path} is missing: run npm run build`);
      const version = sha8(readFileSync(path));
      if (typeof url !== 'string' || !url.endsWith(`?v=${version}`)) {
        return fail(`${path} doesn't match dist/versions.json: run npm run build`);
      }
      return { file, path, version, url };
    });
  const unknown = only.filter((n) => !cards.some((c) => c.file === `${n}.js`));
  if (unknown.length) fail(`not in dist/versions.json: ${unknown.join(', ')}`);
  return cards;
}

/**
 * Which resources to change: for each card, the resource whose address is /local/cards/<file>
 * (any ?v=). Returns { update: [{ card, resource }], same: [...], missing: [card] }.
 */
type BuiltCard = ReturnType<typeof builtCards>[number];
interface Resource {
  id: string | number;
  type: string;
  url: string;
}
interface MappedResource {
  card: BuiltCard;
  resource: Resource;
}

function isResource(value: unknown): value is Resource {
  return record(value) && (typeof value.id === 'string' || typeof value.id === 'number') &&
    typeof value.type === 'string' && typeof value.url === 'string';
}

export function planResources(cards: BuiltCard[], resources: Resource[]) {
  const out: { update: MappedResource[]; same: MappedResource[]; missing: BuiltCard[] } = {
    update: [], same: [], missing: [],
  };
  for (const card of cards) {
    const resource = resources.find((r) => String(r.url).split('?')[0] === `/local/cards/${card.file}`);
    if (!resource) out.missing.push(card);
    else if (resource.url === card.url) out.same.push({ card, resource });
    else out.update.push({ card, resource });
  }
  return out;
}

/** A small client for HA's WebSocket API: send(msg) resolves with the result, or rejects with HA's error. */
interface Connection {
  send(message: Record<string, unknown>): Promise<unknown>;
  close(): void;
}

function connect(url: string, token: string): Promise<Connection> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${url.replace(/^http/, 'ws')}/api/websocket`);
    let id = 0;
    const waiting = new Map<number, { res(value: unknown): void; rej(reason: Error): void }>();
    const send: Connection['send'] = (msg) =>
      new Promise((res, rej) => {
        const n = ++id;
        waiting.set(n, { res, rej });
        ws.send(JSON.stringify({ id: n, ...msg }));
      });
    ws.onerror = () => reject(new Error(`can't reach ${url}`));
    ws.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      const msg: unknown = JSON.parse(ev.data);
      if (!record(msg)) return;
      if (msg.type === 'auth_required') ws.send(JSON.stringify({ type: 'auth', access_token: token }));
      else if (msg.type === 'auth_invalid') reject(new Error('HA refused the token (HA_TOKEN)'));
      else if (msg.type === 'auth_ok') resolve({ send, close: () => ws.close() });
      else if (msg.type === 'result' && typeof msg.id === 'number') {
        const w = waiting.get(msg.id);
        if (!w) return;
        waiting.delete(msg.id);
        if (msg.success) w.res(msg.result);
        else w.rej(new Error(String((record(msg.error) && msg.error.message) || 'failed')));
      }
    };
  });
}

/** This build's shared chunks: their file names in dist/chunks. */
export const builtChunks = () => (existsSync('dist/chunks') ? readdirSync('dist/chunks').filter((f) => f.endsWith('.js')) : []);

async function main() {
  if (!dryRun && ['example', 'studio'].includes(selected)) fail('Copy the example to a private profile before deploying.');
  if (!HA_URL || !HA_WWW) return fail('Set HA_URL and HA_WWW or create deploy.json in your private profile');
  const problems = gitProblems();
  if (problems.length && !dryRun && !force) fail(`not deploying:\n  ${problems.join('\n  ')}\n(npm run deploy -- --force deploys anyway)`);
  problems.forEach((p) => console.log(`warning   ${p}`));
  // Even --force must pass the checks before touching a live file or resource.
  const env = { ...process.env };
  delete env.HA_TOKEN;
  execFileSync(process.execPath, [dryRun ? 'build.mts' : 'test/check.mts'], { stdio: 'inherit', env });
  const cards = builtCards();
  const chunks = builtChunks();
  if (!dryRun && !HA_TOKEN) fail('HA_TOKEN is not set (a long-lived access token from your HA profile)');
  if (!existsSync(HA_WWW)) fail(`can't see HA's cards folder at ${HA_WWW} (set HA_WWW)`);

  // 1. Files: the chunks first, so a card file never imports one that isn't there yet. A chunk's name
  // holds a hash of its contents, so one that is already there is the same.
  const wwwChunks = join(HA_WWW, 'chunks');
  for (const file of chunks) {
    if (existsSync(join(wwwChunks, file))) continue;
    console.log(`chunk     ${file}: new${dryRun ? ' (dry run)' : ''}`);
    if (!dryRun) {
      mkdirSync(wwwChunks, { recursive: true });
      copyFileSync(join('dist/chunks', file), join(wwwChunks, file));
    }
  }
  const stale = existsSync(wwwChunks) ? readdirSync(wwwChunks).filter((f) => f.endsWith('.js') && !chunks.includes(f)) : [];
  const copied = [];
  for (const card of cards) {
    const target = join(HA_WWW, card.file);
    const live = existsSync(target) ? sha8(readFileSync(target)) : 'none';
    if (live === card.version) continue;
    console.log(`file      ${card.file}: ${live} -> ${card.version}${dryRun ? ' (dry run)' : ''}`);
    if (!dryRun) copyFileSync(card.path, target);
    copied.push(card);
  }

  // 2. Resources
  if (!HA_TOKEN) {
    console.log('resources: skipped (no HA_TOKEN)');
    return;
  }
  const ha = await connect(HA_URL, HA_TOKEN);
  try {
    const resources = await ha.send({ type: 'lovelace/resources' });
    if (!Array.isArray(resources) || !resources.every(isResource)) return fail('Invalid Home Assistant resource response');
    const plan = planResources(cards, resources);
    plan.missing.forEach((c) => console.log(`resource  ${c.file}: no resource /local/cards/${c.file} in HA, left alone`));
    for (const { card, resource } of plan.update) {
      console.log(`resource  ${card.file}: ${resource.url} -> ${card.url}${dryRun ? ' (dry run)' : ''}`);
      if (!dryRun) await ha.send({ type: 'lovelace/resources/update', resource_id: resource.id, res_type: resource.type, url: card.url });
    }
    if (dryRun) {
      stale.forEach((f) => console.log(`chunk     ${f}: no card uses it, would be removed (dry run)`));
      if (!copied.length && !plan.update.length && !stale.length) console.log('nothing would change: HA is up to date');
      return;
    }

    // 3. Check what HA serves now
    for (const { card } of [...plan.update, ...plan.same]) {
      const res = await fetch(`${HA_URL}${card.url}`, { cache: 'no-store' });
      const got = res.ok ? sha8(Buffer.from(await res.arrayBuffer())) : `HTTP ${res.status}`;
      if (got !== card.version) fail(`${card.url} serves ${got}, expected ${card.version}`);
    }
    for (const file of chunks) {
      const res = await fetch(`${HA_URL}/local/cards/chunks/${file}`, { cache: 'no-store' });
      const got = res.ok ? sha8(Buffer.from(await res.arrayBuffer())) : `HTTP ${res.status}`;
      if (got !== sha8(readFileSync(join('dist/chunks', file)))) fail(`/local/cards/chunks/${file} serves ${got}`);
    }

    // 4. Chunks no card uses any more (a page open from before keeps the ones it already loaded)
    for (const file of stale) {
      rmSync(join(wwwChunks, file));
      console.log(`chunk     ${file}: removed, no card uses it`);
    }
    const changed = new Set([...copied.map((c) => c.file), ...plan.update.map((u) => u.card.file)]);
    console.log(changed.size ? `deployed: ${[...changed].join(', ')}` : 'nothing to deploy: HA is up to date');
  } finally {
    ha.close();
  }
}

// Run only when started as a script (tests import the functions above).
if (/deploy\.mts$/.test(process.argv[1] || '')) {
  main().catch((error: unknown) => fail(error instanceof Error ? error.message : String(error)));
}
