// What Home health needs beyond the states: which automations failed, and for a page that says since when, the history of
// what is offline. Loaded while something shows it, and again every five minutes.

import { viewerScope } from '../../core/ha.ts';
import type { HassRegistry, HassStates } from '../../core/ha.ts';
import { HistoryRequest } from '../../core/history.ts';
import type { HassWebSocket, HistoryResult } from '../../core/history.ts';
import type { Home } from '../../home/home.ts';
import { failedRuns, findings, week } from './health.ts';

type Hass = HassRegistry & HassStates & HassWebSocket & { connection?: unknown; user?: { id?: string; is_admin?: boolean } };
/** How long a count is good. States change all the time, and this looks at every one of them. */
const COUNT_FOR = 30000;

export class HealthWatch {
  history: HistoryResult | undefined;
  /** By automation. Null when this account may not see them. */
  failures: Map<string, number> | null | undefined;
  private changed: () => void;
  private withHistory: boolean;
  private request = new HistoryRequest();
  private hass: Hass | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;
  private revision = 0;
  /** For whom it has what it has: the connection, the home and who looks. */
  private owner: readonly unknown[] = [];
  private counted: { at: number; home: Home; count: number } | undefined;

  constructor(changed: () => void, { history = false } = {}) {
    this.changed = changed;
    this.withHistory = history;
  }

  /** Goes with every update. */
  connect(hass: Hass | undefined, home: Home) {
    if (hass?.callWS) {
      const owner = [hass.connection ?? hass.callWS, home, viewerScope(hass)];
      if (owner.some((part, i) => part !== this.owner[i])) {
        this.close();
        this.history = this.failures = this.counted = undefined;
        this.owner = owner;
      }
    }
    this.hass = hass;
    if (this.timer || !hass?.callWS) return;
    this.timer = setInterval(() => void this.load(home), 300000);
    void this.load(home);
  }

  close() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.request.cancel();
    this.revision++;
  }

  private async load(home: Home) {
    const { hass } = this;
    if (!hass) return;
    const revision = ++this.revision;
    if (this.withHistory) {
      // Never request unfiltered history. Powered-off controls need no outage estimate.
      const ids = findings(hass, home).filter(({ power }) => !power)
        .flatMap(({ issues }) => issues.filter(({ kind }) => kind === 'offline').map(({ id }) => id));
      this.request.cancel();
      if (ids.length) void this.request.load(hass, ids, week, (result) => {
        this.history = result;
        this.changed();
      }, { include_start_time_state: true, significant_changes_only: true });
    }
    let traces: unknown;
    if (hass.user?.is_admin !== false) {
      try { traces = await hass.callWS({ type: 'trace/list', domain: 'automation' }); }
      catch { /* Non-admin accounts and older servers can lack trace access. */ }
    }
    if (revision !== this.revision) return;
    this.failures = failedRuns(traces);
    this.counted = undefined;
    this.changed();
  }

  find(hass: Hass, home: Home) {
    return findings(hass, home, this.history, this.failures);
  }

  /** How many findings need attention. */
  count(home: Home) {
    const { counted, hass } = this;
    if (!hass) return 0;
    const now = Date.now();
    if (counted?.home === home && Math.abs(now - counted.at) < COUNT_FOR) return counted.count;
    const count = this.find(hass, home).filter(({ category }) => category === 'attention').length;
    this.counted = { at: now, home, count };
    return count;
  }
}
