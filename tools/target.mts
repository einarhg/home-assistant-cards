// Which Home Assistant the tools talk to: HA_URL and HA_WWW, else deploy.json in your home's folder. The token is only
// ever in the environment (HA_TOKEN), never in a file.
import { existsSync, readFileSync } from 'node:fs';
import { folderOf } from '../config/load.mts';
import { isRecord } from '../src/home/rules.ts';
import { connect } from './connection.mts';

export function target() {
  const file = folderOf('local') + 'deploy.json';
  const saved: unknown = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  if (!isRecord(saved)) throw new Error('deploy.json must hold {"url": …, "www": …}');
  const field = (key: string) => {
    const value = saved[key];
    if (value != null && typeof value !== 'string') throw new Error(`"${key}" in deploy.json must be text`);
    return value ?? '';
  };
  const www = field('www');
  return {
    url: (process.env.HA_URL || field('url')).replace(/\/+$/, ''),
    /** The folder www/cards, as this computer sees it. `fallback` is a second way to it. */
    www: process.env.HA_WWW || (www && existsSync(www) ? www : field('fallback') || www),
    token: process.env.HA_TOKEN || '',
  };
}

/** Connects, or says what is missing. */
export function open() {
  const { url, token } = target();
  if (!url) throw new Error('Set HA_URL, or "url" in config/local/deploy.json');
  if (!token) throw new Error('Set HA_TOKEN: a long-lived access token from your Home Assistant profile (Security)');
  return connect(url, token);
}
