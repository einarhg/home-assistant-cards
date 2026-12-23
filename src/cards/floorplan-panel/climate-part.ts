// Climate: the plan shows how warm or humid the rooms are. A tap on a room opens it in the side panel, below the plan on a
// phone: its target, its day and its thermostat's modes. A room without readings that takes its colour from another opens
// that one.

import { openMoreInfo } from '../../core/ha.ts';
import { esc } from '../../core/text.ts';
import { METRICS } from '../../features/climate/chart.ts';
import { SensorDay } from '../../features/climate/day.ts';
import { climateRoomHtml, climateSensors } from '../../features/climate/room.ts';
import type { ClimateTap } from '../../features/climate/room.ts';
import type { MapRoom } from '../../home/home.ts';
import type { HomeMap } from './card.ts';
import { colourSource } from './labels.ts';
import type { PlanView } from './labels.ts';

const isMeasured = ({ climate, temperature, humidity }: MapRoom) => !!(climate || temperature || humidity);

export class ClimatePart {
  card: HomeMap;
  private metric: Exclude<PlanView, 'light'> = 'temperature';
  private day = new SensorDay(() => this.card.redraw());
  private rendered = new WeakMap<Element, string>();

  constructor(card: HomeMap) {
    this.card = card;
  }

  get open() {
    return this.card.tabs.tab === 'climate';
  }

  /** What the plan shows. */
  get view(): PlanView {
    return this.open ? this.metric : 'light';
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
    this.close();
    this.day.history = undefined;
  }

  close() {
    this.day.close();
  }

  /** A tap on a room of the plan. */
  pick(index: number) {
    const { card } = this;
    const room = card.floor.rooms[index];
    if (!room) return;
    const source = isMeasured(room) ? room : colourSource(card.model, room);
    if (!source || !isMeasured(source)) return card.toast(`No sensor in the ${room.name.toLowerCase()}`);
    card.picked = source.id;
    card.redraw();
  }

  action(what: string, value = '') {
    const { card, room } = this;
    if (what === 'metric') {
      this.metric = value === 'humidity' ? value : 'temperature';
      return card.redraw();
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
    const { card, room } = this;
    return room ? JSON.stringify([this.metric, room.id, card.sigOf(card.hass, [room.valve])]) : '';
  }

  draw() {
    const { card, metric, room } = this;
    if (!this.open) return this.close();
    const { hass, home, shadowRoot: root } = card;
    this.day.connect(hass, climateSensors(home.rooms));
    if (!root.getElementById('climate-room')) {
      root.getElementById('rail')?.insertAdjacentHTML('beforeend', [
        '<div class="seg cm" id="climate-view" role="group" aria-label="Colours on the map"></div>', '<div class="card cm" id="climate-room"></div>',
      ].join(''));
    }
    const views = home.rooms.some(({ humidity }) => humidity) ? ['temperature', 'humidity'] as const : [];
    this.put('climate-view', views.map((view) => {
      const on = view === metric;
      return `<button class="${on ? 'on' : ''}" aria-pressed="${on}" data-climate="metric" data-v="${view}">${METRICS[view]}</button>`;
    }).join(''));
    this.put('climate-room', room ? climateRoomHtml(hass, home, room, {
      metric, history: this.day.history, pending: room.climate ? card.targets.get(room.climate) : null,
      tap: (what, value) => `data-climate="${what}"${value ? ` data-v="${esc(value)}"` : ''}`,
    }) : 'No room on this floor has a sensor');
  }

  private put(id: string, html: string) {
    const el = this.card.shadowRoot.getElementById(id);
    if (!el || this.rendered.get(el) === html) return;
    this.rendered.set(el, html);
    el.innerHTML = html;
  }
}
