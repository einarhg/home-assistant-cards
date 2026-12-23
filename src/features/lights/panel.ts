// lights-panel-card: every room's lights, as the Lights tab of the Home Map (attribute `framed`) and on a page of
// its own. A list of the rooms, with the lamps the Home Map counts, and beside it the open
// room: power, brightness, its scenes and a tile per light; the tune button (or holding a tile) opens a sheet
// with brightness, warmth, colour and effect. On a narrow screen the open room covers the list.
//
//   model.ts     the rooms' lights and scenes; numbered lights of one kind become one tile
//   view.ts      the list, the room card and the adjust sheet as HTML
//   styles.ts    the CSS
//   choices.ts   the colour and white buttons
//   index.ts     this file: the element, what each control does, redrawing
//
// Built on SectionCard (clicks on data-a, service calls, toast). Each part (the list, the room, the sheet)
// redraws on its own when what it shows changes, and nothing redraws while a slider is dragged.

import { bindHold } from '../../ui/hold.ts';
import { SectionCard } from '../../ui/base-card.ts';
import { attrOf, openMoreInfo, stateOf } from '../../core/ha.ts';
import type { HassServices, HassStates, ServiceData } from '../../core/ha.ts';
import { haIcon } from '../../ui/icon.ts';
import { dragLevel } from '../../ui/level-bar.ts';
import { dragBrightness, sameLightTargets } from '../../devices/light/brightness.ts';
import { lampState, lampTarget, roomLights } from '../../devices/light/lamps.ts';
import { brightnessTargets, hasColorTemp, lightMembers, switchLights } from '../../devices/light/lights.ts';
import { skyGradient, skyPhase } from '../../ui/sky.ts';
import { lightIds, lightRows, litLights, members, openRoom, withGroups } from './model.ts';
import { roomScenes } from '../../devices/light/scenes.ts';
import type { LightRow } from './model.ts';
import { CSS } from './styles.ts';
import { everyHtml, listHtml, roomHtml, sheetHtml } from './view.ts';

type LightsHass = HassStates & HassServices;

/** On a dashboard `room` says which room opens first; else the home's main room. */
export class LightsPanel extends SectionCard<{ room?: string }, LightsHass> {
  /** What each part showed when it was last drawn. */
  private drawnParts: Record<string, string | null | undefined> = {};
  private built = false;
  private wired = false;
  private rows: LightRow[] = [];
  /** The room beside the list, and its lights. */
  private row: LightRow | undefined;
  private open: ReturnType<typeof openRoom> | undefined;
  /** On a narrow screen the open room covers the list. */
  private covering = false;
  /** The light whose adjust sheet is open. */
  private sheet: string | null = null;
  /** The rooms showing all their scenes. */
  private allScenes = new Set<string>();
  private phase: ReturnType<typeof skyPhase> | null = null;
  /** A slider is being dragged. */
  private dragging = false;
  private dragTimer: ReturnType<typeof setTimeout> | undefined;

  protected override get defaults() { return {}; }

  override reset() {
    this.drawnParts = {};
    this.built = false;
    this.phase = null;
    this.sheet = null;
    this.allScenes.clear();
    this.row = undefined;
    this.dragging = false;
    clearTimeout(this.dragTimer);
    this.rows = lightRows(this.home);
  }

  override getCardSize() {
    return 14;
  }

  override stop() {
    clearTimeout(this.dragTimer);
    this.dragging = false;
    this.drawnParts = {};
  }

  override update(hass: LightsHass | undefined) {
    if (!hass) return;
    this.row ??= this.rows.find(({ id }) => id === (this.config.room ?? this.home.main?.id)) ?? this.rows[0];
    if (!this.row) return;
    const open = this.open = openRoom(hass, this.row, this.home.lit, this.home.separateLights);
    // Close a stale adjustment sheet before it can target a different group.
    if (this.sheet && this.sheet !== open.room.light && !open.items.some(({ id }) => id === this.sheet)) this.sheet = null;
    this.latest = withGroups(hass, [open.items, open.made]);
    this.refresh();
  }

  /** Service call; a made-up group ("fx:a,b") is sent as its lights. */
  override call(domain: string, service: string, data?: ServiceData) {
    if (data?.entity_id) {
      const list: unknown[] = Array.isArray(data.entity_id) ? data.entity_id : [data.entity_id];
      const ids = list.filter((id): id is string => typeof id === 'string').flatMap(lightIds);
      data = Object.assign({}, data, { entity_id: ids.length === 1 ? ids[0] : ids });
    }
    return super.call(domain, service, data);
  }

