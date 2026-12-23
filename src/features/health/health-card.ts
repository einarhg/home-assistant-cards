import { BaseCard, defineCard } from '../../ui/base-card.ts';
import { navigate, openMoreInfo } from '../../core/ha.ts';
import type { HassRegistry, HassServices, HassStates } from '../../core/ha.ts';
import { age, failedRuns, findings, week } from './health.ts';
import type { Category, Finding } from './health.ts';
import { HistoryRequest } from '../../core/history.ts';
import type { HassWebSocket, HistoryResult } from '../../core/history.ts';
import { panelCss } from '../../ui/panel.ts';
import { esc } from '../../core/text.ts';

type Hass = HassRegistry & HassServices & HassStates & HassWebSocket & { user?: { is_admin?: boolean } };
type Config = { path: string };
const labels = { all:'All', attention:'Needs attention', review:'Review', off:'Power off' };
const icon = { offline:'lan-disconnect', stale:'clock-alert-outline', battery:'battery-alert', failed:'robot-dead', disabled:'robot-off-outline' };

function explain(g: Finding) {
  if (g.power) return 'The appliance reports power off. Some controls are unavailable until it turns on. Check again after powering up.';
  if (g.issues.some(i => i.kind === 'battery')) return 'A battery is at 20% or less or reports low. Check the battery and confirm the reading after charging or replacement.';
  if (g.issues.some(i => i.kind === 'stale')) return 'A room reading has no visible update for six hours. A steady reading can look stale. Check the sensor history and connectivity.';
  if (g.issues.some(i => i.kind === 'failed')) return 'The latest completed run on record failed. Open the trace and inspect the last action.';
  if (g.issues.some(i => i.kind === 'disabled')) return 'This automation is switched off. It may be intentional. Check the trigger and schedule before enabling it.';
  if (g.issues[0]?.id.startsWith('automation.')) return 'Home Assistant cannot load this automation. Check its configuration and linked devices.';
  if (g.integration) return 'The media integration is unavailable. Players can disconnect when idle. Check the source app and player connection before troubleshooting power.';
  if (g.working) return 'Other entities on this device still report a state. Check the affected controls before restarting the device.';
  return 'Check power and connectivity, then open the entity history to see when reporting stopped.';
}

function summary(g: Finding, now: number) {
  const offline = g.issues.filter(i => i.kind === 'offline');
  const first = g.issues.find(i => i.kind === 'battery' && i.value.endsWith('%')) ??
    g.issues.find(i => i.kind === 'battery') ?? g.issues[0]!;
  if (g.power) return ['power-plug-off', 'Power off', offline.length + ' unavailable'];
  if (first.kind === 'battery') return [icon.battery, 'Battery ' + first.value, g.issues.length > 1 ? '+' + (g.issues.length - 1) + ' more' : ''];
  const label = first.kind === 'offline' ? (g.working ? 'Partial' : g.integration ? 'Media link' : g.device ? 'Offline' : 'Unavailable') : first.value;
  return [icon[first.kind], label, age(first.since, now)];
}

export class HealthCard extends BaseCard<Config, Hass> {
  protected override get defaults() { return { path: '' }; }
  private request = new HistoryRequest();
  private history?: HistoryResult;
  private failures?: Map<string, number> | null;
  private revision = 0;
  private timer?: ReturnType<typeof setInterval>;
  private started = false;
  private filter: Category | 'all' = 'all';
  private expanded = new Set<string>();
  private rows: Finding[] = [];

  override start() {
    this.first();
    this.timer = setInterval(() => this.load(), 300000);
  }
  override stop() {
    clearInterval(this.timer);
    this.request.cancel();
    this.revision++;
    this.started = false;
  }
  override update(h: Hass | undefined) {
    super.update(h);
    this.first();
  }
  /** Asks for history and traces as soon as there is a connection. */
  private first() {
    if (this.isConnected && !this.started && this.hass?.callWS) {
      this.started = true;
      void this.load();
    }
  }
  private async load() {
    const h = this.hass;
    if (!h?.callWS) return;
    const revision = ++this.revision;
    // Never request unfiltered history. Powered-off controls need no outage estimate.
    const ids = findings(h, this.home).filter(g => !g.power).flatMap(g => g.issues.filter(i => i.kind === 'offline').map(i => i.id));
    this.request.cancel();
    if (ids.length) void this.request.load(h, ids, week, result => {
      this.history = result;
      this.redraw();
    }, { include_start_time_state:true, significant_changes_only:true });
    let traces: unknown;
    if (h.user?.is_admin !== false) {
      try { traces = await h.callWS({ type:'trace/list', domain:'automation' }); }
      catch { /* Non-admin accounts and older servers can lack trace access. */ }
    }
    if (revision !== this.revision) return;
    this.failures = failedRuns(traces);
    this.redraw();
  }

  override signature(h: Hass | undefined) {
    this.rows = h ? findings(h, this.home, this.history, this.failures) : [];
    return JSON.stringify([this.rows, Math.floor(Date.now()/60000), h?.user?.is_admin]);
  }
  override onAction(d: DOMStringMap) {
    if (d.a === 'expand' && d.key) {
      if (!this.expanded.delete(d.key)) this.expanded.add(d.key);
    } else if (d.a === 'filter') this.filter = d.filter as typeof this.filter;
    else {
      this.closest('dialog')?.close();
      if (d.a === 'info' && d.entity) openMoreInfo(this,d.entity);
      if (d.a === 'nav' && d.path) navigate(d.path);
      return;
    }
    this.redraw();
    const buttons = this.shadowRoot.querySelectorAll<HTMLButtonElement>('button');
    [...buttons].find(b => b.dataset.a === d.a && b.dataset.key === d.key && b.dataset.filter === d.filter)?.focus({preventScroll:true});
  }

