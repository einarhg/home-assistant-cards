import { DEFAULTS } from '../../home/defaults.ts';
import { areaName, freshNumber, stateOf } from '../../core/ha.ts';
import type { HassStates, HassRegistry, HassState } from '../../core/ha.ts';
import type { HistoryResult } from '../../core/history.ts';
import { say } from '../../core/say.ts';
import { readAppliance } from '../../devices/appliance/index.ts';
import { comesAndGoes, isMirrored } from '../../devices/mirrors.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { isCharged } from './charged.ts';

type Hass = HassStates & HassRegistry;
const hour = 3600000;
const day = 24 * hour;
export const week = 7 * day;
export type Category = 'attention' | 'review' | 'off' | 'ignored';
type Kind = 'battery' | 'offline' | 'stale' | 'disabled' | 'failed';
interface Issue {
  id: string; name: string; kind: Kind; since: number; value: string;
  /** For a battery: from how many percent down it counts as low. */
  level?: number;
}
export interface Finding {
  key: string; name: string; area: string; device?: string | undefined;
  category: Category; issues: Issue[]; working: number; power?: string | undefined;
  integration: boolean;
}

/** From how many percent down a battery is low, unless the home says otherwise. */
const LOW = DEFAULTS.lowBattery;
function lowBattery(id: string, s: HassState, level: number) {
  if (s.attributes?.device_class !== 'battery') return;
  if (id.startsWith('binary_sensor.') && s.state === 'on') return 'low';
  const pct = parseFloat(s.state);
  if (id.startsWith('sensor.') && pct >= 0 && pct <= level) return Math.round(pct) + '%';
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
  if (ms >= week - 1000) return say('{n}d', { n: 7 }) + '+';
  if (ms >= day) return say('{n}d', { n: Math.floor(ms / day) });
  if (ms >= hour) return say('{n}h', { n: Math.floor(ms / hour) });
  return say('{n}m', { n: ms < 60000 ? '<1' : Math.floor(ms / 60000) });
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

/** The pairs of the registries seen last. Home Assistant hands over the same ones until something in them changes. */
let paired: { devices: unknown; entities: unknown; pairs: Map<string, string> } | undefined;
function pairsOf(h: Hass) {
  if (!paired || paired.devices !== h.devices || paired.entities !== h.entities) {
    paired = { devices: h.devices, entities: h.entities, pairs: pairedDevices(h) };
  }
  return paired.pairs;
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

/** The devices that are a thermostat or a radiator's valve. One that a room goes by may only steer them, and has no battery. */
const thermostats = (h: Hass) =>
  new Set(Object.entries(h.entities ?? {}).flatMap(([id, e]) => (id.startsWith('climate.') && e?.device_id ? [e.device_id] : [])));

interface Seen {
  history?: HistoryResult | undefined;
  /** When the latest run of an automation failed, by its ID. */
  failures?: Map<string, number> | null | undefined;
  /** The sensors that say how warm and humid the rooms are. */
  climate: ReadonlySet<string | undefined>;
  /** From how many percent down the battery of an entity's device is low. */
  lowAt: (id: string) => number;
  /** Its battery is charged, and not replaced. */
  charged: (id: string) => boolean;
  now: number;
}

/** What is wrong with an entity, if anything. */
function issueOf(h: Hass, id: string, s: HassState, { history, failures, climate, lowAt, charged, now }: Seen): Issue | undefined {
  const issue = (kind: Kind, value: string, since = Date.parse(s.last_changed ?? '')) =>
    ({ id, name: String(s.attributes?.friendly_name || id), kind, since, value });
  if (s.state === 'unavailable') return issue('offline', say('Unavailable'), offlineSince(id, s, history));
  const level = lowAt(id);
  const battery = lowBattery(id, s, level);
  if (battery && !charged(id)) return { ...issue('battery', battery === 'low' ? say('low') : battery), level };
  if (id.startsWith('automation.')) {
    if (s.state === 'off') return issue('disabled', say('Disabled'));
    const failure = failures?.get(String(s.attributes?.id ?? ''));
    if (failure) return issue('failed', say('Run failed'), failure);
  }
  if (climate.has(id) && freshNumber(h, id) == null) {
    const last = Date.parse(s.last_reported || s.last_updated || s.last_changed || '');
    if (now - last >= 6 * hour) return issue('stale', say(s.last_reported ? 'No report' : 'Unchanged'), last);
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
    key, device, name: /^[a-f0-9-]{32,}$/i.test(title) ? say('Media player') : title, area: areaName(h, id),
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

export const issueKey = ({ id, kind }: Issue) => id + '#' + kind;

/** What to ignore so that this finding doesn't come up again: each problem, and one entity for all that are offline. */
export function toIgnore({ issues }: Finding) {
  const offline = issues.find(({ kind }) => kind === 'offline');
  return issues.filter((issue) => issue.kind !== 'offline' || issue === offline).map(issueKey);
}

/** A finding's problems that aren't known yet. */
function unknownIssues({ issues }: Finding, ignored: ReadonlySet<string>) {
  const known = (issue: Issue) => ignored.has(issueKey(issue)) || ignored.has(issue.id);
  const offline = issues.some((issue) => issue.kind === 'offline' && known(issue));
  return issues.filter((issue) => !known(issue) && !(offline && issue.kind === 'offline'));
}

export function findings(h: Hass, home: Home, history?: HistoryResult, failures?: Map<string, number> | null, now = Date.now()) {
  const groups = new Map<string, Finding>();
  const pairs = pairsOf(h);
  const deviceOf = (id?: string) => (id && h.entities?.[id]?.device_id) || undefined;
  const sleeping = sleepingAppliances(h, home, deviceOf);
  const ignored = new Set(home.ignoredFindings);
  const { thermostatLowBattery = LOW } = home;
  const valves = thermostatLowBattery === LOW ? undefined : thermostats(h);
  const lowAt = (id: string) => (valves?.has(deviceOf(id) ?? '') ? thermostatLowBattery : LOW);
  const charged = (id: string) => {
    const device = deviceOf(id);
    return !!device && isCharged(h, device);
  };
  const seen = { history, failures, now, lowAt, charged, climate: new Set(home.rooms.flatMap((room) => [room.temperature, room.humidity])) };

  const states = Object.entries(h.states ?? {});
  for (const [id, s] of states) {
    const issue = s && issueOf(h, id, s, seen);
    if (!issue) continue;
    const device = deviceOf(id);
    const key = device ? pairs.get(device) ?? device : id;
    const group = groups.get(key) ?? groupFor(h, key, device, issue);
    groups.set(key, group);
    if (!comesAndGoes(h.entities?.[id]?.platform)) group.integration = false;
    group.issues.push(issue);
  }
  for (const [id, s] of groups.size ? states : []) {
    const device = deviceOf(id);
    const group = device && groups.get(pairs.get(device) ?? device);
    if (group && s && isReporting(id, s)) group.working++;
  }
  for (const group of groups.values()) {
    group.issues.sort((a, b) => a.since - b.since || a.name.localeCompare(b.name));
    const left = unknownIssues(group, ignored);
    if (!left.length) {
      group.category = 'ignored';
      continue;
    }
    group.issues = left;
    const power = group.device && sleeping.get(group.device);
    if (power && group.issues.every(({ kind }) => kind === 'offline')) Object.assign(group, { category: 'off', power });
    else if (needsAttention(group, now)) group.category = 'attention';
  }
  const rank = { attention: 0, review: 1, off: 2, ignored: 3 };
  return [...groups.values()].sort((a, b) =>
    rank[a.category] - rank[b.category] || a.issues[0]!.since - b.issues[0]!.since || a.name.localeCompare(b.name));
}
