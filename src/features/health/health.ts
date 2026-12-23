import { areaName, freshNumber, stateOf } from '../../core/ha.ts';
import type { HassStates, HassRegistry, HassState } from '../../core/ha.ts';
import type { HistoryResult } from '../../core/history.ts';
import { readAppliance } from '../../devices/appliance/index.ts';
import { comesAndGoes, isMirrored } from '../../devices/mirrors.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';

type Hass = HassStates & HassRegistry;
const hour = 3600000;
const day = 24 * hour;
export const week = 7 * day;
export type Category = 'attention' | 'review' | 'off';
type Kind = 'battery' | 'offline' | 'stale' | 'disabled' | 'failed';
interface Issue { id: string; name: string; kind: Kind; since: number; value: string }
export interface Finding {
  key: string; name: string; area: string; device?: string | undefined;
  category: Category; issues: Issue[]; working: number; power?: string | undefined;
  integration: boolean;
}

export function lowBattery(id: string, s: HassState) {
  if (s.attributes?.device_class !== 'battery') return;
  if (id.startsWith('binary_sensor.') && s.state === 'on') return 'low';
  const pct = parseFloat(s.state);
  if (id.startsWith('sensor.') && pct >= 0 && pct <= 20) return Math.round(pct) + '%';
  return undefined;
}

// Only the newest retained run is actionable. Skipped conditions and cancellations
// are normal, and an old failure must clear when the next run succeeds.
export function failedRuns(raw: unknown, now = Date.now()) {
  const latest = new Map<string, { at: number; failed: boolean }>();
  if (!Array.isArray(raw)) return null;
  for (const run of raw) {
    if (!run?.item_id || !run.timestamp?.finish) continue;
    const at = Date.parse(run.timestamp.finish);
    const id = String(run.item_id);
    if (at > now - week && at > (latest.get(id)?.at ?? 0))
      latest.set(id, { at, failed: !!run.error || run.script_execution === 'error' });
  }
  return new Map([...latest].flatMap(([key, record]) => record.failed ? [[key, record.at] as const] : []));
}

export function age(since: number, now: number) {
  const ms = now - since;
  if (!Number.isFinite(ms) || ms < 0) return '';
  if (ms >= week - 1000) return '7d+';
  if (ms >= day) return Math.floor(ms / day) + 'd';
  if (ms >= hour) return Math.floor(ms / hour) + 'h';
  return ms < 60000 ? '<1m' : Math.floor(ms / 60000) + 'm';
}

// Walk back only through uninterrupted unavailable samples. In particular, a
// restart resets last_changed even when the device was already offline.
function offlineSince(id: string, s: HassState, history?: HistoryResult) {
  let at = Date.parse(s.last_changed ?? '');
  const rows = history?.r[id];
  if (!rows || !history || at > history.end) return at;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (rows[i]!.state !== 'unavailable') break;
    at = Math.min(at, rows[i]!.at);
  }
  return at;
}

/** Devices that two integrations show: the second one, and which one it is. Only pairs that are beyond doubt. */
function pairedDevices(h: Hass) {
  const names = new Map<string, string[]>();
  const platforms = new Map<string, string>();
  for (const e of Object.values(h.entities ?? {})) {
    if (e?.device_id && e.platform) platforms.set(e.device_id, e.platform);
  }
  for (const [id, d] of Object.entries(h.devices ?? {})) {
    const name = d?.name_by_user || d?.name;
    if (!d?.area_id || !name || !platforms.has(id)) continue;
    const key = JSON.stringify([d.area_id, name]);
    names.set(key, [...(names.get(key) ?? []), id]);
  }
  const paired = new Map<string, string>();
  for (const ids of names.values()) {
    const [a, b] = ids;
    if (ids.length !== 2 || !a || !b) continue;
    const facts = (id: string) => ({ platform: platforms.get(id), model: h.devices?.[id]?.model });
    if (isMirrored(facts(a), facts(b))) paired.set(b, a);
  }
  return paired;
}

/** Appliances that are switched off: their controls are unavailable, and that is fine. By device, with what says so. */
function sleepingAppliances(h: Hass, home: Home, deviceOf: (id?: string) => string | null | undefined) {
  const out = new Map<string, string>();
  for (const appliance of devicesOf(home, 'appliance')) {
    const { power_state: state, power } = appliance.entities ?? {};
    const says = [state, power].find((id) => stateOf(h, id) === 'off');
    const s = readAppliance(h, appliance);
    const device = deviceOf(says);
    if (says && device && s.off && !s.running && !s.error && !s.paused && ![state, power].some((id) => stateOf(h, id) === 'on')) out.set(device, says);
  }
  return out;
}

