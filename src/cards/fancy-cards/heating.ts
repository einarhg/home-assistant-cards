import { BaseCard } from '../../shared/base-card.ts';
import { attrOf, numberOf, openMoreInfo } from '../../shared/ha.ts';
import type { HassServices, HassStates } from '../../shared/ha.ts';
import { HistoryRequest } from '../../shared/history.ts';
import type { HassWebSocket, HistoryResult } from '../../shared/history.ts';
import { ROOMS } from '../../shared/house.ts';
import { oneDecimal } from '../../shared/num.ts';
import { esc } from '../../shared/text.ts';
import { panelCss } from '../../shared/panel.ts';

const hour = 3600000;
const metrics = { temp: 'Temperature', valve: 'Valve opening', humidity: 'Humidity' };
type Metric = keyof typeof metrics;
type Room = { name: string; climate: string; temp?: string; humidity?: string; valve?: string };
export type HeatingConfig = { rooms: Room[] };
declare global {
  interface HTMLElementTagNameMap {
    'heating-history-card': Heating;
  }
}
type Home = HassStates & HassServices & HassWebSocket;

// HA records changes, not evenly spaced samples. Weight each reading by time
// and leave a gap when the recorder has no usable readings for an hour.
export function hourly(history: HistoryResult, id: string) {
  const bins = Array.from({ length: 24 }, () => ({ total: 0, duration: 0 }));
  const samples = (history.r[id] ?? []).map(p => ({
    t: p.lu != null ? p.lu * 1000 : Date.parse(p.last_updated ?? p.last_changed ?? ''),
    v: parseFloat(p.s ?? p.state ?? ''),
  })).filter(p => Number.isFinite(p.t));
  samples.forEach(({ t, v }, i) => {
    if (!Number.isFinite(v)) return;
    const end = Math.min(history.end, samples[i + 1]?.t ?? history.end);
    for (let j = Math.max(0, Math.floor((t - history.start) / hour)); j < bins.length; j++) {
      const start = history.start + j * hour;
      if (start >= end) break;
      const duration = Math.min(end, start + hour) - Math.max(t, start);
      if (duration <= 0) continue;
      bins[j]!.total += duration * v;
      bins[j]!.duration += duration;
    }
  });
  return bins.map(b => b.duration ? b.total / b.duration : null);
}

function plot(values: (number | null)[], target: number | null, valve: boolean) {
  const nums = [...values, target].filter((v): v is number => v != null);
  if (!values.some(v => v != null)) return '<small>No history</small>';
  const lo = valve ? 0 : Math.min(...nums) - .25;
  const hi = valve ? Math.max(10, Math.ceil(Math.max(...nums) / 10) * 10) : Math.max(...nums) + .25;
  const y = (v: number) => 54 - 50 * (v - lo) / (hi - lo);
  const marks = values.map((v, i) => {
    if (v == null) return '';
    const x = 6 + i * 12;
    if (valve) return `<rect x="${x - 4}" y="${y(v)}" width="8" height="${Math.max(1,55-y(v))}" fill="#ffbb7c" rx="2"/>`;
    const prev = values[i-1];
    return `${prev == null ? '' : `<path d="M${x-12} ${y(prev)}L${x} ${y(v)}" stroke="currentColor" stroke-width="2.6"/>`}<circle cx="${x}" cy="${y(v)}" r="1.7" fill="currentColor"/>`;
  }).join('');
  return `<svg viewBox="0 0 288 60" preserveAspectRatio="none" aria-hidden="true">
    ${target == null ? '' : `<path d="M0 ${y(target)}h288" stroke="#c4d0e6" stroke-dasharray="4 4"/>`}${marks}</svg>`;
}

