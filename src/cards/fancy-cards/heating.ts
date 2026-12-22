import { ThermostatTargets } from '../../shared/dial.ts';
import { BaseCard } from '../../shared/base-card.ts';
import { attrOf, numberOf, openMoreInfo } from '../../shared/ha.ts';
import type { HassServices, HassStates } from '../../shared/ha.ts';
import { HistoryRequest } from '../../shared/history.ts';
import type { HassWebSocket, HistoryResult } from '../../shared/history.ts';
import { ROOMS } from '../../shared/house.ts';
import { oneDecimal } from '../../shared/num.ts';
import { esc } from '../../shared/text.ts';
import { panelCss } from '../../shared/panel.ts';
import { framedCss, headerHeight } from '../../shared/styles.ts';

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

/** One rule per line, each only for the card as a page of its own or a tab, not in a popup. */
const page = (rules: string) => rules.trim().split('\n').map((rule) => `:host(:not([embedded])) ${rule.trim()}`.replace(' {', '{')).join('\n');

class Heating extends BaseCard<HeatingConfig, Home> {
  protected override get defaults(): HeatingConfig {
    return { rooms: ROOMS.flatMap(r => r.climate ? [{ ...r, climate: r.climate }] : []) };
  }
  metric: Metric = 'temp';
  selected = 0;
  /** The hour picked on the chart's slider, 0 (24 hours ago) to 22; null at its right end, for now. */
  private picked: number | null = null;
  private sliding = false;
  targets = new ThermostatTargets(this);
  request = new HistoryRequest();
  history?: HistoryResult;
  timer?: ReturnType<typeof setInterval>;
  override setConfig(config?: Partial<HeatingConfig> | null) {
    this.request.cancel();
    this.targets.cancel();
    this.picked = null;
    this.sliding = false;
    this.selected = 0;
    this.metric = 'temp';
    delete this.history;
    super.setConfig(config);
  }
  connectedCallback() {
    this.timer = setInterval(() => this.load(), 300000);
    this.load();
  }
  disconnectedCallback() {
    this.targets.flush();
    this.sliding = false;
    clearInterval(this.timer);
    this.request.cancel();
  }
  /** Opens the room with this thermostat. */
  showRoom(climate: string) {
    const index = this.config.rooms.findIndex((room) => room.climate === climate);
    if (index < 0) return;
    this.selected = index;
    this.picked = null;
    this.redraw();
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
  /** The slider keeps its element while a finger is on it. */
  override shouldUpdate() {
    return !this.sliding;
  }
  override signature(h: Home | undefined) {
    return this.sigOf(h, this.config.rooms.flatMap(r => [r.climate, r.temp, r.humidity, r.valve]));
  }
  override onAction(data: DOMStringMap) {
    const room = this.config.rooms[this.selected];
    if (data.a === 'room' && data.entity) {
      if (this.hasAttribute('embedded') || room?.climate === data.entity) openMoreInfo(this, data.entity);
      else {
        this.selected = Number(data.index);
        this.picked = null;
        this.redraw();
        this.scrollTo({ top: 0, behavior: 'smooth' }); // on a phone the room is above the list
        this.dispatchEvent(new CustomEvent('room-picked', { detail: data.entity }));
      }
    }
    if (room && data.a === 'target') this.targets.step(room.climate, Number(data.step));
    if (data.a === 'metric') {
      this.metric = data.metric as Metric;
      this.picked = null;
      this.redraw();
    }
  }
  /** The big number and what it is: the reading now, or the average of the hour picked on the chart. */
  private reading(r: Room, values: (number | null)[]) {
    const m = this.metric;
    const format = (v?: number | null) => v == null ? '—' : m === 'temp' ? oneDecimal(v) + '°' : Math.round(v) + '%';
    if (this.picked == null || !this.history || !values.length) return [format(numberOf(this.hass, r[m])), metrics[m] + ' now'] as const;
    const time = new Date(this.history.start + this.picked * hour).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
    return [format(values[this.picked]), time + ' · Hourly average'] as const;
  }
  private detail(r: Room) {
    const m = this.metric;
    const target = this.targets.get(r.climate) ?? attrOf(this.hass, r.climate, 'temperature');
    const set = typeof target === 'number' ? target : null;
    const history = this.history;
    const values = history && !history.err && r[m] ? hourly(history, r[m]) : [];
    const numbers = values.filter((v): v is number => v != null);
    const format = (v: number) => m === 'temp' ? oneDecimal(v) + '°' : Math.round(v) + '%';
    const [value, label] = this.reading(r, numbers.length ? values : []);
    return `<section class="detail">
      <header><h2>${esc(r.name)}</h2>${set == null ? '' : `<div class="target"><button data-a="target" data-step="-1" aria-label="Lower target">−</button>Target ${set}°<button data-a="target" data-step="1" aria-label="Raise target">+</button></div>`}</header>
      <div class="reading"><strong>${value}</strong><span>${label}</span></div>
      ${numbers.length ? `<div class="chart">${plot(values, m === 'temp' ? set : null, m === 'valve')}
        <input type="range" min="0" max="23" value="${this.picked ?? 23}" aria-label="Inspect hourly averages"></div>
        <footer><span>24 hours ago</span><span>Low ${format(Math.min(...numbers))} · High ${format(Math.max(...numbers))}</span><span>Now</span></footer>` : `<small>${history ? 'No history available' : 'Loading…'}</small>`}
    </section>`;
  }

  override afterRender() {
    const root = this.shadowRoot;
    const slider = root.querySelector<HTMLInputElement>('.chart input');
    const room = this.config.rooms[this.selected];
    const history = this.history;
    const id = room?.[this.metric];
    if (!slider || !history || !id) return;
    const values = hourly(history, id);
    const describe = () => {
      const [value, label] = this.reading(room, values);
      root.querySelector('.reading strong')!.textContent = value;
      root.querySelector('.reading span')!.textContent = label;
      slider.setAttribute('aria-valuetext', `${value} ${label}`);
    };
    if (this.picked != null) describe();
    slider.addEventListener('input', () => {
      this.picked = slider.valueAsNumber < 23 ? slider.valueAsNumber : null;
      describe();
    });
    slider.addEventListener('pointerdown', () => { this.sliding = true; });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) slider.addEventListener(type, () => {
      this.sliding = false;
      // Catch up with updates that came meanwhile, once the browser is done with the slider.
      setTimeout(() => { if (this._sig === null && this.isConnected) this.redraw(); });
    });
  }

