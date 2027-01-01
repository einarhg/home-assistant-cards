// Starts a disposable Core container. All files and accounts belong to this test.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export async function withHost(version: string, check: (url: string) => Promise<void>) {
  if (!/^\d{4}\.\d+\.\d+$/.test(version)) throw new Error('Pass an exact Home Assistant version');
  const dir = mkdtempSync(join(tmpdir(), 'cards-frontend-'));
  const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8', timeout: 300_000 }).trim();
  let container = '';
  try {
    mkdirSync(join(dir, 'www'));
    copyFileSync('dist/home-cards.js', join(dir, 'www/home-cards.js'));
    writeFileSync(join(dir, 'configuration.yaml'), `frontend:
config:
lovelace:
  resource_mode: yaml
  resources:
    - url: /local/home-cards.js
      type: module
`);
    container = docker('create', '--publish', '127.0.0.1::8123', `ghcr.io/home-assistant/home-assistant:${version}`);
    docker('cp', dir + '/.', container + ':/config');
    docker('start', container);
    const url = 'http://' + docker('port', container, '8123/tcp');
    const deadline = Date.now() + 180_000;
    while (Date.now() < deadline) {
      const response = await fetch(url + '/api/onboarding', { signal: AbortSignal.timeout(3000) }).catch(() => undefined);
      if (response?.ok) {
        await check(url);
        return;
      }
      await delay(1000);
    }
    throw new Error(`Home Assistant ${version} did not become ready`);
  } finally {
    try {
      if (container) docker('rm', '--force', '--volumes', container);
    } finally {
      rmSync(join(dir, 'configuration.yaml'), { force: true });
      rmSync(join(dir, 'www/home-cards.js'), { force: true });
      rmdirSync(join(dir, 'www'));
      rmdirSync(dir);
    }
  }
}
