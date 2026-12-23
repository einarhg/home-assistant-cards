// lights-panel-card: every room's lights, as the Lights tab of the Home Map (attribute `framed`) and on a page of
// its own. A list of the rooms, with the lamps the Home Map counts, and beside it the open room with its lamps and
// scenes, as the Home Map shows it too. On a narrow screen the open room covers the list.
//
//   model.ts     the rooms, their lamps, and what several of them are at together
//   view.ts      the list and the open room's head as HTML
//   room.ts      a room's lamps and scenes as HTML
//   controls.ts  what taps and drags on those do
//   adjust.ts    the panel for one lamp: brightness, warmth, colour, effect; choices.ts has its buttons
//   styles.ts    the CSS
//   panel.ts     this file: the element, what each control of the list does, redrawing
//
// Built on SectionCard (clicks on data-a, service calls, toast). Each part (the list, the room) redraws on its own when
// what it shows changes, and nothing redraws while a slider is dragged.

import { bindHold } from '../../ui/hold.ts';
import { SectionCard } from '../../ui/base-card.ts';
import { attrOf } from '../../core/ha.ts';
import type { HassServices, HassStates, ServiceData } from '../../core/ha.ts';
import { haIcon } from '../../ui/icon.ts';
import { dragBrightness } from '../../devices/light/brightness.ts';
import { roomLights } from '../../devices/light/lamps.ts';
import { brightnessTargets, hasColorTemp, lightMembers, switchLights } from '../../devices/light/lights.ts';
import { SceneList } from '../../devices/light/scenes.ts';
import { skyGradient, skyPhase } from '../../ui/sky.ts';
import { LightControls, toggleLamp, toggleRoom } from './controls.ts';
import { lampsIn, lightRows, litLights } from './model.ts';
import type { LightRow } from './model.ts';
import { roomLightsHtml } from './room.ts';
import type { OpenRoom } from './room.ts';
import { CSS } from './styles.ts';
import { everyHtml, listHtml, roomHeadHtml } from './view.ts';

type LightsHass = HassStates & HassServices;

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
  /** On a narrow screen the open room covers the list. */
  private covering = false;
  private phase: ReturnType<typeof skyPhase> | null = null;
  /** A room's bar in the list is being dragged. */
  private dragging = false;
  private dragTimer: ReturnType<typeof setTimeout> | undefined;

  protected override get defaults() { return {}; }

  override reset() {
    this.drawnParts = {};
    this.built = false;
    this.phase = null;
    this.open = undefined;
    this.scenes.forget();
    this.dragging = false;
    clearTimeout(this.dragTimer);
    this.controls.reset();
    this.rows = lightRows(this.home);
  }

  override getCardSize() {
    return 14;
  }

  override stop() {
    clearTimeout(this.dragTimer);
    this.dragging = false;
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

  /** Opens a room beside the list; `over` also slides it over the list on a narrow screen. */
  showRoom(id: string, over = false) {
    const row = this.rows.find((r) => r.id === id);
    if (!row) return;
    this.open = { row, lamps: row.lamps };
    this.scenes.forget();
    this.controls.close();
    this.cover(over);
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
      `<button class="rb back" data-a="back" aria-label="All rooms">${haIcon('mdi:arrow-left')}</button>`,
      `<div class="card room" id="s-room"></div><div class="card">${everyHtml}</div></div></div></div>`,
      '<div class="toast"></div>',
    ].join('');
    this.built = true;
    if (this.wired) return;
    this.wired = true;
    this.controls.bind();
    // Dragging a room's bar sideways dims it; scrolling up and down stays with the list.
    bindHold(root, '.rows .lvb', (bar) => this.pick(bar.dataset.i), {
      ignore: 'button',
      drag: (bar, ev) => {
        const { ids } = roomLights(this.latest, this.rows[Number(bar.dataset.i)]?.lamps);
        if (!brightnessTargets(this.latest, ids).length) return;
        clearTimeout(this.dragTimer);
        this.dragging = true;
        dragBrightness(bar, ev, this, ids, { finish: (v) => this.finishDrag(v) });
      },
    });
  }

  /** A room picked here is also the one the Home Map's other tabs open on. */
  private pick(index?: string) {
    const row = this.rows[Number(index)];
    if (!row) return;
    this.showRoom(row.id, true);
    this.dispatchEvent(new CustomEvent('room-picked', { detail: row.id }));
  }

  private finishDrag(value: number | null) {
    clearTimeout(this.dragTimer);
    const release = () => {
      this.dragging = false;
      this.released();
    };
    if (value == null) release();
    // Keep the preview until HA has had a chance to report the new value.
    else this.dragTimer = setTimeout(release, 800);
  }

  /** A drag changed the page itself: everything is drawn again. */
  private released() {
    this.drawnParts = {};
    this.refresh();
  }

  private get lightsOn() { return this.latest ? litLights(this.latest, this.rows, this.home.lit) : []; }

  private allOff() {
    // the rooms' groups, so they go dark together, and what is on beside them
    const groups = this.home.lit.flatMap((r) => [r.light, ...r.moreLights]);
    const covered = new Set(lightMembers(this.latest, groups));
    const alone = this.lightsOn.filter((id) => !covered.has(id));
    void this.report(this.call(...switchLights('turn_off', [...groups, ...alone])), 'All lights off');
    this.released();
  }

  /** Every light that is on: dimmed, warm white, or bright and cool. */
  private async setAll(how: 'dim' | 'warm' | 'bright') {
    const set = (ids: string[], data: ServiceData) => this.call('light', 'turn_on', { entity_id: ids, ...data });
    const lit = this.lightsOn;
    const dimmable = brightnessTargets(this.latest, lit);
    const white = lit.filter((id) => hasColorTemp(this.latest, id));
    if (how === 'warm') {
      if (white.length) await this.report(set(white, { color_temp_kelvin: 2700, transition: 2 }), 'Warm white');
    } else if (dimmable.length && how === 'dim') await this.report(set(dimmable, { brightness_pct: 30, transition: 2 }), 'Dimmed to 30%');
    else if (dimmable.length && await set(dimmable, { brightness_pct: 100, transition: 1 })) {
      const cool = dimmable.filter((id) => white.includes(id));
      if (!cool.length || await set(cool, { color_temp_kelvin: 4e3 })) this.toast('Bright');
    }
  }

  override async onAction(d: DOMStringMap) {
    if (!this.latest) return;
    const row = this.rows[Number(d.i)];
    switch (d.a) {
      case 'pick':
        this.pick(d.i);
        break;
      case 'back':
        this.cover(false);
        break;
      case 'switch':
        if (row) toggleRoom(this, row);
        break;
      case 'lamp': {
        const lamp = row?.lamps[Number(d.n)];
        if (lamp) toggleLamp(this, lamp);
        break;
      }
      case 'alloff':
        this.allOff();
        break;
      case 'dim':
      case 'warm':
      case 'bright':
        await this.setAll(d.a);
        break;
      default:
    }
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
    if (this.dragging || this.controls.dragging) return;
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
