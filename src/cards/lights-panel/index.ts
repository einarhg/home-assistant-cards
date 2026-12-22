// lights-panel-card: every room's lights, as the Lights tab of the Home Map (attribute `framed`) and on a page of
// its own (dashboard dashboard-test). A list of the rooms, with the lamps the Home Map counts, and beside it the open
// room: power, brightness, its Hue scenes and a tile per light; the tune button (or holding a tile) opens a sheet
// with brightness, warmth, colour and effect. On a narrow screen the open room covers the list.
//
//   model.ts     the rooms' lights and scenes; numbered lights of one kind become one tile
//   view.ts      the list, the room card and the adjust sheet as HTML
//   styles.ts    the CSS
//   config.ts    rooms (from house.js), scene order and icons, colour and white buttons
//   index.ts     this file: the element, what each control does, redrawing
//
// Built on SectionCard (clicks on data-a, service calls, toast). Each part (the list, the room, the sheet)
// redraws on its own when what it shows changes, and nothing redraws while a slider is dragged.

import { bindHold } from '../../shared/hold.ts';
import { SectionCard, defineCard } from '../../shared/base-card.ts';
import { attrOf, openMoreInfo, stateOf } from '../../shared/ha.ts';
import type { HassServices, HassStates, ServiceData } from '../../shared/ha.ts';
import { dragBrightness, dragLevel, sameLightTargets } from '../../shared/level-bar.ts';
import { brightnessTargets, fixtureState, fixtureTarget, hasColorTemp, lightMembers, powerDomain, roomLights } from '../../shared/lights.ts';
import { skyGradient, skyPhase } from '../../shared/sky.ts';
import { DEFAULTS } from './config.ts';
import type { LightsConfig } from './config.ts';
import { lightIds, lightRows, litLights, members, openRoom, withGroups } from './model.ts';
import { roomScenes } from '../../shared/scenes.ts';
import type { LightRow } from './model.ts';
import { CSS } from './styles.ts';
import { everyHtml, listHtml, roomHtml, sheetHtml } from './view.ts';

type LightsHass = HassStates & HassServices;

