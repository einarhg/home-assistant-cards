// Heating by room, a page of its own: every room with a thermostat and its last 24 hours, and the room picked beside them.

import { readThermostat, targetText, ThermostatTargets } from '../../devices/climate/thermostat.ts';
import { BaseCard } from '../../ui/base-card.ts';
import { openMoreInfo } from '../../core/ha.ts';
import type { HassServices, HassStates } from '../../core/ha.ts';
import type { HassWebSocket } from '../../core/history.ts';
import { say } from '../../core/say.ts';
import { durationText } from '../../core/time.ts';
import type { Room } from '../../home/home.ts';
import { html, nothing } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { panelCss } from '../../ui/panel.ts';
import { accented, EDGE, pageHeight, PANEL, SKY } from '../../ui/styles.ts';
import { METRICS, chartCss, metricText, partsOf, readingAt, smallChart } from './chart.ts';
import type { Metric } from './chart.ts';
import { ChartReader } from './chart-reader.ts';
import { ClimateHistory, PERIODS } from './history.ts';
import type { Period } from './history.ts';
import { chartOf, climateRoomCss, climateRoomHtml, periodButtons, readingOf } from './room.ts';

type HeatedRoom = Room & { climate: string };
type Hass = HassStates & HassServices & HassWebSocket;

export class Heating extends BaseCard<object, Hass> {
  protected override get defaults() { return {}; }
  /** The rooms with a thermostat. */
  private rooms: HeatedRoom[] = [];
  private metric: Metric = 'temperature';
  private selected = 0;
  private targets = new ThermostatTargets(this);
  private past = new ClimateHistory(() => this.redraw());
  private reader = new ChartReader(this.shadowRoot, (id, share) => {
    const room = this.rooms.find((one) => one.id === id);
    const chart = room && this.chartOf(room);
    return !chart || typeof chart === 'string' ? nothing : readingAt(chart, share, this.home);
  });

  override reset() {
    this.rooms = this.home.rooms.filter((room): room is HeatedRoom => !!room.climate);
    this.selected = 0;
    this.metric = 'temperature';
    this.past.forget();
  }
  override start() {
    this.past.connect(this.hass, this.rooms);
  }
  override stop(leaving: boolean) {
    if (leaving) this.targets.flush();
    else this.targets.cancel();
    this.past.close();
  }
  override update(h: Hass | undefined) {
    super.update(h);
    if (this.isConnected) this.start();
  }
  override signature(h: Hass | undefined) {
    return this.sigOf(h, this.rooms.flatMap(r => [r.climate, r.temperature, r.humidity, r.valve]));
  }
  override onAction({ a, v }: DOMStringMap) {
    const room = this.rooms[this.selected];
    if (a === 'room') {
      this.selected = Number(v);
      this.scrollTo({ top: 0, behavior: 'smooth' }); // on a phone the room is above the list
    }
    if (a === 'metric') this.metric = v as Metric;
    if (a === 'period') return this.past.show(v as Period);
    if (a === 'room' || a === 'metric') return this.redraw();
    if (!room) return;
    if (a === 'details') openMoreInfo(this, room.climate);
    if (a === 'lower' || a === 'raise') this.targets.step(room.climate, a === 'raise' ? 1 : -1);
    if (a === 'mode') void this.call('climate', 'set_hvac_mode', { entity_id: room.climate, hvac_mode: v });
  }
  private view(room: HeatedRoom) {
    return { metric: this.metric, past: this.past, pending: this.targets.get(room.climate) };
  }
  private chartOf(room: HeatedRoom) {
    return chartOf(this.hass, this.home, room, this.view(room));
  }
  private trend(room: HeatedRoom) {
    if (!room[this.metric]) return say('No sensor');
    const chart = this.chartOf(room);
    return typeof chart === 'string' ? chart : smallChart(chart, `day-${room.id}`, this.home);
  }

  private row(r: HeatedRoom, i: number) {
    const { target } = readThermostat(this.hass, r.climate, this.home, this.targets.get(r.climate));
    return html`<button class="room" data-a="room" data-v=${i} aria-pressed=${i === this.selected}>
      <span>${r.name}<small>${target == null ? say('No target') : say('Target {target}', { target: targetText(target) })}</small></span>
      <span class="plot">${this.trend(r)}</span><b>${metricText(this.metric, readingOf(this.hass, r, this.metric))}</b></button>`;
  }

