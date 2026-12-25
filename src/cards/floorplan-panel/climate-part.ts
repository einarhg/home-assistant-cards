// Climate: the plan shows how warm or humid the rooms are. A tap on a room opens it in the side panel, below the plan on a
// phone: its target, its day and its thermostat's modes. A room without readings that takes its colour from another opens
// that one. The panel's button for all rooms lays every room's day over the plan, and there how far their radiators are open.

import { navigate, openMoreInfo } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import { METRICS, readingAt } from '../../features/climate/chart.ts';
import type { Metric } from '../../features/climate/chart.ts';
import { ChartReader } from '../../features/climate/chart-reader.ts';
import { ClimateHistory, climateSensors, PERIODS } from '../../features/climate/history.ts';
import type { Period } from '../../features/climate/history.ts';
import { climateRoomHtml, chartOf, periodButtons } from '../../features/climate/room.ts';
import type { ClimateTap } from '../../features/climate/room.ts';
import { daysPicture, roomTileHtml, roomsWith } from '../../features/climate/rooms.ts';
import type { MapRoom, Room } from '../../home/home.ts';
import { Drawn } from '../../ui/drawn.ts';
import { haIcon } from '../../ui/icon.ts';
import type { HomeMap } from './card.ts';
import { colourSource } from './labels.ts';
import type { PlanView } from './labels.ts';
import { backToMap } from './overlay-part.ts';
import type { Overlay } from './overlay-part.ts';
import { RoomTiles } from './room-tiles.ts';

const isMeasured = ({ climate, temperature, humidity }: MapRoom) => !!(climate || temperature || humidity);

export class ClimatePart {
  card: HomeMap;
  private metric: Metric = 'temperature';
  private past = new ClimateHistory(() => this.card.redraw());
  private reader: ChartReader;
  private drawn = new Drawn();
  private tiles: RoomTiles;

  constructor(card: HomeMap) {
    this.card = card;
    this.tiles = new RoomTiles(card, { name: '.rd-n', value: '.rd-v', rest: 'small,.cr-day' });
    this.reader = new ChartReader(card.shadowRoot, (id, share) => {
      const room = card.home.rooms.find((one) => one.id === id);
      const chart = room && chartOf(card.hass, card.home, room, this.chartView(room));
      return !chart || typeof chart === 'string' ? '' : readingAt(chart, share, card.home);
    });
  }

  get open() {
    return this.card.tabs.tab === 'climate';
  }

  /** What the plan shows. How far the radiators are open is only in the graphs. */
  get view(): PlanView {
    return !this.open ? 'light' : this.metric === 'humidity' ? 'humidity' : 'temperature';
  }

  /** The room in the side panel: the one picked last on any tab, else the home's main one, if this floor has them. */
  get room(): MapRoom | undefined {
    if (!this.open) return undefined;
    const { floor, home, model, picked } = this.card;
    const rooms = floor.rooms.filter(isMeasured);
    const last = floor.rooms.find(({ id }) => id === picked);
    const id = last && !isMeasured(last) ? colourSource(model, last)?.id : picked;
    return rooms.find((room) => room.id === id) ?? rooms.find((room) => room.id === home.main?.id) ?? rooms.find(({ climate }) => climate) ?? rooms[0];
  }

  reset() {
    this.metric = 'temperature';
    this.past.forget();
  }

  close() {
    this.past.close();
  }

  /** A tap on a room of the plan. */
  pick(index: number) {
    const { card } = this;
    const room = card.floor.rooms[index];
    if (!room) return;
    const source = isMeasured(room) ? room : colourSource(card.model, room);
    if (!source || !isMeasured(source)) return card.toast(say('No sensor in the {room:lower}', { room: room.name }));
    card.picked = source.id;
    card.redraw();
  }

  action(what: string, value = '') {
    const { card, room } = this;
    switch (what) {
      case 'metric':
        this.metric = value as Metric;
        return card.redraw();
      case 'period': return this.past.show(value as Period);
      case 'room':
        card.picked = value;
        return card.redraw();
      case 'page': return card.home.pages.climate ? navigate(card.home.pages.climate) : undefined;
      default:
    }
    const id = room?.climate;
    if (!id) return;
    switch (what as ClimateTap) {
      case 'details': return void openMoreInfo(card, id);
      case 'lower': return card.targets.step(id, -1);
      case 'raise': return card.targets.step(id, 1);
      case 'mode': return void card.call('climate', 'set_hvac_mode', { entity_id: id, hvac_mode: value });
      default:
    }
  }