class LightsPanel extends SectionCard<LightsConfig, LightsHass> {
  _sigs: Record<string, string | null | undefined>;
  _built: boolean;
  _sheet: string | null;
  _phase: ReturnType<typeof skyPhase> | null = null;
  _drag: boolean;
  /** The rooms showing all their scenes. */
  _allScenes = new Set<string>();
  _rows: LightRow[] = [];
  /** The room beside the list. */
  _row: LightRow | undefined;
  _over = false;
  _room: ReturnType<typeof openRoom> | undefined;
  _wired: boolean | undefined;
  _dt: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    super();
    this._sigs = {}; // each part's signature when last drawn
    this._built = false;
    this._sheet = null; // the light whose adjust sheet is open
    this._drag = false; // a slider is being dragged
  }

  protected override get defaults() { return LightsPanel.defaults; }
  static defaults = DEFAULTS;

  override setConfig(config?: Partial<LightsConfig> | null) {
    this._sigs = {};
    this._built = false;
    this._phase = null;
    this._sheet = null;
    this._allScenes.clear();
    this._row = undefined;
    this._drag = false;
    clearTimeout(this._dt);
    this._rows = lightRows(config?.rooms ?? DEFAULTS.rooms);
    super.setConfig(config);
  }

  override getCardSize() {
    return 14;
  }

  disconnectedCallback() {
    clearTimeout(this._dt);
    this._drag = false;
    this._sigs = {};
  }

  override update(hass: LightsHass | undefined) {
    if (!hass) return;
    this._row ??= this._rows.find(({ id }) => id === this.config.main) ?? this._rows[0];
    if (!this._row) return;
    const open = this._room = openRoom(hass, this._row, this.config.rooms, this.config.split);
    // Close a stale adjustment sheet before it can target a different group.
    if (this._sheet && this._sheet !== open.room.group && !open.items.some(({ id }) => id === this._sheet)) this._sheet = null;
    this._hass = withGroups(hass, [open.items, open.made]);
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
    const row = this._rows.find((r) => r.id === id);
    if (!row) return;
    this._row = row;
    this._sheet = null;
    this._cover(over);
    if (this._hass) this.update(this._hass);
  }

  _cover(open: boolean) {
    this._over = open;
    this.shadowRoot.querySelector('.split')?.classList.toggle('open', open);
  }

  /** The page with empty parts, and the listeners for sliders, the effect list and holding a tile. */
  _build() {
    const root = this.shadowRoot;
    root.innerHTML = `<style>${CSS}</style><div class="bg"></div><div class="shade"></div><div class="page"><div class="split${this._over ? ' open' : ''}"><div class="card list" id="s-list"></div><div class="detail"><button class="rb back" data-a="back" aria-label="All rooms"><ha-icon icon="mdi:arrow-left"></ha-icon></button><div id="s-room"></div><div class="card">${everyHtml}</div></div></div></div><div id="s-sheet"></div><div class="toast"></div>`;
    this._built = true;
    if (this._wired) return;
    this._wired = true;
    // Dragging a room's bar sideways dims it; scrolling up and down stays with the list.
    bindHold(root, '.rows .lvb', (bar) => this._pick(bar.dataset.i), {
      ignore: 'button',
      drag: (bar, ev) => {
        const ids = roomLights(this._hass, this._rows[Number(bar.dataset.i)]).ids;
        if (!brightnessTargets(this._hass, ids).length) return;
        clearTimeout(this._dt);
        this._drag = true;
        dragBrightness(bar, ev, this, ids, { finish: (v) => this.finishDrag(v) });
      },
    });
    bindHold(root, '.lt', (tile: HTMLElement) => this._open(tile.dataset.e), { ignore: '.tb,[data-lv]' });
    root.addEventListener('change', (ev) => {
      const el = ev.target;
      if (el instanceof HTMLSelectElement && el.dataset.fx) this.call('light', 'turn_on', { entity_id: el.dataset.fx, effect: el.value });
    });
    root.addEventListener('pointerdown', (ev) => {
      const el = ev.target;
      const bar = el instanceof Element ? el.closest('[data-lv]') : null;
      if (bar instanceof HTMLElement && ev instanceof PointerEvent && ev.isPrimary && ev.button === 0) {
        clearTimeout(this._dt);
        this._drag = true;
        this._dragBar(bar, ev);
        return;
      }
    });
  }

  /** A room picked here is also the one the Home Map's other tabs open on. */
  _pick(index?: string) {
    const row = this._rows[Number(index)];
    if (!row) return;
    this.showRoom(row.id, true);
    this.dispatchEvent(new CustomEvent('room-picked', { detail: row.id }));
  }

  private finishDrag(value: number | null) {
    this._sigs = {}; // a cancelled gesture also changed the live DOM
    clearTimeout(this._dt);
    const release = () => {
      this._drag = false;
      this.refresh();
    };
    if (value == null) release();
    else {
      // Keep the preview until HA has had a chance to report the new value.
      this._dt = setTimeout(release, 800);
    }
  }

  /**
   * Brightness, warmth or colour: press or drag along its level bar (data-lv bri, ctk or hue); sets the light
   * when let go. Brightness under 2 % is off.
   */
  _dragBar(bar: HTMLElement, ev: PointerEvent) {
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
        else if (kind === 'hue') this.call('light', 'turn_on', { entity_id: id, hs_color: [v, 100] });
        this.finishDrag(v);
      },
    });
  }

  _open(id?: string) {
    if (!id) return;
    this._sheet = id;
    this._sigs['s-sheet'] = null;
    this.refresh();
  }

  override async onAction(d: DOMStringMap) {
    const hass = this._hass;
    if (!hass) return;
    const c = this.config;
    const on = (id: string) => stateOf(hass, id) === 'on';
    const lightsOn = () => litLights(hass, this._rows, c.rooms);
    const power = (service: 'turn_on' | 'turn_off' | 'toggle', ids: string[]) =>
      this.call(powerDomain(ids), service, { entity_id: ids });
    switch (d.a) {
      case 'pick':
        this._pick(d.i);
        break;
      case 'back':
        this._cover(false);
        break;
      case 'switch': {
        const { anyOn, ids } = roomLights(hass, this._rows[Number(d.i)]);
        if (ids.length) power(anyOn ? 'turn_off' : 'turn_on', ids);
        else this.toast('Offline');
        break;
      }
      case 'lamp': {
        const lamp = this._rows[Number(d.i)]?.fixtures[Number(d.n)];
        if (!lamp) break;
        const state = fixtureState(hass, lamp);
        if (state.na) this.toast(`${lamp.name} is offline`);
        else power(state.on ? 'turn_off' : 'turn_on', fixtureTarget(hass, lamp));
        break;
      }
      case 'lt':
        if (!d.e) break;
        if (d.e.startsWith('fx:')) power(on(d.e) ? 'turn_off' : 'turn_on', lightIds(d.e));
        else power('toggle', [d.e]);
        break;
      case 'room': {
        // anything on: the whole room off; else its group on
        const room = this._room?.room;
        if (!room) break;
        const own = [room.group, ...('extra' in room ? room.extra ?? [] : [])];
        const anyOn = own.concat(members(hass, room)).some(on);
        power(anyOn ? 'turn_off' : 'turn_on', anyOn ? own : [room.group]);
        break;
      }
      case 'scene':
        this.report(this.call('scene', 'turn_on', { entity_id: d.e }), `${d.n || 'Scene'} ✓`);
        break;
      case 'smore':
        if (!this._row) break;
        if (!this._allScenes.delete(this._row.id)) this._allScenes.add(this._row.id);
        this.refresh();
        break;
      case 'sheet':
        this._open(d.e);
        break;
      case 'close':
        this._sheet = null;
        this._sigs['s-sheet'] = null;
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
      case 'alloff': {
        // the rooms' groups, so they go dark together, and what is on beside them
        const groups = c.rooms.flatMap((r) => [r.group, ...(r.extra ?? [])]);
        const covered = new Set(lightMembers(hass, groups));
        this.report(power('turn_off', [...groups, ...lightsOn().filter((id) => !covered.has(id))]), 'All lights off');
        this._sigs = {};
        this.refresh();
        break;
      }
      case 'dim': {
        const ids = brightnessTargets(hass, lightsOn());
        if (ids.length) this.report(this.call('light', 'turn_on', { entity_id: ids, brightness_pct: 30, transition: 2 }), 'Dimmed to 30%');
        break;
      }
      case 'warm': {
        const ids = lightsOn().filter(id => hasColorTemp(hass, id));
        if (ids.length) this.report(this.call('light', 'turn_on', { entity_id: ids, color_temp_kelvin: 2700, transition: 2 }), 'Warm white');
        break;
      }
      case 'bright': {
        const ids = brightnessTargets(hass, lightsOn());
        if (!ids.length || !(await this.call('light', 'turn_on', { entity_id: ids, brightness_pct: 100, transition: 1 }))) return;
        const whites = ids.filter((id) => hasColorTemp(hass, id));
        if (whites.length && !(await this.call('light', 'turn_on', { entity_id: whites, color_temp_kelvin: 4e3 }))) return;
        this.toast('Bright');
        break;
      }
      default:
    }
  }

  /** Redraws the parts whose data changed: the background, the list, the open room, the sheet. */
  refresh() {
    const hass = this._hass;
    const c = this.config;
    if (!hass || !c) return;
    if (!this._built) this._build();
    const root = this.shadowRoot;
    const phase = skyPhase(attrOf(hass, c.sun, 'elevation'));
    if (phase !== this._phase) {
      this._phase = phase;
      const background = root.querySelector<HTMLElement>('.bg');
      if (background) background.style.background = skyGradient(phase);
    }
    if (this._drag) return;
    const open = this._room;
    const row = this._row;
    if (!open || !row) return;
    const put = (id: string, html: string) => {
      const el = root.getElementById(id);
      if (!el || this._sigs[id] === html) return;
      this._sigs[id] = html;
      el.innerHTML = html;
    };
    put('s-list', listHtml(hass, this._rows, row.id));
    const { room, items } = open;
    const scenes = room.scenes ? roomScenes(hass, room) : [];
    put('s-room', roomHtml(hass, room, { members: members(hass, room), items, scenes, allScenes: this._allScenes.has(row.id) }));
    put('s-sheet', this._sheet ? sheetHtml(hass, this._sheet) : '');
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lights-panel-card': LightsPanel;
  }
}

defineCard('lights-panel-card', LightsPanel, { name: 'Lights panel', description: 'Lights page in the Living Room panel style' });