interface Seen {
  history?: HistoryResult | undefined;
  /** When the latest run of an automation failed, by its ID. */
  failures?: Map<string, number> | null | undefined;
  /** The sensors that say how warm and humid the rooms are. */
  climate: ReadonlySet<string | undefined>;
  now: number;
}

/** What is wrong with an entity, if anything. */
function issueOf(h: Hass, id: string, s: HassState, { history, failures, climate, now }: Seen): Issue | undefined {
  const name = String(s.attributes?.friendly_name || id);
  const since = Date.parse(s.last_changed ?? '');
  if (s.state === 'unavailable') return { id, name, kind: 'offline', since: offlineSince(id, s, history), value: 'Unavailable' };
  const battery = lowBattery(id, s);
  if (battery) return { id, name, kind: 'battery', since, value: battery };
  if (id.startsWith('automation.')) {
    if (s.state === 'off') return { id, name, kind: 'disabled', since, value: 'Disabled' };
    const failure = failures?.get(String(s.attributes?.id ?? ''));
    if (failure) return { id, name, kind: 'failed', since: failure, value: 'Run failed' };
  }
  if (climate.has(id) && freshNumber(h, id) == null) {
    const last = Date.parse(s.last_reported || s.last_updated || s.last_changed || '');
    if (now - last >= 6 * hour) return { id, name, kind: 'stale', since: last, value: s.last_reported ? 'No report' : 'Unchanged' };
  }
  return undefined;
}

/** The entity says that its device is there. A button or an update says nothing about that. */
const isReporting = (id: string, { state }: HassState) => !['unavailable', 'unknown'].includes(state) && !/^(?:button|update|event)\./.test(id);

/** A group for an issue: its device, or the entity alone. */
function groupFor(h: Hass, key: string, device: string | undefined, { id, name }: Issue): Finding {
  const about = device ? h.devices?.[device] : undefined;
  const title = about?.name_by_user || about?.name || name;
  return {
    key, device, name: /^[a-f0-9-]{32,}$/i.test(title) ? 'Media player' : title, area: areaName(h, id),
    integration: true, category: 'review', working: 0, issues: [],
  };
}

/** What a group's issues need: a look, soon or some time. */
function needsAttention({ issues, working, integration }: Finding, now: number) {
  return issues.some(({ kind, since }) => {
    if (kind === 'disabled') return false;
    return kind !== 'offline' || (!working && !integration && now - since >= hour / 4);
  });
}

export function findings(h: Hass, home: Home, history?: HistoryResult, failures?: Map<string, number> | null, now = Date.now()) {
  const groups = new Map<string, Finding>();
  const reporting = new Map<string, number>();
  const pairs = pairedDevices(h);
  const deviceOf = (id?: string) => (id && h.entities?.[id]?.device_id) || undefined;
  const sleeping = sleepingAppliances(h, home, deviceOf);
  const seen = { history, failures, now, climate: new Set(home.lit.flatMap((room) => [room.temperature, room.humidity])) };

  for (const [id, s] of Object.entries(h.states ?? {})) {
    if (!s) continue;
    const device = deviceOf(id);
    const key = device ? pairs.get(device) ?? device : id;
    if (device && isReporting(id, s)) reporting.set(key, (reporting.get(key) ?? 0) + 1);
    const issue = issueOf(h, id, s, seen);
    if (!issue) continue;
    const group = groups.get(key) ?? groupFor(h, key, device, issue);
    groups.set(key, group);
    if (!comesAndGoes(h.entities?.[id]?.platform)) group.integration = false;
    group.issues.push(issue);
  }
  for (const group of groups.values()) {
    group.working = reporting.get(group.key) ?? 0;
    group.issues.sort((a, b) => a.since - b.since || a.name.localeCompare(b.name));
    const power = group.device && sleeping.get(group.device);
    if (power && group.issues.every(({ kind }) => kind === 'offline')) Object.assign(group, { category: 'off', power });
    else if (needsAttention(group, now)) group.category = 'attention';
  }
  const rank = { attention: 0, review: 1, off: 2 };
  return [...groups.values()].sort((a, b) =>
    rank[a.category] - rank[b.category] || a.issues[0]!.since - b.issues[0]!.since || a.name.localeCompare(b.name));
}