  /** Opens a room beside the list; `over` also slides it over the list on a narrow screen. */
  showRoom(id: string, over = false) {
    const row = this.rows.find((r) => r.id === id);
    if (!row) return;
    this.row = row;
    this.sheet = null;
    this.cover(over);
    if (this.latest) this.update(this.latest);
  }

  private cover(open: boolean) {
    this.covering = open;
    this.shadowRoot.querySelector('.split')?.classList.toggle('open', open);
  }

  /** The page with empty parts, and the listeners for sliders, the effect list and holding a tile. */
  private build() {
    const root = this.shadowRoot;
    root.innerHTML = [
      `<style>${CSS}</style><div class="bg"></div><div class="shade"></div>`,
      `<div class="page"><div class="split${this.covering ? ' open' : ''}"><div class="card list" id="s-list"></div><div class="detail">`,
      `<button class="rb back" data-a="back" aria-label="All rooms">${haIcon('mdi:arrow-left')}</button>`,
      `<div id="s-room"></div><div class="card">${everyHtml}</div></div></div></div>`,
      '<div id="s-sheet"></div><div class="toast"></div>',
    ].join('');
    this.built = true;
    if (this.wired) return;
    this.wired = true;
    // Dragging a room's bar sideways dims it; scrolling up and down stays with the list.
    bindHold(root, '.rows .lvb', (bar) => this.pick(bar.dataset.i), {
      ignore: 'button',
      drag: (bar, ev) => {
        const ids = roomLights(this.latest, this.rows[Number(bar.dataset.i)]?.lamps).ids;
        if (!brightnessTargets(this.latest, ids).length) return;
        clearTimeout(this.dragTimer);
        this.dragging = true;
        dragBrightness(bar, ev, this, ids, { finish: (v) => this.finishDrag(v) });
      },
    });
    bindHold(root, '.lt', (tile: HTMLElement) => this.openSheet(tile.dataset.e), { ignore: '.tb,[data-lv]' });
    root.addEventListener('change', (ev) => {
      const el = ev.target;
      if (el instanceof HTMLSelectElement && el.dataset.fx) this.call('light', 'turn_on', { entity_id: el.dataset.fx, effect: el.value });
    });
    root.addEventListener('pointerdown', (ev) => {
      const el = ev.target;
      const bar = el instanceof Element ? el.closest('[data-lv]') : null;
      if (bar instanceof HTMLElement && ev instanceof PointerEvent && ev.isPrimary && ev.button === 0) {
        clearTimeout(this.dragTimer);
        this.dragging = true;
        this.dragBar(bar, ev);
        return;
      }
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
    this.drawnParts = {}; // a cancelled gesture also changed the live DOM
    clearTimeout(this.dragTimer);
    const release = () => {
      this.dragging = false;
      this.refresh();
    };
    if (value == null) release();
    else {
      // Keep the preview until HA has had a chance to report the new value.
      this.dragTimer = setTimeout(release, 800);
    }
  }

  /**
   * Brightness, warmth or colour: press or drag along its level bar (data-lv bri, ctk or colour); sets the light
   * when let go. Brightness under 2 % is off.
   */
  private dragBar(bar: HTMLElement, ev: PointerEvent) {
    ev.preventDefault();
    const kind = bar.dataset.lv;
    const id = bar.dataset.e;
    if (!id) return this.finishDrag(null);
    if (kind === 'bri') {
      dragBrightness(bar, ev, this, id, { finish: v => this.finishDrag(v) });
      return;
    }
    const unchanged = sameLightTargets(this, id);
    const num = (k: string, d: number) => {
      const value = bar.dataset[k];
      return value != null ? +value : d;
    };
    const value = bar.querySelector('.lvb-v');
    dragLevel(bar, ev, {
      lo: num('lo', 0),
      hi: num('hi', 100),
      step: num('step', 1),
      onMove: (v) => {
        if (value) value.textContent = kind === 'ctk' ? v + 'K' : '';
      },
      onEnd: (v) => {
        if (v == null || !bar.isConnected || !unchanged()) return this.finishDrag(null);
        if (kind === 'ctk') this.call('light', 'turn_on', { entity_id: id, color_temp_kelvin: v });
        else if (kind === 'colour') this.call('light', 'turn_on', { entity_id: id, hs_color: [v, 100] });
        this.finishDrag(v);
      },
    });
  }

  private openSheet(id?: string) {
    if (!id) return;
    this.sheet = id;
    this.drawnParts['s-sheet'] = null;
    this.refresh();
  }

  private get lightsOn() { return this.latest ? litLights(this.latest, this.rows, this.home.lit) : []; }

  private allOff() {
    // the rooms' groups, so they go dark together, and what is on beside them
    const groups = this.home.lit.flatMap((r) => [r.light, ...r.moreLights]);
    const covered = new Set(lightMembers(this.latest, groups));
    const alone = this.lightsOn.filter((id) => !covered.has(id));
    void this.report(this.call(...switchLights('turn_off', [...groups, ...alone])), 'All lights off');
    this.drawnParts = {};
    this.refresh();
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
    const hass = this.latest;
    if (!hass) return;
    const on = (id: string) => stateOf(hass, id) === 'on';
    const power = (...what: Parameters<typeof switchLights>) => this.call(...switchLights(...what));
    switch (d.a) {
      case 'pick':
        this.pick(d.i);
        break;
      case 'back':
        this.cover(false);
        break;
      case 'switch': {
        const { anyOn, ids } = roomLights(hass, this.rows[Number(d.i)]?.lamps);
        if (ids.length) power(anyOn ? 'turn_off' : 'turn_on', ids);
        else this.toast('Offline');
        break;
      }
      case 'lamp': {
        const lamp = this.rows[Number(d.i)]?.lamps[Number(d.n)];
        if (!lamp) break;
        const state = lampState(hass, lamp);
        if (state.na) this.toast(`${lamp.name} is offline`);
        else power(state.on ? 'turn_off' : 'turn_on', lampTarget(hass, lamp));
        break;
      }
      case 'lt':
        if (!d.e) break;
        if (d.e.startsWith('fx:')) power(on(d.e) ? 'turn_off' : 'turn_on', lightIds(d.e));
        else power('toggle', [d.e]);
        break;
      case 'room': {
        // anything on: the whole room off; else its group on
        const room = this.open?.room;
        if (!room) break;
        const own = [room.light, ...room.moreLights];
        const anyOn = own.concat(members(hass, room)).some(on);
        power(anyOn ? 'turn_off' : 'turn_on', anyOn ? own : [room.light]);
        break;
      }
      case 'scene':
        this.report(this.call('scene', 'turn_on', { entity_id: d.e }), `${d.n || 'Scene'} ✓`);
        break;
      case 'smore':
        if (!this.row) break;
        if (!this.allScenes.delete(this.row.id)) this.allScenes.add(this.row.id);
        this.refresh();
        break;
      case 'sheet':
        this.openSheet(d.e);
        break;
      case 'close':
        this.sheet = null;
        this.drawnParts['s-sheet'] = null;
        this.refresh();
        break;
      case 'info':
        if (d.e) openMoreInfo(this, d.e);
        break;
      case 'hs':
        if (d.e && d.h != null && d.s != null) this.call('light', 'turn_on', { entity_id: d.e, hs_color: [Number(d.h), Number(d.s)] });
        break;
      case 'kel':
        if (d.e && d.k != null) this.call('light', 'turn_on', { entity_id: d.e, color_temp_kelvin: Number(d.k) });
        break;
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

  /** Redraws the parts whose data changed: the background, the list, the open room, the sheet. */
  refresh() {
    const hass = this.latest;
    if (!hass) return;
    if (!this.built) this.build();
    const root = this.shadowRoot;
    const phase = skyPhase(attrOf(hass, this.home.sun, 'elevation'));
    if (phase !== this.phase) {
      this.phase = phase;
      const background = root.querySelector<HTMLElement>('.bg');
      if (background) background.style.background = skyGradient(phase);
    }
    if (this.dragging) return;
    const open = this.open;
    const row = this.row;
    if (!open || !row) return;
    const put = (id: string, html: string) => {
      const el = root.getElementById(id);
      if (!el || this.drawnParts[id] === html) return;
      this.drawnParts[id] = html;
      el.innerHTML = html;
    };
    put('s-list', listHtml(hass, this.rows, row.id));
    const { room, items } = open;
    const scenes = roomScenes(hass, room);
    put('s-room', roomHtml(hass, room, { members: members(hass, room), items, scenes, allScenes: this.allScenes.has(row.id) }));
    put('s-sheet', this.sheet ? sheetHtml(hass, this.sheet) : '');
  }
}
