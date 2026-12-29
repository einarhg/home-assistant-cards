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
import { EDGE, FAINT, px, SKY, SOFT, TYPE, WARN } from '../../ui/styles.ts';
import { HealthWatch } from './watch.ts';

type Hass = HassRegistry & HassServices & HassStates & HassWebSocket & { user?: { is_admin?: boolean } };
const labels = { attention: 'Needs attention', review: 'Review', off: 'Powered off', ignored: 'Ignored' } as const satisfies Record<Category, Word>;
const icon = { offline:'lan-disconnect', stale:'clock-alert-outline', battery:'battery-alert', failed:'robot-dead', disabled:'robot-off-outline' };

const EXPLAINED: Partial<Record<Finding['issues'][number]['kind'], Word>> = {
  stale: 'A room reading has no visible update for six hours. A steady reading can look stale. Check the sensor history and connectivity.',
  failed: 'The latest completed run on record failed. Open the trace and inspect the last action.',
  disabled: 'This automation is switched off. It may be intentional. Check the trigger and schedule before enabling it.',
};

function explain(g: Finding) {
  if (g.power) return say('The appliance reports power off. Some controls are unavailable until it turns on. Check again after powering up.');
  const battery = g.issues.find(({ kind }) => kind === 'battery');
  if (battery) {
    return say('A battery is at {level}% or less or reports low. Check the battery and confirm the reading after charging or replacement.',
      { level: battery.level! });
  }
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

export class HealthCard extends BaseCard<object, Hass> {
  protected override get defaults() { return {}; }
  private watch = new HealthWatch(() => this.redraw(), { history: true });
  /** Prefer the selected group while it still has findings. */
  private filter: Category | undefined;
  private expanded = new Set<string>();
  private rows: Finding[] = [];
  private below = false;
  private undo: { ids: string[]; name: string } | undefined;
  private saving = false;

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
  private async ignore(key: string | undefined, ignored: boolean, undo = false) {
    const found = this.rows.find((g) => g.key === key);
    const previous = this.undo;
    if (this.saving || !this.hass?.user?.is_admin || (!found && !(undo && previous))) return;
    const name = found?.name ?? previous!.name;
    let ids: string[] = [];
    const trigger = this.shadowRoot.activeElement;
    this.saving = true;
    try {
      const warning = await homeStore.change((settings) => {
        const known = new Set(settings.home?.ignored_findings);
        if (undo) previous!.ids.forEach((id) => known.delete(id));
        else if (!found) return;
        else if (ignored) {
          ids = toIgnore(found).filter((id) => !known.has(id));
          ids.forEach((id) => known.add(id));
        }
        else for (const issue of found.issues) {
          known.delete(issueKey(issue));
          known.delete(issue.id);
        }
        settings.home = { ...settings.home, ignored_findings: [...known] };
      });
      this.undo = ids.length ? { ids, name } : undefined;
      this.toast(warning ?? say(ignored ? '{name} is ignored' : '{name} counts again', { name }));
    } catch (error) {
      this.toast(say('Not saved: {why}', { why: error instanceof Error ? error.message : say('Home Assistant refused') }));
    } finally {
      this.saving = false;
      this.redraw();
      const root = this.shadowRoot;
      if (trigger && !trigger.isConnected && !root.activeElement) {
        const next = root.querySelector<HTMLElement>('[data-a=undo]') ?? root.querySelector<HTMLElement>('[aria-pressed=true],.row,summary');
        next?.focus();
      }
    }
  }

  override onAction(d: DOMStringMap) {
    if (d.a === 'undo') return void this.ignore(undefined, false, true);
    if (d.a === 'ignore' || d.a === 'heed') return void this.ignore(d.key, d.a === 'ignore');
    if (d.a === 'expand' && d.key) {
      this.filter = this.shown;
      if (!this.expanded.delete(d.key)) this.expanded.add(d.key);
    } else if (d.a === 'filter') this.filter = d.filter as Category;
    else {
      this.closest('dialog')?.close();
      if (d.a === 'info' && d.entity) openMoreInfo(this,d.entity);
      if (d.a === 'nav' && d.path) navigate(d.path);
      return;
    }
    this.redraw();
    if (d.a === 'expand' && d.key && this.expanded.has(d.key)) {
      this.shadowRoot.querySelector(`[data-key="${CSS.escape(d.key)}"] + .detail .do`)?.scrollIntoView({ block: 'nearest' });
    }
  }

  private detail(g: Finding, now: number) {
    const admin = this.hass?.user?.is_admin;
    const automation = g.issues.find(i => i.id.startsWith('automation.'));
    const trace = automation && this.hass?.states?.[automation.id]?.attributes?.id;
    const path = g.device ? '/config/devices/device/' + encodeURIComponent(g.device)
      : trace ? '/config/automation/trace/' + encodeURIComponent(String(trace)) : '';
    const [act, word] = g.category === 'ignored' ? ['heed', say('Stop ignoring')] : ['ignore', say('Ignore')];
    const primary = g.issues.find((issue) => issue.kind === 'battery') ?? g.issues[0]!;
    const buttons = [
      html`<button class="btn" data-a="info" data-entity=${primary.id}>${say('View history')} ↗</button>`,
      g.power && html`<button class="btn quiet" data-a="info" data-entity=${g.power}>${say('Check appliance power')} ↗</button>`,
      admin && path && html`<button class="btn quiet" data-a="nav" data-path=${path}>${say(g.device ? 'Open device' : 'View traces')} ↗</button>`,
    ].filter(Boolean);
    const scope = admin && act === 'ignore'
      ? html`<p>${say('Ignore hides these problems for everyone in this home.')}</p>` : '';
    return html`<div class="detail"><p>${primary.kind === 'battery' ? say('Replace or charge the battery.') : explain(g)}</p>
      ${buttons.length ? html`<div class="do">${buttons}</div>` : ''}
      <details><summary>${say('Technical details')}</summary>
      ${primary.kind === 'battery' ? html`<p>${explain(g)}</p>` : ''}
      ${g.issues.map((item) => html`<button class="item" data-a="info" data-entity=${item.id}>
        <span>${item.name}<small>${item.id}</small></span>
        <span>${item.value}${g.power || item.kind === 'battery' ? '' : ` · ${age(item.since, now)}`} ↗</span></button>`)}</details>
      ${admin ? html`<div class="scope">${scope}<button class="btn" data-a=${act} data-key=${g.key}>${word}</button></div>` : ''}</div>`;
  }

  private row(g: Finding, now: number) {
    const [symbol, label, duration] = summary(g, now);
    const open = this.expanded.has(g.key);
    const area = [g.area, g.issues.length > 1 && !g.power ? sayCount(g.issues.length, '{n} entity|{n} entities') : ''].filter(Boolean).join(' · ');
    return html`<section class=${g.category}><button class="row" data-a="expand" data-key=${g.key} aria-expanded=${open}>
      <span class="orb">${haIcon(`mdi:${symbol}`)}</span><span class="name">${g.name}</span>
      <span class="status">${label}<small>${duration}</small></span>
      ${area ? html`<small class="area">${area}</small>` : ''}${haIcon(`mdi:chevron-${open ? 'up' : 'down'}`)}
      </button>${open ? this.detail(g, now) : ''}</section>`;
  }

  private count(category: Category) { return this.rows.filter((g) => g.category === category).length; }
  private get shown(): Category {
    if (this.filter && this.count(this.filter)) return this.filter;
    return this.rows[0]?.category ?? 'attention';
  }

  override render() {
    const { rows, shown, belowWarnings } = this;
    const now = Date.now(), embedded = this.hasAttribute('embedded');
    if (belowWarnings && !this.undo && rows.length === this.count('ignored')) return html``;
    const groups = Object.entries(labels).filter(([key]) => this.count(key as Category));
    const tabs = groups.map(([key, label]) => {
      const count = html`<b>${this.count(key as Category)}</b>`;
      return groups.length === 1 ? html`<h3 data-filter=${key}>${count} ${say(label)}</h3>`
        : html`<button data-a="filter" data-filter=${key} aria-pressed=${shown === key}>${count} ${say(label)}</button>`;
    });
    const { history, failures } = this.watch;
    const runs = say(failures === null ? 'Automation traces unavailable.'
      : failures ? 'Only the latest retained completed run per automation is checked.' : 'Checking automation traces…');
    const caption = history?.err ? '' : html`<small>${say('Live status · 7-day history')}</small>`;
    return html`<main><article>
      ${embedded && !belowWarnings ? caption : html`<header><h2>${haIcon('mdi:heart-pulse')}${say('Home health')}</h2>${caption}</header>`}
      ${this.undo && this.hass?.user?.is_admin ? html`<div class="do" role="status">${say('{name} is ignored', { name: this.undo.name })}
        <button class="btn" data-a="undo">${say('Undo')}</button></div>` : ''}
      ${history?.err ? html`<p>${say('History unavailable. Times use current states.')}</p>` : ''}
      ${failures ? '' : html`<p>${runs}</p>`}
      ${rows.length ? html`${groups.length === 1 ? tabs : html`<nav class="pick">${tabs}</nav>`}
        ${rows.filter((g) => shown === g.category).map((g) => this.row(g, now))}`
        : html`<div class="healthy">${haIcon('mdi:heart-outline')}${say('Nothing needs attention')}</div>`}
      <details><summary>${say('About these checks')}</summary><p>${say('Power-off groups are excluded from alerts.')}
        ${failures ? runs : ''}</p></details></article></main>`;
  }

  static override styles = panelCss + `
    main{align-content:start}
    .healthy{display:grid;justify-items:center;gap:10px;padding:12px;font-size:${TYPE.title}}
    .healthy ha-icon{color:${SKY};--mdc-icon-size:34px}
    article{max-width:680px}
    summary{cursor:pointer;min-height:48px;line-height:1.4;font-size:${TYPE.small};color:${SKY};display:flex;align-items:center}
    summary::after{content:'⌄';margin-left:auto}
    details[open]>summary::after{transform:rotate(180deg)}
    nav{margin:${px(16)} 0 ${px(6)}}
    .pick>button{min-width:0;white-space:normal;text-align:center;overflow-wrap:anywhere;font-size:${TYPE.small};padding:0 4px}
    .pick>button:first-child{flex-grow:1.45}
    nav b{font-size:${TYPE.words}}
    @container(width < 600px){.pick{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));border-radius:22px}
      .pick>button:first-child:nth-last-child(3){grid-column:1/-1}}
    section{--tone:${SKY};border-bottom:1px solid ${EDGE}}
    .attention{--tone:${WARN}}
    .off,.ignored{--tone:${FAINT}}
    section>.row{display:grid;grid-template-columns:${px(36)} minmax(0,1fr) minmax(0,auto) ${px(20)};align-items:center;
      grid-template-areas:"icon name state arrow" "icon meta state arrow";gap:0 ${px(12)};min-height:${px(68)};
      font-size:${TYPE.words};font-weight:550;line-height:1.4}
    .orb{grid-area:icon;display:grid;place-items:center;aspect-ratio:1;border-radius:50%;background:color-mix(in srgb,var(--tone) 13%,transparent)}
    .row>ha-icon{grid-area:arrow;color:${FAINT}}
    .name{grid-area:name;align-self:end}
    .name:nth-last-child(3){grid-row:1/3;align-self:center}
    .area{grid-area:meta;align-self:start;overflow-wrap:anywhere}
    .orb,.status{color:var(--tone);--mdc-icon-size:${px(20)}}
    .status{grid-area:state;text-align:right}
    small{display:block;margin-top:${px(2)};font-weight:400}
    .detail{padding:0 0 ${px(14)} ${px(48)}}
    .scope{display:flex;gap:${px(8)};align-items:center;flex-wrap:wrap;padding-top:${px(10)};border-top:1px solid ${EDGE}}
    .scope p{flex:1 1 160px;margin:0}
    .detail .btn{max-width:100%;overflow-wrap:anywhere}
    .detail>p:first-child{color:inherit;font-size:${TYPE.words}}
    .do{display:flex;align-items:center;flex-wrap:wrap;gap:${px(8)};margin-bottom:${px(8)}}
    .item{display:grid;grid-template-columns:minmax(0,1fr) auto;width:100%;align-items:center;min-height:${px(44)};border-top:1px solid ${EDGE};
      font-size:${TYPE.words};color:${SKY}}
    .item span:last-child{font-size:${TYPE.small};text-align:right}
    span{overflow-wrap:anywhere}
    p{color:${SOFT};line-height:1.5;margin:${px(10)} 0;font-size:${TYPE.small}}
    :host([embedded]) article{border-width:1px 0 0;border-radius:0;box-shadow:none;background:none;-webkit-backdrop-filter:none;backdrop-filter:none}
    @container(width < 480px){
      section>.row{grid-template-columns:36px minmax(0,1fr) 20px;grid-template-areas:"icon name arrow" "icon state arrow" "icon meta arrow"}
      .name:nth-last-child(3){grid-row:1}
      .status{text-align:left;font-size:${TYPE.small}}
      .status small{display:inline}.status small:not(:empty)::before{content:" · "}
      .detail{padding-left:0}
    }
    @container(min-width:640px){article,:host([embedded]) article{padding:${px(24)}}}
  `;
}
