import { BaseCard } from '../../ui/base-card.ts';
import { navigate, openMoreInfo } from '../../core/ha.ts';
import type { HassRegistry, HassServices, HassStates } from '../../core/ha.ts';
import { homeStore } from '../../home/store.ts';
import { age, issueKey, toIgnore } from './health.ts';
import type { Category, Finding } from './health.ts';
import type { HassWebSocket } from '../../core/history.ts';
import type { Word } from '../../core/languages.ts';
import { say, sayCount } from '../../core/say.ts';
import { html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { panelCss } from '../../ui/panel.ts';
import { HealthWatch } from './watch.ts';

type Hass = HassRegistry & HassServices & HassStates & HassWebSocket & { user?: { is_admin?: boolean } };
type Config = { path: string };
const labels = { attention: 'Needs attention', review: 'Review', off: 'Power off', ignored: 'Ignored' } as const satisfies Record<Category, Word>;
const icon = { offline:'lan-disconnect', stale:'clock-alert-outline', battery:'battery-alert', failed:'robot-dead', disabled:'robot-off-outline' };

const EXPLAINED: Partial<Record<Finding['issues'][number]['kind'], Word>> = {
  battery: 'A battery is at 20% or less or reports low. Check the battery and confirm the reading after charging or replacement.',
  stale: 'A room reading has no visible update for six hours. A steady reading can look stale. Check the sensor history and connectivity.',
  failed: 'The latest completed run on record failed. Open the trace and inspect the last action.',
  disabled: 'This automation is switched off. It may be intentional. Check the trigger and schedule before enabling it.',
};

function explain(g: Finding) {
  if (g.power) return say('The appliance reports power off. Some controls are unavailable until it turns on. Check again after powering up.');
  for (const [kind, text] of Object.entries(EXPLAINED)) if (g.issues.some((issue) => issue.kind === kind)) return say(text);
  if (g.issues[0]?.id.startsWith('automation.')) return say('Home Assistant cannot load this automation. Check its configuration and linked devices.');
  if (g.integration) {
    return [
      say('The media integration is unavailable. Players can disconnect when idle.'),
      say('Check the source app and player connection before troubleshooting power.'),
    ].join(' ');
  }
  if (g.working) return say('Other entities on this device still report a state. Check the affected controls before restarting the device.');
  return say('Check power and connectivity, then open the entity history to see when reporting stopped.');
}

function summary(g: Finding, now: number) {
  const offline = g.issues.filter(i => i.kind === 'offline');
  const first = g.issues.find(i => i.kind === 'battery' && i.value.endsWith('%')) ??
    g.issues.find(i => i.kind === 'battery') ?? g.issues[0]!;
  if (g.power) return ['power-plug-off', say('Power off'), say('{n} unavailable', { n: offline.length })];
  if (first.kind === 'battery') {
    return [icon.battery, say('Battery {level}', { level: first.value }), g.issues.length > 1 ? say('+{n} more', { n: g.issues.length - 1 }) : ''];
  }
  const label = first.kind === 'offline' ? say(g.working ? 'Partial' : g.integration ? 'Media link' : g.device ? 'Offline' : 'Unavailable') : first.value;
  return [icon[first.kind], label, age(first.since, now)];
}

export class HealthCard extends BaseCard<Config, Hass> {
  protected override get defaults() { return { path: '' }; }
  private watch = new HealthWatch(() => this.redraw(), { history: true });
  private filter: Category = 'attention';
  private expanded = new Set<string>();
  private rows: Finding[] = [];
  private below = false;

  /** Warnings are shown above it. Then it is there only when it has something to say, and nobody reads it as an all-clear. */
  get belowWarnings() { return this.below; }
  set belowWarnings(below: boolean) {
    if (below === this.below) return;
    this.below = below;
    if (this.isConnected) this.redraw();
  }

  override start() {
    this.watch.connect(this.hass, this.home);
  }
  override stop() {
    this.watch.close();
  }
  override update(h: Hass | undefined) {
    super.update(h);
    if (this.isConnected) this.start();
  }

  override signature(h: Hass | undefined) {
    this.rows = h ? this.watch.find(h, this.home) : [];
    return JSON.stringify([this.rows, Math.floor(Date.now()/60000), h?.user?.is_admin]);
  }
  /** Adds a finding to the ones the home leaves out, or takes it off that list. */
  private async ignore(key: string | undefined, ignored: boolean) {
    const found = this.rows.find((g) => g.key === key);
    if (!found) return;
    try {
      const warning = await homeStore.change((settings) => {
        const known = new Set(settings.home?.ignored_findings);
        if (ignored) toIgnore(found).forEach((id) => known.add(id));
        else for (const issue of found.issues) {
          known.delete(issueKey(issue));
          known.delete(issue.id);
        }
        settings.home = { ...settings.home, ignored_findings: [...known] };
      });
      this.toast(warning ?? say(ignored ? '{name} is ignored' : '{name} counts again', { name: found.name }));
    } catch (error) {
      this.toast(say('Not saved: {why}', { why: error instanceof Error ? error.message : say('Home Assistant refused') }));
    }
  }

  override onAction(d: DOMStringMap) {
    if (d.a === 'ignore' || d.a === 'heed') return void this.ignore(d.key, d.a === 'ignore');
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
  }

  private detail(g: Finding, now: number) {
    const admin = this.hass?.user?.is_admin;
    const automation = g.issues.find(i => i.id.startsWith('automation.'));
    const trace = automation && this.hass?.states?.[automation.id]?.attributes?.id;
    const path = g.device ? '/config/devices/device/' + encodeURIComponent(g.device)
      : trace ? '/config/automation/trace/' + encodeURIComponent(String(trace)) : '';
    const [act, word] = g.category === 'ignored' ? ['heed', say('Stop ignoring')] : ['ignore', say('Ignore')];
    const buttons = [
      g.power && html`<button data-a="info" data-entity=${g.power}>${say('Check appliance power')} ↗</button>`,
      admin && path && html`<button data-a="nav" data-path=${path}>${say(g.device ? 'Open device' : 'View traces')} ↗</button>`,
      admin && !this.config.path && html`<button data-a=${act} data-key=${g.key}>${word}</button>`,
    ].filter(Boolean);
    const scope = admin && !this.config.path && act === 'ignore'
      ? html`<p>${say('Ignore hides the problems listed here. Other kinds of problems will still appear.')}</p>` : '';
    return html`<div class="detail"><p>${explain(g)}</p>${scope}${buttons.length ? html`<div class="do">${buttons}</div>` : ''}
      ${g.issues.map((item) => html`<button class="item" data-a="info" data-entity=${item.id}>
        <span>${item.name}<small>${item.id}</small></span>
        <span>${item.value}${g.power || item.kind === 'battery' ? '' : ` · ${age(item.since, now)}`} ↗</span></button>`)}</div>`;
  }

  private row(g: Finding, now: number) {
    const [symbol, label, duration] = summary(g, now);
    const open = this.expanded.has(g.key);
    const area = [g.area, g.issues.length > 1 && !g.power ? sayCount(g.issues.length, '{n} entity|{n} entities') : ''].filter(Boolean).join(' · ');
    return html`<section class=${g.category}><button class="row" data-a="expand" data-key=${g.key} aria-expanded=${open}>
      ${haIcon(`mdi:${symbol}`)}<span>${g.name}${area ? html`<small>${area}</small>` : ''}</span>
      <span class="status">${label}<small>${duration}</small></span>${haIcon(`mdi:chevron-${open ? 'up' : 'down'}`)}
      </button>${open ? this.detail(g, now) : ''}</section>`;
  }

  override render() {
    const { rows, filter, config: { path } } = this;
    const now = Date.now();
    const count = (category: string) => rows.filter((g) => g.category === category).length;
    if (path) { // the short one, for a dashboard and below the warnings
      const known = rows.length - count('ignored');
      if (this.belowWarnings && !known) return html``;
      const all = say('View all ({n})', { n: known });
      const first = rows.filter((g) => !g.power && g.category !== 'ignored').slice(0, 4);
      const under = (category: Category) => {
        const some = first.filter((g) => g.category === category);
        return some.length ? html`<h3>${say(labels[category])}</h3>${this.list(some, now)}` : '';
      };
      return html`<main><article><header><h2>${say('Home health')}</h2><small>${
        count('attention') ? say('{n} need attention', { n: count('attention') }) : say('No urgent maintenance')}</small></header>
        ${first.length ? [under('attention'), under('review')] : this.list(first, now)}
        <button class="link" data-a="nav" data-path=${path}>${all} ${haIcon('mdi:arrow-right')}</button>
        </article></main>`;
    }
    const tabs = Object.entries(labels).filter(([key]) => key !== 'ignored' || count(key)).map(([key, label]) =>
      html`<button data-a="filter" data-filter=${key} aria-pressed=${filter === key}>${say(label)} <b>${count(key)}</b></button>`);
    const { history, failures } = this.watch;
    const runs = say(failures === null ? 'Automation traces unavailable.'
      : failures ? 'Only the latest retained completed run per automation is checked.' : 'Checking automation traces…');
    return html`<main><article>
      <header><h2>${haIcon('mdi:heart-pulse')}${say('Home health')}</h2><span>${say('Live status · 7-day history')}</span></header>
      <nav>${tabs}</nav>
      ${this.list(rows.filter((g) => filter === g.category), now)}
      <footer>${say('Grouped by device. Tap a row for checks and entity history. Power-off groups are excluded from alerts.')}
        ${history?.err ? say('History unavailable. Times use current states.') : ''}
        ${runs}</footer></article></main>`;
  }

  private list(rows: Finding[], now: number) {
    return rows.length ? rows.map((g) => this.row(g, now)) : html`<p>${say('No issues in this group.')}</p>`;
  }

  static override styles = panelCss + `
    main{align-content:start}
    nav{margin:20px 0 10px}
    nav button{gap:6px;font-size:14px}
    nav b{font-size:13px;padding:3px 7px;background:#ffffff16;border-radius:12px}
    section{--tone:#a7d5ff;border-bottom:1px solid #ffffff17}
    .attention{--tone:#ffc487}
    .off{--tone:#adb7c9}
    .row{display:grid;grid-template-columns:26px minmax(0,1fr) auto 18px;width:100%;text-align:left;min-height:68px;padding:10px 4px;font-weight:500}
    .row ha-icon,.status{color:var(--tone);--mdc-icon-size:21px}
    .status{font-size:14px;text-align:right}
    small{display:block;margin-top:3px;font-weight:400;font-size:13px}
    h3{margin:14px 0 0;font-size:14px;font-weight:600;color:#b4c1da}
    .detail{background:#070e213d;padding:12px;border-radius:16px;margin-bottom:10px}
    .detail button,.link{color:#aadaff;min-height:44px;text-align:left;font-size:14px}
    .do{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
    .do button{padding:0 16px;border-radius:22px;background:#ffffff14}
    .item{display:grid;grid-template-columns:minmax(0,1fr) auto;width:100%;padding:6px 0;border-top:1px solid #ffffff10}
    .item span:last-child{font-size:12px;text-align:right}
    span{overflow-wrap:anywhere}
    p,footer{color:#bfcae0;line-height:1.5;margin:10px 0;font-size:14px}
    footer{margin:18px 0 0}
    .link{margin-top:8px;width:100%}
    :host([embedded]) article{background:transparent;border:0;border-top:1px solid #ffffff24;border-radius:0;padding:14px}
    :host([embedded]) h2{font-size:17px}
    @container(max-width:610px){
      nav button{font-size:13px}
      .row{font-size:14px;gap:6px;grid-template-columns:20px minmax(0,1fr) auto 16px}
      .status,small{font-size:12px}
      .detail button{font-size:13px}
    }
  `;
}
