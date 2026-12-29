// lights-panel-card: every room's lights on a page of their own. A list of the rooms, with the lamps the Home Map counts,
// and beside it the open room with its lamps and scenes, as the Home Map shows them too. On a narrow screen the open room
// covers the list.
//
//   model.ts           the rooms, their lamps, and what several of them are at together
//   rooms.ts           the rooms' bars as HTML, and rooms-controls.ts what taps and drags on them do
//   room.ts            the open room as HTML, and controls.ts what taps and drags in it do
//   adjust.ts          the panel for one lamp or one bulb of it: brightness, warmth, colour, effect; choices.ts has its buttons, and
//                      adjusted.ts works out what it shows
//   styles.ts          this page's CSS
//   panel.ts           this file: the element, which room is open, redrawing
//
// Nothing is drawn while a slider is dragged.

import { BaseCard } from '../../ui/base-card.ts';
import type { HassServices, HassStates } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import type { Home } from '../../home/home.ts';
import { html, keyed } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { lampState } from '../../devices/light/lamps.ts';
import { lampsOf, lightRows } from '../../devices/light/room-lights.ts';
import type { LightRow } from '../../devices/light/room-lights.ts';
import { SceneList } from '../../devices/light/scenes.ts';
import { pageSky, skyHtml } from '../../ui/sky.ts';
import { PageWeather } from '../../features/floorplan/outside/page-weather.ts';
import { LightControls } from '../../features/lights/controls.ts';
import { eachLampHtml, roomHeadHtml, roomMainHtml } from '../../features/lights/room.ts';
import { everyLightHtml, roomBarHtml } from '../../features/lights/rooms.ts';
import { RoomControls } from '../../features/lights/rooms-controls.ts';
import { CSS } from './styles.ts';

type LightsHass = HassStates & HassServices;

const every = () => everyLightHtml({ dim: say('Dim to 30%'), warm: say('Warm white'), bright: say('Bright & cool'),
  alloff: say('All home lights off') });

/** The rooms, a bar each, under how many lamps are on. */
function listHtml(hass: HassStates, home: Home, rows: LightRow[], shown: string) {
  const states = lampsOf(hass, home).map((lamp) => lampState(hass, lamp));
  const on = states.filter((lamp) => lamp.on).length;
  const offline = states.filter((lamp) => lamp.na).length;
  const sum = on ? say('{n} on', { n: on }) : offline ? say('{n} offline', { n: offline }) : say('All off');
  return html`<div class="ttl"><span>${say('Lights')}<small>${sum}</small></span>
      <button class="btn" data-rooms="alloff" aria-label=${say('Turn off every light in the home')}>${say('All home lights off')}</button></div>
    <div class="rooms">${rows.map((row, i) => roomBarHtml(hass, row, i, row.id === shown))}</div>`;
}

/** On a dashboard `room` says which room opens first; else the home's main room. */
export class LightsPanel extends BaseCard<{ room?: string }, LightsHass> {
  private rows: LightRow[] = [];
  /** The room beside the list. */
  private open: LightRow | undefined;
  private scenes = new SceneList();
  private weather = new PageWeather(this);
  private controls = new LightControls(this, () => this.open, () => this.redraw());
  private rooms = new RoomControls(this, {
    rows: () => this.rows, pick: (row) => this.showRoom(row), adjust: (lamp) => this.controls.adjust(() => lamp), released: () => this.redraw(),
  });
  /** On a narrow screen the open room covers the list. */
  private covering = false;

  constructor() {
    super();
    this.controls.bind();
    this.rooms.bind();
  }

  protected override get defaults() { return {}; }
  static override styles = CSS;

  override reset() {
    this.open = undefined;
    this.scenes.forget();
    this.rooms.reset();
    this.controls.reset();
  }

  override getCardSize() {
    return 14;
  }

  override start() { this.weather.draw(); }

  override stop() {
    this.weather.stop();
    this.rooms.reset();
    this.controls.reset();
  }

  override shouldUpdate(hass: LightsHass | undefined) {
    this.rows = lightRows(hass, this.home);
    const by = (id: string | undefined) => this.rows.find((row) => row.id === id);
    this.open = by(this.open?.id) ?? by(this.config.room ?? this.home.main?.id) ?? this.rows[0];
    if (!hass || !this.open) return false;
    return !this.rooms.dragging && !this.controls.dragging;
  }

  /** Opens a room beside the list, or over it on a narrow screen. */
  private showRoom(row: LightRow) {
    this.open = row;
    this.scenes.forget();
    this.controls.close();
    this.covering = true;
    this.redraw();
  }

  override onAction({ a }: DOMStringMap) {
    if (a !== 'back') return;
    this.covering = false;
    this.redraw();
  }

  override render() {
    const { hass = {}, open } = this;
    if (!open) return html``;
    return html`${skyHtml(pageSky(hass, this.home))}
      <div class="page"><div class="split${this.covering ? ' open' : ''}">
        <div class="card list" id="s-list">${listHtml(hass, this.home, this.rows, open.id)}</div>
        <div class="detail"><button class="btn round back" data-a="back" aria-label=${say('All rooms')}>${haIcon('mdi:arrow-left')}</button>
          <div class="card room" id="s-room">${keyed(open.id, [
            roomHeadHtml(hass, open), roomMainHtml(hass, open, this.scenes.of(hass, open)), eachLampHtml(hass, open),
          ])}</div>
          <div class="card"><div class="ttl"><span>${say('Every light that is on')}</span></div><div class="every">${every()}</div></div></div></div></div>`;
  }

  override afterRender() {
    this.weather.draw();
    this.controls.draw();
  }
}
