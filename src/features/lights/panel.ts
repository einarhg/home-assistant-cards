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
// Built on SectionCard (service calls, toast). Each part (the list, the room) redraws on its own when what it shows changes,
// and nothing redraws while a slider is dragged.

import { SectionCard } from '../../ui/base-card.ts';
import { attrOf } from '../../core/ha.ts';
import type { HassServices, HassStates } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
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
  return [
    `<div class="ttl"><span>${say('Lights')}<small>${sum}</small></span>`,
    `<button class="pill" data-rooms="alloff">${say('All off [button]')}</button></div>`,
    `<div class="rooms">${rows.map((row, i) => roomBarHtml(hass, row, i, row.id === shown)).join('')}</div>`,
  ].join('');
}

/** On a dashboard `room` says which room opens first; else the home's main room. */
export class LightsPanel extends SectionCard<{ room?: string }, LightsHass> {
  /** What each part showed when it was last drawn. */
  private drawnParts: Record<string, string | null | undefined> = {};
  private built = false;
  private wired = false;
  private rows: LightRow[] = [];
  /** The room beside the list. */
  private open: OpenRoom | undefined;
  private scenes = new SceneList();
  private controls = new LightControls(this, () => this.open, () => this.released());
  private rooms = new RoomControls(this, {
    rows: () => this.rows, pick: (row) => this.showRoom(row), adjust: (lamp) => this.controls.adjust(() => lamp), released: () => this.released(),
  });
  /** On a narrow screen the open room covers the list. */
  private covering = false;
  private phase: ReturnType<typeof skyPhase> | null = null;

  protected override get defaults() { return {}; }

  override reset() {
    this.drawnParts = {};
    this.built = false;
    this.phase = null;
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
    this.drawnParts = {};
  }

  override update(hass: LightsHass | undefined) {
    if (!hass) return;
    const row = this.open?.row ?? this.rows.find(({ id }) => id === (this.config.room ?? this.home.main?.id)) ?? this.rows[0];
    if (!row) return;
    this.open = { row, lamps: lampsIn(hass, row, this.home) };
    this.refresh();
  }

  /** Opens a room beside the list, or over it on a narrow screen. */
  private showRoom(row: LightRow) {
    this.open = { row, lamps: row.lamps };
    this.scenes.forget();
    this.controls.close();
    this.cover(true);
    if (this.latest) this.update(this.latest);
  }

  private cover(open: boolean) {
    this.covering = open;
    this.shadowRoot.querySelector('.split')?.classList.toggle('open', open);
  }

  /** The page with empty parts, and the listeners for sliders and taps on the open room. */
  private build() {
    const root = this.shadowRoot;
    root.innerHTML = [
      `<style>${CSS}</style><div class="bg"></div><div class="shade"></div>`,
      `<div class="page"><div class="split${this.covering ? ' open' : ''}"><div class="card list" id="s-list"></div><div class="detail">`,
      `<button class="rb back" data-a="back" aria-label="${say('All rooms')}">${haIcon('mdi:arrow-left')}</button><div class="card room" id="s-room"></div>`,
      `<div class="card"><div class="ttl"><span>${say('Every light that is on')}</span></div><div class="every">${every()}</div></div></div></div></div>`,
      '<div class="toast"></div>',
    ].join('');
    this.built = true;
    if (this.wired) return;
    this.wired = true;
    this.controls.bind();
    this.rooms.bind();
  }

  /** A drag changed the page itself: everything is drawn again. */
  private released() {
    this.drawnParts = {};
    this.refresh();
  }

  override onAction({ a }: DOMStringMap) {
    if (a === 'back') this.cover(false);
  }

  /** Redraws the parts whose data changed: the background, the list, the open room, the panel over them. */
  refresh() {
    const { latest: hass, open } = this;
    if (!hass || !open) return;
    if (!this.built) this.build();
    const root = this.shadowRoot;
    const phase = skyPhase(attrOf(hass, this.home.sun, 'elevation'));
    if (phase !== this.phase) {
      this.phase = phase;
      const background = root.querySelector<HTMLElement>('.bg');
      if (background) background.style.background = skyGradient(phase);
    }
    if (this.rooms.dragging || this.controls.dragging) return;
    const put = (id: string, html: string) => {
      const el = root.getElementById(id);
      if (!el || this.drawnParts[id] === html) return;
      this.drawnParts[id] = html;
      el.innerHTML = html;
    };
    put('s-list', listHtml(hass, this.rows, open.row.id));
    put('s-room', roomHeadHtml(hass, open.row) + roomLightsHtml(hass, open, this.scenes.of(hass, open.row)));
    this.controls.draw();
  }
}
