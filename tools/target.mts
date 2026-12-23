// Which Home Assistant the tools talk to: HA_URL, else "url" in home-assistant.json in your home's folder. The token is
// only ever in the environment (HA_TOKEN), never in a file.
import { existsSync, readFileSync } from 'node:fs';
import { folderOf } from '../config/load.mts';
import { isRecord } from '../src/home/rules.ts';
import { connect } from './connection.mts';

function savedAddress() {
  const file = folderOf('local') + 'home-assistant.json';
  if (!existsSync(file)) return '';
  const saved: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (!isRecord(saved) || typeof saved.url !== 'string') throw new Error(`${file} must hold {"url": "http://…"}`);
  return saved.url;
}

/** Connects, or says what is missing. */
export function open() {
  const url = (process.env.HA_URL || savedAddress()).replace(/\/+$/, '');
  const token = process.env.HA_TOKEN;
  if (!url) throw new Error('Set HA_URL, or "url" in config/local/home-assistant.json');
  if (!token) throw new Error('Set HA_TOKEN: a long-lived access token from your Home Assistant profile (Security)');
  return connect(url, token);
}
