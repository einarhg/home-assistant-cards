// Puts the built cards (dist/, from npm run build) into Home Assistant:
//   1. copies each card whose file changed to HA's www/cards folder,
//   2. points its dashboard resource at the new ?v= address (HA's WebSocket API),
//   3. fetches the new address from HA and checks it serves the new file.
// Cards that haven't changed are left alone. Run npm test and npm run build first.
//
//   npm run deploy                     deploy every changed card
//   npm run deploy -- overview-panel   only the named cards
//   npm run deploy -- --dry-run        say what would change, change nothing
//
// Settings come from the environment:
//   HA_TOKEN   a long-lived access token (HA: your profile > Security). Never put it in a file in git.
//   HA_URL     default http://10.0.0.11:8123
//   HA_WWW     HA's www/cards folder as this machine sees it; default H:/www/cards, else the Samba path.

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const named = args.filter((a) => !a.startsWith('--'));
const HA_URL = (process.env.HA_URL || 'http://10.0.0.11:8123').replace(/\/+$/, '');
const HA_WWW = process.env.HA_WWW || (existsSync('H:/www/cards') ? 'H:/www/cards' : '//10.0.0.11/config/www/cards');
const HA_TOKEN = process.env.HA_TOKEN || '';

const sha8 = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 8);
const fail = (msg) => {
  console.error(`deploy: ${msg}`);
  process.exit(1);
};

/** The cards to deploy: { file, path, version, url } from dist/versions.json, checked against the files. */
export function builtCards(only = []) {
  if (!existsSync('dist/versions.json')) fail('no dist/versions.json: run npm run build first');
  const versions = JSON.parse(readFileSync('dist/versions.json', 'utf8'));
  const cards = Object.entries(versions)
    .filter(([file]) => !only.length || only.includes(file.replace(/\.js$/, '')))
    .map(([file, url]) => {
      const path = join('dist', file);
      if (!existsSync(path)) fail(`${path} is missing: run npm run build`);
      const version = sha8(readFileSync(path));
      if (!url.endsWith(`?v=${version}`)) fail(`${path} doesn't match dist/versions.json: run npm run build`);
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
export function planResources(cards, resources) {
  const out = { update: [], same: [], missing: [] };
  for (const card of cards) {
    const resource = resources.find((r) => String(r.url).split('?')[0] === `/local/cards/${card.file}`);
    if (!resource) out.missing.push(card);
    else if (resource.url === card.url) out.same.push({ card, resource });
    else out.update.push({ card, resource });
  }
  return out;
}

/** A small client for HA's WebSocket API: send(msg) resolves with the result, or rejects with HA's error. */
function connect(url, token) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${url.replace(/^http/, 'ws')}/api/websocket`);
    let id = 0;
    const waiting = new Map();
    const send = (msg) =>
      new Promise((res, rej) => {
        const n = ++id;
        waiting.set(n, { res, rej });
        ws.send(JSON.stringify({ id: n, ...msg }));
      });
    ws.onerror = () => reject(new Error(`can't reach ${url}`));
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'auth_required') ws.send(JSON.stringify({ type: 'auth', access_token: token }));
      else if (msg.type === 'auth_invalid') reject(new Error('HA refused the token (HA_TOKEN)'));
      else if (msg.type === 'auth_ok') resolve({ send, close: () => ws.close() });
      else if (msg.type === 'result' && waiting.has(msg.id)) {
        const w = waiting.get(msg.id);
        waiting.delete(msg.id);
        if (msg.success) w.res(msg.result);
        else w.rej(new Error(`${(msg.error && msg.error.message) || 'failed'}`));
      }
    };
  });
}

async function main() {
  const cards = builtCards(named);
  if (!dryRun && !HA_TOKEN) fail('HA_TOKEN is not set (a long-lived access token from your HA profile)');
  if (!existsSync(HA_WWW)) fail(`can't see HA's cards folder at ${HA_WWW} (set HA_WWW)`);

  // 1. Files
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
    const plan = planResources(cards, await ha.send({ type: 'lovelace/resources' }));
    plan.missing.forEach((c) => console.log(`resource  ${c.file}: no resource /local/cards/${c.file} in HA, left alone`));
    for (const { card, resource } of plan.update) {
      console.log(`resource  ${card.file}: ${resource.url} -> ${card.url}${dryRun ? ' (dry run)' : ''}`);
      if (!dryRun) await ha.send({ type: 'lovelace/resources/update', resource_id: resource.id, res_type: resource.type, url: card.url });
    }
    if (dryRun) {
      if (!copied.length && !plan.update.length) console.log('nothing would change: HA is up to date');
      return;
    }

    // 3. Check what HA serves now
    for (const { card } of [...plan.update, ...plan.same]) {
      const res = await fetch(`${HA_URL}${card.url}`, { cache: 'no-store' });
      const got = res.ok ? sha8(Buffer.from(await res.arrayBuffer())) : `HTTP ${res.status}`;
      if (got !== card.version) fail(`${card.url} serves ${got}, expected ${card.version}`);
    }
    const changed = new Set([...copied.map((c) => c.file), ...plan.update.map((u) => u.card.file)]);
    console.log(changed.size ? `deployed: ${[...changed].join(', ')}` : 'nothing to deploy: HA is up to date');
  } finally {
    ha.close();
  }
}

// Run only when started as a script (tests import the functions above).
if (/deploy\.mjs$/.test(process.argv[1] || '')) {
  main().catch((e) => fail(e.message));
}