  override render() {
    const history = this.history;
    const tabs = (Object.keys(metrics) as Metric[]).filter(k => this.config.rooms.some(r => r[k]));
    if (!tabs.includes(this.metric) && tabs.length) this.metric = tabs[0]!;
    const m = this.metric;
    const compact = this.hasAttribute('embedded');
    const room = this.config.rooms[this.selected];
    return `<main><article><header><h2><ha-icon icon="mdi:thermometer-lines"></ha-icon>Heating by room</h2><span>Last 24 hours</span></header>
      <nav>${tabs.map(k => `<button data-a="metric" data-metric="${k}" aria-pressed="${m===k}">${metrics[k]}</button>`).join('')}</nav>
      <div class="comparison"><div>${this.config.rooms.map((r,i) => {
        const value = numberOf(this.hass, r[m]);
        const target = this.targets.get(r.climate) ?? attrOf(this.hass, r.climate, 'temperature');
        const set = typeof target === 'number' ? target : null;
        const trend = !history ? 'Loading…' : history.err || !r[m] ? 'History unavailable' :
          plot(hourly(history, r[m]), m === 'temp' ? set : null, m === 'valve');
        return `<button class="room" data-a="room" data-index="${i}" data-selected="${!compact && i === this.selected}" data-entity="${esc(r.climate)}">
          <span>${esc(r.name)}<small>${set == null ? 'No target' : 'Target ' + set + '°'}</small></span>
          <span class="plot">${trend}</span><b>${value == null ? '—' : m === 'temp' ? oneDecimal(value)+'°' : Math.round(value)+'%'}</b>
          <ha-icon icon="mdi:chevron-right"></ha-icon></button>`;
      }).join('')}</div>${!compact && room ? this.detail(room) : ''}</div>
      <footer><span>Hourly averages${m === 'temp' ? ' · Dashed line shows target' : m === 'valve' ? ' · Each row scales to its peak' : ''}</span><span>${compact || this.config.rooms.length < 2 ? 'Tap a room for its thermostat' : 'Tap the selected room to open its thermostat'}</span></footer>
    </article></main>`;
  }
  static override styles = panelCss + `
    .comparison{display:grid;gap:18px}
    .room[data-selected=true]{background:#7dd3fc1a;border-radius:16px;box-shadow:inset 3px 0 #7dd3fc}
    .comparison .room{padding-inline:10px;overflow-wrap:anywhere;font-size:16px}
    .comparison .room b{font-size:20px}
    .detail{padding:clamp(14px,2cqw,28px);border-radius:20px;background:#081429a6;align-self:start;min-width:0}
    .target,.reading{display:flex;align-items:center;gap:12px}
    .target button{border-radius:50%;width:44px;height:44px;background:#ffffff17;font-size:25px}
    .reading{margin:22px 0;color:#bdcde2;font-size:14px}
    .reading strong{font-size:42px;color:#fff;font-weight:400}
    .chart{position:relative;background:repeating-linear-gradient(#b1d7ff18 0 1px,transparent 1px 25%);color:#7dd3fc}
    .chart svg{height:clamp(130px,19cqw,250px)}
    .chart path{vector-effect:non-scaling-stroke}
    .chart input{margin:0;width:100%;height:44px;accent-color:#7dd3fc;cursor:ew-resize}
    @container(min-width:820px){.comparison:has(.detail){grid-template-columns:minmax(320px,2fr) minmax(0,3fr)}}
    @container(max-width:819px){.detail{grid-row:1}}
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
    ${page(`
      {height:calc(100dvh - ${headerHeight('56px')});overflow:auto;scrollbar-width:none}
      main{height:100%;min-height:0;display:flex;padding:clamp(12px,2.2vmin,20px)}
      article{margin:0;width:100%;flex:1;display:flex;flex-direction:column;padding:0;background:none;border:0;box-shadow:none}
      article>header{position:absolute;opacity:0;pointer-events:none}
      nav{margin:0 0 14px;max-width:560px;width:100%}
      article>footer{margin-top:10px}
      .comparison{flex:1;min-height:0;grid-template-rows:minmax(0,1fr)}
      .comparison>div{display:grid;gap:10px;align-content:stretch;grid-auto-rows:minmax(74px,150px)}
      .comparison .room{background:#ffffff12;border:1px solid #ffffff1f;border-radius:20px;padding:0 18px;align-items:center}
      .room[data-selected=true]{background:#7dd3fc1f;border-color:#7dd3fc;box-shadow:none}
      .detail{align-self:stretch;display:flex;flex-direction:column;background:#ffffff12;border:1px solid #ffffff1f}
      .chart{flex:1;min-height:150px;display:flex;flex-direction:column}
      .chart svg{flex:1;height:auto;min-height:0}`)}
    @container(max-width:819px){${page(`
      main{height:auto}
      .comparison{grid-template-rows:auto auto}
      .comparison>div{grid-auto-rows:72px;gap:8px}
      .chart{flex:none;height:220px}`)}}
    .chart circle{display:none}.chart path{stroke-linecap:round;stroke-width:3}
    ${framedCss}
    :host([framed]) main{padding:0;background:none}
  `;
}

export const heating = ['heating-history-card', Heating, { name: 'Heating by room' }] as const;
