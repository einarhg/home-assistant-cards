// Climate: the plan shows how warm or humid the rooms are. A tap on a room opens it in the side panel, below the plan on a
// phone: its target, its day and its thermostat's modes. A room without readings that takes its colour from another opens
// that one. The panel's button for all rooms lays every room's day over the plan, and there how far their radiators are open.
// A tap on one of them gives it most of the place, with the others small below it.

import { openMoreInfo } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { modeCall } from '../../devices/climate/thermostat.ts';
import { METRICS, readingAt } from '../../features/climate/chart.ts';
import type { Metric } from '../../features/climate/chart.ts';
import { ChartReader } from '../../features/climate/chart-reader.ts';
import { ClimateHistory, climateSensors, PERIODS } from '../../features/climate/history.ts';
import type { Period } from '../../features/climate/history.ts';
import { climateRoomHtml, chartOf, periodButtons } from '../../features/climate/room.ts';
import type { ClimateTap } from '../../features/climate/room.ts';
import { daysPicture, roomLargeHtml, roomSmallHtml, roomTileHtml, roomsWith } from '../../features/climate/rooms.ts';
import type { MapRoom, Room } from '../../home/home.ts';
import { html, nothing } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import type { HomeMap } from './card.ts';
import { colourSource } from './labels.ts';
import type { PlanView } from './labels.ts';
import { backToMap } from './overlay-part.ts';
import type { Overlay } from './overlay-part.ts';
import { RoomTiles } from './room-tiles.ts';

/** The buttons for the target. A room without a thermostat has none. */
const TARGET = '#climate-room [data-climate=raise]';
const isMeasured = ({ climate, temperature, humidity }: Room) => !!(climate || temperature || humidity);

export class ClimatePart {
  card: HomeMap;
  private metric: Metric = 'temperature';
  private past = new ClimateHistory(() => this.card.redraw());
  private reader: ChartReader;
  private tiles: RoomTiles;
  /** The room that was picked over the plan, whose chart is large there. */
  private enlarged: string | undefined;

