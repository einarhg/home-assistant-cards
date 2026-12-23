// Heating by room, a page of its own: every room with a thermostat and its last 24 hours, and the room picked beside them.

import { readThermostat, targetEnds, targetText, ThermostatTargets } from '../../devices/climate/thermostat.ts';
import type { Target } from '../../devices/climate/thermostat.ts';
import { BaseCard } from '../../ui/base-card.ts';
import { numberOf, openMoreInfo } from '../../core/ha.ts';
import type { HassServices, HassStates } from '../../core/ha.ts';
import type { HassWebSocket } from '../../core/history.ts';
import type { Room } from '../../home/home.ts';
import { roomReadings } from '../../home/rooms.ts';
import { esc } from '../../core/text.ts';
import { panelCss } from '../../ui/panel.ts';
import { headerHeight } from '../../ui/styles.ts';
import { METRICS, chartCss, metricText, smallChart } from './chart.ts';
import type { Metric } from './chart.ts';
import { SensorDay, hourly } from './day.ts';
import { climateRoomCss, climateRoomHtml, climateSensors } from './room.ts';

type HeatedRoom = Room & { climate: string };
type Hass = HassStates & HassServices & HassWebSocket;

export class Heating extends BaseCard<object, Hass> {
  protected override get defaults() { return {}; }
  /** The rooms with a thermostat. */
  private rooms: HeatedRoom[] = [];
  private metric: Metric = 'temperature';
  private selected = 0;
  private targets = new ThermostatTargets(this);
  private day = new SensorDay(() => this.redraw());

  override reset() {
    this.rooms = this.home.rooms.filter((room): room is HeatedRoom => !!room.climate);
    this.selected = 0;
    this.metric = 'temperature';
    this.day.history = undefined;
  }
  override start() {
    this.day.connect(this.hass, climateSensors(this.rooms));
  }
  override stop(leaving: boolean) {
    if (leaving) this.targets.flush();
    else this.targets.cancel();
    this.day.close();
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
    if (a === 'room' || a === 'metric') return this.redraw();
    if (!room) return;
    if (a === 'details') openMoreInfo(this, room.climate);
    if (a === 'lower' || a === 'raise') this.targets.step(room.climate, a === 'raise' ? 1 : -1);
    if (a === 'mode') void this.call('climate', 'set_hvac_mode', { entity_id: room.climate, hvac_mode: v });
  }
  /** The reading now: from the room's sensor, else from its thermostat. */
  private now(r: HeatedRoom, m = this.metric) {
    return m === 'valve' ? numberOf(this.hass, r.valve) : roomReadings(this.hass, r)[m === 'temperature' ? 'temp' : m];
  }
  /** The day of a room, or why there is none. Home Assistant keeps the readings of sensors, not of a thermostat. */
  private trend(r: HeatedRoom, target: Target | null) {
    const { day: { history }, metric } = this;
    const id = r[metric];
    if (!id) return 'No sensor';
    if (!history) return 'Loading…';
    return history.err ? 'History unavailable' : smallChart(hourly(history, id), metric === 'temperature' ? targetEnds(target) : [], metric);
  }

  private row(r: HeatedRoom, i: number) {
    const { target } = readThermostat(this.hass, r.climate, this.home, this.targets.get(r.climate));
    return `<button class="room" data-a="room" data-v="${i}" aria-pressed="${i === this.selected}">
      <span>${esc(r.name)}<small>${target == null ? 'No target' : 'Target ' + targetText(target)}</small></span>
      <span class="plot">${this.trend(r, target)}</span><b>${metricText(this.metric, this.now(r))}</b></button>`;
  }

  override render() {
    const tabs = (Object.keys(METRICS) as Metric[]).filter((k) => k === 'temperature' || this.rooms.some((r) => r[k] || this.now(r, k) != null));
    if (!tabs.includes(this.metric)) this.metric = 'temperature';
    const { metric } = this;
    const room = this.rooms[this.selected];
    const about = metric === 'temperature' ? ' · Dashed line shows target' : metric === 'valve' ? ' · Each row scales to its peak' : '';
    const detail = room && climateRoomHtml(this.hass, this.home, room, {
      metric, history: this.day.history, pending: this.targets.get(room.climate),
      tap: (what, value) => `data-a="${what}"${value ? ` data-v="${esc(value)}"` : ''}`,
    });
    return `<main><article><header><h2><ha-icon icon="mdi:thermometer-lines"></ha-icon>Heating by room</h2><span>Last 24 hours</span></header>
      <nav>${tabs.map((k) => `<button data-a="metric" data-v="${k}" aria-pressed="${metric === k}">${METRICS[k]}</button>`).join('')}</nav>
      <div class="comparison"><div>${this.rooms.map((r, i) => this.row(r, i)).join('')}</div>
        ${detail ? `<section class="detail">${detail}</section>` : ''}</div>
      <footer><span>Hourly averages${about}</span></footer>
    </article></main>`;
  }
  static override styles = `${panelCss}${chartCss}${climateRoomCss}
    :host{height:calc(100dvh - ${headerHeight('56px')});overflow:auto;scrollbar-width:none}
    main{height:100%;min-height:0;display:flex;padding:clamp(12px,2.2vmin,20px)}
    article{margin:0;width:100%;flex:1;display:flex;flex-direction:column;padding:0;background:none;border:0;box-shadow:none}
    article>header{position:absolute;opacity:0;pointer-events:none}
    nav{margin:0 0 14px;max-width:560px;width:100%;grid-template-columns:repeat(auto-fit,minmax(26%,1fr))}
    footer{margin-top:10px}
    .comparison{flex:1;min-height:0;display:grid;gap:18px;grid-template-rows:minmax(0,1fr)}
    .comparison>div{display:grid;gap:10px;align-content:stretch;grid-auto-rows:minmax(74px,150px)}
    .room{display:grid;grid-template-columns:26% 1fr 18%;align-items:center;width:100%;padding:0 18px;
      text-align:left;overflow-wrap:anywhere;font-size:16px;background:#ffffff12;border:1px solid #ffffff1f;border-radius:20px}
    .room[aria-pressed=true]{background:#7dd3fc1f;border-color:#7dd3fc}
    .room small{display:block;margin-top:6px}
    .room b{font-size:20px;font-weight:500;text-align:right}
    .plot{color:#87cfff;font-size:12px;text-align:center}
    .plot svg{display:block;width:100%;height:58px}
    .detail{display:flex;flex-direction:column;min-width:0;padding:clamp(14px,2cqw,28px);border-radius:20px;
      background:#ffffff12;border:1px solid #ffffff1f}
    .cr-day{flex:1;min-height:200px}
    @container(min-width:820px){.comparison{grid-template-columns:minmax(320px,2fr) minmax(0,3fr)}}
    @container(max-width:819px){
      main{height:auto}
      .comparison{grid-template-rows:auto auto}
      .comparison>div{grid-auto-rows:72px;gap:8px}
      .detail{grid-row:1}
      .cr-day{flex:none}
    }
    @container(max-width:480px){.room{grid-template-columns:30% 1fr 21%;gap:6px}.plot svg{height:44px}}
    @container(max-width:365px){nav button{font-size:12px}}
  `;
}