  private detail(g: Finding, now: number) {
    const admin = this.hass?.user?.is_admin;
    const automation = g.issues.find(i => i.id.startsWith('automation.'));
    const trace = automation && this.hass?.states?.[automation.id]?.attributes?.id;
    const path = g.device ? '/config/devices/device/' + encodeURIComponent(g.device)
      : trace ? '/config/automation/trace/' + encodeURIComponent(String(trace)) : '';
    return `<div class="detail"><p>${explain(g)}</p>
      ${g.power ? `<button data-a="info" data-entity="${esc(g.power)}">Check appliance power ↗</button>` : ''}
      ${admin && path ? `<button data-a="nav" data-path="${esc(path)}">${g.device ? 'Open device' : 'View traces'} ↗</button>` : ''}
      ${g.issues.map(item => `<button data-a="info" data-entity="${esc(item.id)}"><span>${esc(item.name)}<small>${esc(item.id)}</small></span>
        <span>${esc(item.value)}${g.power || item.kind === 'battery' ? '' : ' · ' + age(item.since,now)} ↗</span></button>`).join('')}</div>`;
  }

  private row(g: Finding, now: number) {
    const [symbol,label,duration] = summary(g,now);
    const open = this.expanded.has(g.key);
    const area = [g.area, g.issues.length > 1 && !g.power ? g.issues.length + ' entities' : ''].filter(Boolean).join(' · ');
    return `<section class="${g.category}"><button class="row" data-a="expand" data-key="${esc(g.key)}" aria-expanded="${open}">
      <ha-icon icon="mdi:${symbol}"></ha-icon><span>${esc(g.name)}${area ? `<small>${esc(area)}</small>` : ''}</span>
      <span class="status">${esc(label)}<small>${esc(duration)}</small></span><ha-icon icon="mdi:chevron-${open ? 'up' : 'down'}"></ha-icon>
      </button>${open ? this.detail(g,now) : ''}</section>`;
  }

  override render() {
    const compact = !!this.config.path;
    const now = Date.now();
    const count = (k: string) => this.rows.filter(g => k === 'all' || g.category === k).length;
    const visible = compact ? this.rows.filter(g => !g.power).slice(0,4) :
      this.rows.filter(g => this.filter === 'all' || this.filter === g.category);
    const title = compact ? `<header><h2>Home health</h2><small>${count('attention')} need attention</small></header>` :
      `<header><h2><ha-icon icon="mdi:heart-pulse"></ha-icon>Home health</h2><span>Live status · 7-day history</span></header>
       <nav>${Object.entries(labels).map(([key,label]) => `<button data-a="filter" data-filter="${key}" aria-pressed="${this.filter === key}">${label} <b>${count(key)}</b></button>`).join('')}</nav>`;
    const footer = compact ? `<button class="link" data-a="nav" data-path="${esc(this.config.path)}">View all (${this.rows.length}) <ha-icon icon="mdi:arrow-right"></ha-icon></button>` :
      `<footer>Grouped by device. Tap a row for checks and entity history. Power-off groups are excluded from alerts.
        ${this.history?.err ? 'History unavailable. Times use current states.' : ''}
        ${this.failures === null ? 'Automation traces unavailable.' : this.failures ? 'Only the latest retained completed run per automation is checked.' : 'Checking automation traces…'}</footer>`;
    return `<main><article>${title}${visible.map(g => this.row(g,now)).join('') || '<p>No issues in this group.</p>'}${footer}</article></main>`;
  }

  static override styles = panelCss + `
    main{align-content:start}
    nav{grid-template-columns:repeat(4,minmax(0,1fr));margin:20px 0 10px}
    nav button{gap:6px;font-size:14px}
    nav b{font-size:13px;padding:3px 7px;background:#ffffff16;border-radius:12px}
    section{--tone:#a7d5ff;border-bottom:1px solid #ffffff17}
    .attention{--tone:#ffc487}
    .off{--tone:#adb7c9}
    .row{display:grid;grid-template-columns:26px minmax(0,1fr) auto 18px;width:100%;text-align:left;min-height:68px;padding:10px 4px;font-weight:500}
    .row ha-icon,.status{color:var(--tone);--mdc-icon-size:21px}
    .status{font-size:14px;text-align:right}
    small{display:block;margin-top:3px;font-weight:400;font-size:13px}
    .detail{background:#070e213d;padding:12px;border-radius:16px;margin-bottom:10px}
    .detail button,.link{color:#aadaff;min-height:44px;text-align:left;font-size:14px}
    .detail [data-entity]{width:100%;justify-content:space-between;border-top:1px solid #ffffff10}
    .detail span:last-child{font-size:12px;text-align:right;flex:none}
    span{overflow-wrap:anywhere}
    p,footer{color:#bfcae0;line-height:1.5;margin:10px 0;font-size:14px}
    footer{margin:18px 0 0}
    .link{margin-top:8px;width:100%}
    :host([embedded]) article{background:transparent;border:0;border-top:1px solid #ffffff24;border-radius:0;padding:14px}
    :host([embedded]) h2{font-size:17px}
    @container(max-width:610px){
      nav{grid-template-columns:repeat(2,minmax(0,1fr))}
      nav button{font-size:13px}
      .row{font-size:14px;gap:6px;grid-template-columns:20px minmax(0,1fr) auto 16px}
      .status,small{font-size:12px}
      .detail [data-entity]{flex-wrap:wrap;justify-content:start;gap:2px;padding:8px 0}
      .detail button{font-size:13px}
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap { 'home-health-card': HealthCard }
}
defineCard('home-health-card', HealthCard, {name:'Home health', description:'Device and automation diagnostics'});