  override afterRender() {
    this.reader.drawn();
  }

  override render() {
    const tabs = (Object.keys(METRICS) as Metric[]).filter((k) => k === 'temperature' || this.rooms.some((r) => r[k] || readingOf(this.hass, r, k) != null));
    if (!tabs.includes(this.metric)) this.metric = 'temperature';
    const { metric, past: { period } } = this;
    const room = this.rooms[this.selected];
    const about = [
      say('Averages of {time}', { time: durationText(PERIODS[period].length / partsOf(metric, period)) }),
      metric === 'temperature' ? say('Dashed line shows target') : metric === 'valve' ? say('Each row scales to its peak') : '',
    ].filter(Boolean).join(' · ');
    const detail = room && climateRoomHtml(this.hass, this.home, room, {
      ...this.view(room), choose: false,
      tap: (what, value) => ({ 'data-a': what, 'data-v': value }),
    });
    return html`<main><article>
      <header><h2>${haIcon('mdi:thermometer-lines')}${say('Heating by room')}</h2><span>${say(PERIODS[period].last)}</span></header>
      <div class="choices">
      <nav>${tabs.map((k) => html`<button data-a="metric" data-v=${k} aria-pressed=${metric === k}>${say(METRICS[k])}</button>`)}</nav>
      <nav aria-label=${say('Period')}>${periodButtons(period, (one) => ({ 'data-a': 'period', 'data-v': one }))}</nav></div>
      <div class="comparison"><div>${this.rooms.map((r, i) => this.row(r, i))}</div>
        ${detail ? html`<section class="detail">${detail}</section>` : ''}</div>
      <footer><span>${about}</span></footer>
    </article></main>`;
  }

  static override styles = `${panelCss}${chartCss}${climateRoomCss}
    :host{height:${pageHeight('100dvh', '56px')};overflow:auto;scrollbar-width:none}
    main{height:100%;min-height:0;display:flex;padding:clamp(12px,2.2vmin,20px)}
    article{margin:0;width:100%;flex:1;display:flex;flex-direction:column;padding:0;background:none;border:0;box-shadow:none}
    article>header{position:absolute;opacity:0;pointer-events:none}
    .choices{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;margin:0 0 14px}
    nav{flex:0 1 480px}
    nav+nav{flex:0 1 340px}
    footer{margin-top:10px}
    .comparison{flex:1;min-height:0;display:grid;gap:18px;grid-template-rows:minmax(0,1fr)}
    .comparison>div{display:grid;gap:10px;align-content:stretch;grid-auto-rows:minmax(74px,150px)}
    .room{display:grid;grid-template-columns:26% 1fr 18%;align-items:center;width:100%;padding:0 18px;
      text-align:left;overflow-wrap:anywhere;font-size:16px;background:${PANEL};border:1px solid ${EDGE};border-radius:16px}
    .room[aria-pressed=true]{background:${accented(12)};border-color:${SKY}}
    .room small{display:block;margin-top:6px}
    .room b{font-size:20px;font-weight:500;text-align:right}
    .plot{position:relative;font-size:12px;text-align:center}
    .plot svg{display:block;position:relative;width:100%;height:58px}
    .detail{display:flex;flex-direction:column;min-width:0;padding:clamp(14px,2cqw,28px);border-radius:20px;
      background:${PANEL};border:1px solid ${EDGE}}
    .cr-day{flex:1;min-height:200px}
    @container(min-width:820px){.comparison{grid-template-columns:minmax(320px,2fr) minmax(0,3fr)}}
    @container(max-width:819px){
      .choices nav{flex:1 0 auto}
      main{height:auto}
      .comparison{grid-template-rows:auto auto}
      .comparison>div{grid-auto-rows:minmax(72px,auto);gap:8px}
      .detail{grid-row:1}
      .cr-day{flex:none}
    }
    @container(max-width:480px){.room{grid-template-columns:30% 1fr auto;gap:6px;padding:6px 14px}.plot svg{height:44px}}
  `;
}