class Heating extends BaseCard<HeatingConfig, Home> {
  protected override get defaults(): HeatingConfig {
    return { rooms: ROOMS.flatMap(r => r.climate ? [{ ...r, climate: r.climate }] : []) };
  }
  metric: Metric = 'temp';
  request = new HistoryRequest();
  history?: HistoryResult;
  timer?: ReturnType<typeof setInterval>;
  override setConfig(config?: Partial<HeatingConfig> | null) {
    this.request.cancel();
    delete this.history;
    super.setConfig(config);
  }
  connectedCallback() {
    this.timer = setInterval(() => this.load(), 300000);
    this.load();
  }
  disconnectedCallback() {
    clearInterval(this.timer);
    this.request.cancel();
  }
  load() {
    if (!this.isConnected || !this.hass?.callWS) return;
    const ids = this.config.rooms.flatMap(r => [r.temp, r.humidity, r.valve].filter((s): s is string => !!s));
    if (ids.length) void this.request.load(this.hass, ids, 24 * hour, result => {
      this.history = result;
      this.redraw();
    }, { include_start_time_state: true });
  }
  override update(h: Home | undefined) {
    const initial = this._sig == null && !this.history;
    super.update(h);
    if (initial) this.load();
  }
  override signature(h: Home | undefined) {
    return this.sigOf(h, this.config.rooms.flatMap(r => [r.climate, r.temp, r.humidity, r.valve]));
  }
  override onAction(data: DOMStringMap) {
    if (data.a === 'room' && data.entity) openMoreInfo(this, data.entity);
    if (data.a === 'metric') {
      this.metric = data.metric as Metric;
      this.redraw();
    }
  }
  override render() {
    const m = this.metric;
    const history = this.history;
    const tabs = (Object.keys(metrics) as Metric[]).filter(k => this.config.rooms.some(r => r[k]));
    return `<main><article><header><h2><ha-icon icon="mdi:thermometer-lines"></ha-icon>Heating by room</h2><span>Last 24 hours</span></header>
      <nav>${tabs.map(k => `<button data-a="metric" data-metric="${k}" aria-pressed="${m===k}">${metrics[k]}</button>`).join('')}</nav>
      ${this.config.rooms.map(r => {
        const value = numberOf(this.hass, r[m]);
        const target = attrOf(this.hass, r.climate, 'temperature');
        const set = typeof target === 'number' ? target : null;
        const trend = !history ? 'Loading…' : history.err || !r[m] ? 'History unavailable' :
          plot(hourly(history, r[m]), m === 'temp' ? set : null, m === 'valve');
        return `<button class="room" data-a="room" data-entity="${esc(r.climate)}">
          <span>${esc(r.name)}<small>${set == null ? 'No target' : 'Target ' + set + '°'}</small></span>
          <span class="plot">${trend}</span><b>${value == null ? '—' : m === 'temp' ? oneDecimal(value)+'°' : Math.round(value)+'%'}</b>
          <ha-icon icon="mdi:chevron-right"></ha-icon></button>`;
      }).join('')}
      <footer><span>Hourly averages${m === 'temp' ? ' · Dashed line shows target' : m === 'valve' ? ' · Each row scales to its peak' : ''}</span><span>Tap a room for its thermostat</span></footer>
    </article></main>`;
  }
  static override styles = panelCss + `
    nav{margin:22px 0 10px;grid-template-columns:repeat(auto-fit,minmax(26%,1fr))}
    .room{width:100%;display:grid;grid-template-columns:26% 1fr 18% 18px;text-align:left;padding:19px 0;border-bottom:1px solid #ffffff17;font-size:clamp(14px,2.6cqw,21px)}
    .room small{display:block;margin-top:6px}
    .plot{color:#87cfff;font-size:12px;text-align:center}
    svg{display:block;width:100%;height:58px}
    b{font-size:clamp(17px,4cqw,30px);font-weight:500;text-align:right}
    .room ha-icon{color:#a2b1cc;--mdc-icon-size:18px}
    footer{margin-top:18px}
    :host([embedded]) .room{padding:12px 0}
    :host([embedded]) nav{margin:14px 0 4px}
    @container(max-width:480px){.room{grid-template-columns:30% 1fr 21%;gap:6px}.room ha-icon{display:none}svg{height:44px}}
    @container(max-width:365px){nav button{font-size:12px}}
  `;
}

export const heating = ['heating-history-card', Heating, { name: 'Heating by room' }] as const;