  constructor(card: HomeMap) {
    this.card = card;
    this.tiles = new RoomTiles(card, { name: '.rd-n', value: '.rd-v', rest: 'small,.cr-day,.rd-c,.cr-key,.pill' });
    this.reader = new ChartReader(card.shadowRoot, (id, share) => {
      const room = card.home.rooms.find((one) => one.id === id);
      const chart = room && chartOf(card.hass, card.home, room, this.chartView(room));
      return !chart || typeof chart === 'string' ? nothing : readingAt(chart, share, card.home);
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

  /** The room in the side panel: also one that is on no plan, and was picked in the list of all of them. */
  private get opened(): Room | undefined {
    const { home, picked } = this.card;
    const drawn = home.floors.some(({ rooms }) => rooms.some(({ id }) => id === picked));
    const other = drawn ? undefined : home.rooms.find(({ id }) => id === picked);
    return this.open && other && isMeasured(other) ? other : this.room;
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
    card.pick(source.id, TARGET);
  }

  /** The room whose chart is large, if it has what is shown. */
  private get large() {
    return roomsWith(this.card.home.rooms, this.metric).find(({ id }) => id === this.enlarged);
  }

  /** A tap on a room over the plan: its chart gets most of the place. If it is on another floor, that floor is below it from then on. */
  private enlarge(id: string) {
    const { card, metric } = this;
    card.pick(id);
    this.enlarged = id;
    if (card.overlay.shown) return card.redraw();
    this.metric = metric;
    card.overlay.open(this.overlay, { atOnce: true });
  }

  /** All of them side by side again. False when they are. */
  private shrink() {
    const { large } = this;
    if (!large) return false;
    this.tiles.rearrange(large.id, () => {
      this.enlarged = undefined;
      this.card.redraw();
    });
    return true;
  }

  action(what: string, value = '') {
    const { card, opened: room } = this;
    switch (what) {
      case 'metric':
        this.metric = value as Metric;
        return card.redraw();
      case 'period': return this.past.show(value as Period);
      case 'room': return this.tiles.rearrange(value, () => this.enlarge(value));
      case 'rooms': return this.shrink();
      default:
    }
    const id = room?.climate;
    if (!id) return;
    switch (what as ClimateTap) {
      case 'details': return void openMoreInfo(card, id);
      case 'lower': return card.targets.step(id, -1);
      case 'raise': return card.targets.step(id, 1);
      case 'mode': if (value) void card.call(...modeCall(id, value)); return;
      default:
    }
  }

  /** What this part shows beyond the map's own entities. */
  signature() {
    const { card, card: { home }, opened: room } = this;
    if (!room) return '';
    const valves = card.overlay.shown === this.overlay ? home.rooms.map(({ valve }) => valve) : [room.valve];
    return JSON.stringify([this.metric, this.past.period, room.id, card.sigOf(card.hass, valves)]);
  }

  draw() {
    const { card, card: { hass, home }, opened: room } = this;
    if (!this.open) return this.close();
    this.past.connect(hass, home.rooms);
    const over = card.overlay.shown === this.overlay;
    card.fill('climate-all', this.buttonsHtml(over));
    // Over the plan the graphs have the same choice, and more of it.
    card.fill('climate-view', over ? nothing : this.choicesHtml(['temperature', 'humidity']));
    card.fill('climate-room', room ? climateRoomHtml(hass, home, room, {
      ...this.chartView(room), choose: !over, bare: over && this.large?.id === room.id,
      tap: (what, value) => ({ 'data-climate': what, 'data-v': value }),
    }) : html`${say('No room on this floor has a sensor')}`);
  }

  /** The charts have been drawn, here and over the plan. */
  drawn() {
    if (this.open) this.reader.drawn();
  }

  private chartView({ climate }: Room) {
    return { metric: this.metric, past: this.past, pending: climate ? this.card.targets.get(climate) : null };
  }

  /** What the rooms can show of these, if that is more than one thing. */
  private choicesHtml(metrics: Metric[]) {
    const some = metrics.filter((metric) => roomsWith(this.card.home.rooms, metric).length);
    return some.length < 2 ? '' : html`${some.map((metric) => {
      const on = metric === this.metric;
      return html`<button aria-pressed=${on} data-climate="metric" data-v=${metric}>${say(METRICS[metric])}</button>`;
    })}`;
  }

  /** The button for all rooms. */
  private buttonsHtml(over: boolean) {
    const { home } = this.card;
    if (!climateSensors(home.rooms).length) return '';
    const [name, icon] = over ? [say('Back to the map'), 'floor-plan'] : [say('All rooms'), 'chart-box-outline'];
    return html`<button class="btn wide${over ? ' on' : ''}" data-overlay="climate"
        aria-expanded=${over}>${daysPicture(home, this.past.history) || haIcon('mdi:chart-line')}
      <span><b>${name}</b><small>${say(PERIODS[this.past.period].last)}</small></span>${haIcon(`mdi:${icon}`)}</button>`;
  }

  /** Every room's day over the plan. */
  readonly overlay: Overlay = {
    name: 'over-climate',
    title: () => say('All rooms'),
    html: () => {
      const { card: { hass, home }, large, metric, opened } = this;
      const rooms = this.tiles.arranged(roomsWith(home.rooms, metric));
      const attrs = (one: Room) => ({ 'data-climate': 'room', 'data-v': one.id });
      const tiles = large ? html`<div class="tiles single" id="climate-days">${roomLargeHtml(hass, home, large, {
        ...this.chartView(large), back: { 'data-climate': 'rooms' },
      })}<div class="others">${rooms.filter((one) => one !== large).map((one) =>
        roomSmallHtml(hass, home, one, { ...this.chartView(one), attrs: attrs(one) }))}</div></div>`
        : html`<div class="tiles" id="climate-days">${rooms.map((one) =>
          roomTileHtml(hass, home, one, { ...this.chartView(one), shown: one.id === opened?.id, attrs: attrs(one) }))}</div>`;
      return html`<div class="over-head">
          <div class="pick" id="climate-metric" role="group" aria-label=${say('Graphs')}>${this.choicesHtml(['temperature', 'humidity', 'valve'])}</div>
          <div class="pick" id="climate-period" role="group" aria-label=${say('Period')}>${
            periodButtons(this.past.period, (period) => ({ 'data-climate': 'period', 'data-v': period }))}</div>${backToMap()}</div>${tiles}`;
    },
    move: (box, out) => this.tiles.move(box, new Map(Array.from(box.querySelectorAll<HTMLElement>('.rd'), (tile) => [tile.dataset.tile!, tile])), out),
    back: () => this.shrink(),
    closed: () => {
      this.enlarged = undefined;
      if (this.metric === 'valve') this.metric = 'temperature';
    },
  };
}