  /** What this part shows beyond the map's own entities. */
  signature() {
    const { card, card: { home }, room } = this;
    if (!room) return '';
    const valves = card.overlay.shown === this.overlay ? home.rooms.map(({ valve }) => valve) : [room.valve];
    return JSON.stringify([this.metric, this.past.period, room.id, card.sigOf(card.hass, valves)]);
  }

  draw() {
    const { card, room } = this;
    if (!this.open) return this.close();
    const { hass, home, shadowRoot: root } = card;
    this.past.connect(hass, home.rooms);
    if (!root.getElementById('climate-room')) {
      root.getElementById('rail')?.insertAdjacentHTML('beforeend', [
        `<div class="cm" id="climate-all"></div><div class="seg cm" id="climate-view" role="group" aria-label="${say('Colours on the map')}"></div>`,
        '<div class="card cm" id="climate-room"></div>',
      ].join(''));
    }
    const over = card.overlay.shown === this.overlay;
    this.put('climate-all', this.buttonsHtml(over));
    // Over the plan the graphs have the same choice, and more of it.
    this.put('climate-view', over ? '' : this.choicesHtml(['temperature', 'humidity']));
    this.put('climate-room', room ? climateRoomHtml(hass, home, room, {
      ...this.chartView(room), choose: !over,
      tap: (what, value) => `data-climate="${what}"${value ? ` data-v="${esc(value)}"` : ''}`,
    }) : say('No room on this floor has a sensor'));
  }

  private chartView({ climate }: Room) {
    return { metric: this.metric, past: this.past, pending: climate ? this.card.targets.get(climate) : null };
  }

  /** What the rooms can show of these, if that is more than one thing. */
  private choicesHtml(metrics: Metric[]) {
    const some = metrics.filter((metric) => roomsWith(this.card.home.rooms, metric).length);
    return some.length < 2 ? '' : some.map((metric) => {
      const on = metric === this.metric;
      return `<button class="${on ? 'on' : ''}" aria-pressed="${on}" data-climate="metric" data-v="${metric}">${say(METRICS[metric])}</button>`;
    }).join('');
  }

  /** All rooms, and the home's own page about the climate. */
  private buttonsHtml(over: boolean) {
    const { home } = this.card;
    const page = !home.pages.climate ? ''
      : `<button class="over-btn" data-climate="page" aria-label="${say('More about the climate')}">${haIcon('mdi:chart-line')}<b>${say('More')}</b></button>`;
    if (!climateSensors(home.rooms).length) return page;
    const [name, icon] = over ? [say('Back to the map'), 'floor-plan'] : [say('All rooms'), 'chart-box-outline'];
    return [
      `<button class="over-btn" data-overlay="climate" aria-expanded="${over}">${daysPicture(home, this.past.history) || haIcon('mdi:chart-line')}`,
      `<span><b>${name}</b><small>${say(PERIODS[this.past.period].last)}</small></span>${haIcon(`mdi:${icon}`)}</button>`, page,
    ].join('');
  }

  private put(id: string, html: string) {
    if (this.drawn.put(this.card.shadowRoot.getElementById(id), html)) this.reader.drawn();
  }

  /** Every room's day over the plan. */
  readonly overlay: Overlay = {
    name: 'over-climate',
    html: () => [
      `<div class="over-head"><div class="seg" id="climate-metric" role="group" aria-label="${say('Graphs')}"></div>`,
      `<div class="seg" id="climate-period" role="group" aria-label="${say('Period')}"></div>${backToMap()}</div>`,
      '<div class="tiles" id="climate-days"></div>',
    ].join(''),
    draw: () => {
      const { card: { hass, home }, metric, room } = this;
      this.put('climate-metric', this.choicesHtml(['temperature', 'humidity', 'valve']));
      this.put('climate-period', periodButtons(this.past.period, (period) => `data-climate="period" data-v="${period}"`));
      this.put('climate-days', this.tiles.arranged(roomsWith(home.rooms, metric)).map((one) => roomTileHtml(hass, home, one, {
        ...this.chartView(one), shown: one.id === room?.id, attrs: `data-climate="room" data-v="${esc(one.id)}"`,
      })).join(''));
    },
    move: (box, out) => this.tiles.move(box, new Map(Array.from(box.querySelectorAll<HTMLElement>('.rd'), (tile) => [tile.dataset.v!, tile])), out),
    closed: () => { if (this.metric === 'valve') this.metric = 'temperature'; },
  };
}
