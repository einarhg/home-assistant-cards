// lights-panel-card: every room's lights on a page of their own. A list of the rooms, with the lamps the Home Map counts,
// and beside it the open room with its lamps and scenes, as the Home Map shows them too. On a narrow screen the open room
// covers the list.
//
//   model.ts           the rooms, their lamps, and what several of them are at together
//   rooms.ts           the rooms' bars as HTML, and rooms-controls.ts what taps and drags on them do
//   room.ts            the open room as HTML, and controls.ts what taps and drags in it do
//   adjust.ts          the panel for one lamp: brightness, warmth, colour, effect; choices.ts has its buttons
//   styles.ts          this page's CSS
//   panel.ts           this file: the element, which room is open, redrawing
//
// Nothing is drawn while a slider is dragged.

import { BaseCard } from '../../ui/base-card.ts';
import { attrOf } from '../../core/ha.ts';
import type { HassServices, HassStates } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { html, keyed } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { lampState } from '../../devices/light/lamps.ts';
import { SceneList } from '../../devices/light/scenes.ts';
import { skyGradient, skyPhase } from '../../ui/sky.ts';
import { LightControls } from './controls.ts';
import { lampsIn, lightRows } from './model.ts';
import type { LightRow } from './model.ts';
import { roomHeadHtml, roomLightsHtml } from './room.ts';
import type { OpenRoom } from './room.ts';
import { everyLightHtml, roomBarHtml } from './rooms.ts';
import { RoomControls } from './rooms-controls.ts';
import { CSS } from './styles.ts';

type LightsHass = HassStates & HassServices;

const every = () => everyLightHtml({ dim: say('Dim to 30%'), warm: say('Warm white'), bright: say('Bright & cool'), alloff: say('All off [button]') });

/** The rooms, a bar each, under how many lamps are on. */
function listHtml(hass: HassStates, rows: LightRow[], shown: string) {
  const states = rows.flatMap((row) => row.lamps.map((lamp) => lampState(hass, lamp)));
  const on = states.filter((lamp) => lamp.on).length;
  const offline = states.filter((lamp) => lamp.na).length;
  const sum = on ? say('{n} on', { n: on }) : offline ? say('{n} offline', { n: offline }) : say('All off');
  return html`<div class="ttl"><span>${say('Lights')}<small>${sum}</small></span>
      <button class="pill" data-rooms="alloff">${say('All off [button]')}</button></div>
    <div class="rooms">${rows.map((row, i) => roomBarHtml(hass, row, i, row.id === shown))}</div>`;
}

/** On a dashboard `room` says which room opens first; else the home's main room. */
export class LightsPanel extends BaseCard<{ room?: string }, LightsHass> {
  private rows: LightRow[] = [];
  /** The room beside the list. */
  private open: OpenRoom | undefined;
  private scenes = new SceneList();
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
    this.rows = lightRows(this.home);
  }

  override getCardSize() {
    return 14;
  }

  override stop() {
    this.rooms.reset();
    this.controls.reset();
  }

  override shouldUpdate(hass: LightsHass | undefined) {
    const row = this.open?.row ?? this.rows.find(({ id }) => id === (this.config.room ?? this.home.main?.id)) ?? this.rows[0];
    if (!hass || !row) return false;
    this.open = { row, lamps: lampsIn(hass, row, this.home) };
    return !this.rooms.dragging && !this.controls.dragging;
  }

  /** Opens a room beside the list, or over it on a narrow screen. */
  private showRoom(row: LightRow) {
    this.open = { row, lamps: row.lamps };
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
    return html`<div class="bg" style="background:${skyGradient(skyPhase(attrOf(hass, this.home.sun, 'elevation')))}"></div><div class="shade"></div>
      <div class="page"><div class="split${this.covering ? ' open' : ''}">
        <div class="card list" id="s-list">${listHtml(hass, this.rows, open.row.id)}</div>
        <div class="detail"><button class="rb back" data-a="back" aria-label=${say('All rooms')}>${haIcon('mdi:arrow-left')}</button>
          <div class="card room" id="s-room">${keyed(open.row.id, [
            roomHeadHtml(hass, open.row), roomLightsHtml(hass, open, this.scenes.of(hass, open.row)),
          ])}</div>
          <div class="card"><div class="ttl"><span>${say('Every light that is on')}</span></div><div class="every">${every()}</div></div></div></div></div>`;
  }

  override afterRender() {
    this.controls.draw();
  }
}
