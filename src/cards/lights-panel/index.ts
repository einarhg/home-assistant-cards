// lights-panel-card: every room's lights on one page (dashboard dashboard-test), in the Living Room look.
// A room card has a power button, brightness, its Hue scenes and a tile per light; the tune button (or
// holding a tile) opens a sheet with brightness, warmth, colour and effect.
//
//   model.ts     the rooms' lights and scenes; numbered lights of one kind become one tile
//   view.ts      header, room card and adjust sheet as HTML
//   styles.ts    the CSS
//   config.ts    rooms (from house.js), scene order and icons, colour and white buttons
//   index.ts     this file: the element, what each control does, redrawing
//
// Built on SectionCard (clicks on data-a, service calls, toast). Each part (header, each room, the sheet)
// redraws on its own when what it shows changes, and nothing redraws while a slider is dragged.

import { bindHold } from '../../shared/hold.ts';
import { SectionCard, defineCard } from '../../shared/base-card.ts';
import { attrOf, openMoreInfo, stateOf } from '../../shared/ha.ts';
import type { HassServices, HassStates, ServiceData } from '../../shared/ha.ts';
import { dragBrightness, dragLevel, sameLightTargets } from '../../shared/level-bar.ts';
import { brightnessTargets, hasColorTemp, powerDomain } from '../../shared/lights.ts';
import { skyGradient, skyPhase } from '../../shared/sky.ts';
import { DEFAULTS } from './config.ts';
import type { LightsConfig } from './config.ts';
import { allLights, lightIds, members, roomItems, withGroups } from './model.ts';
import { roomScenes } from '../../shared/scenes.ts';
import type { LightItem } from './model.ts';
import { esc } from '../../shared/text.ts';
import { panelLinks, panelStyles } from '../../shared/panels.ts';
import { CSS } from './styles.ts';
import { headHtml, roomHtml, sheetHtml } from './view.ts';

type LightsHass = HassStates & HassServices;

class LightsPanel extends SectionCard<LightsConfig, LightsHass> {
  _sigs: Record<string, string | null | undefined>;
  _built: boolean;
  _sheet: string | null;
  _phase: ReturnType<typeof skyPhase> | null = null;
  _drag: boolean;
  _allScenes: Record<string, boolean | undefined>;
  _items: LightItem[][] = [];
  _wired: boolean | undefined;
  _dt: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    super();
    this._sigs = {}; // each part's signature when last drawn
    this._built = false;
    this._sheet = null; // the light whose adjust sheet is open
    this._drag = false; // a slider is being dragged
    this._allScenes = {}; // rooms showing all their scenes
  }

  protected override get defaults() { return LightsPanel.defaults; }
  static defaults = DEFAULTS;

  override setConfig(config?: Partial<LightsConfig> | null) {
    this._sigs = {};
    this._built = false;
    this._phase = null;
    this._sheet = null;
    this._allScenes = {};
    this._drag = false;
    clearTimeout(this._dt);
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
    this._items = this.config.rooms.map((room) => roomItems(hass, room, this.config.split));
    // Close a stale adjustment sheet before it can target a different group.
    if (this._sheet && !this.config.rooms.some((room) => room.group === this._sheet)
        && !this._items.some((items) => items.some(({ id }) => id === this._sheet))) {
      this._sheet = null;
    }
    this._hass = withGroups(hass, this._items);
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

  /** The page with empty parts, and the listeners for sliders, the effect list and holding a tile. */
  _build() {
    const root = this.shadowRoot;
    root.innerHTML = `<style>${CSS}${panelStyles}</style><div class="bg"></div><div class="shade"></div><div class="wrap">${panelLinks("lights")}<div class="head" id="s-head"></div><div class="filters" role="group" aria-label="Show lights by room"><button data-filter="all" aria-pressed="true">All rooms</button>${this.config.rooms.map((r,i) => `<button data-filter="${i}" aria-pressed="false">${esc(r.name)}</button>`).join('')}</div><div class="rooms" id="s-rooms">${this.config.rooms.map((r, i) => `<div class="card room" id="r-${i}"></div>`).join('')}</div></div><div id="s-sheet"></div><div class="toast"></div>`;
    root.querySelector('.filters')?.addEventListener('click', ev => {
      const button = ev.target;
      if (!(button instanceof HTMLButtonElement)) return;
      const filter = button.dataset.filter;
      for (const b of root.querySelectorAll('[data-filter]')) b.setAttribute('aria-pressed', String(b === button));
      const grid = root.getElementById('s-rooms')!;
      grid.classList.toggle('focused', filter !== 'all');
      for (const room of grid.children) room.toggleAttribute('hidden', filter !== 'all' && room.id !== 'r-' + filter);
    });
    this._built = true;
    if (this._wired) return;
    this._wired = true;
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
    this._sigs.sheet = null;
    this.refresh();
  }

  override async onAction(d: DOMStringMap) {
    const hass = this._hass;
    if (!hass) return;
    const c = this.config;
    const on = (id: string) => stateOf(hass, id) === 'on';
    const lightsOn = () => allLights(hass, c.rooms).filter(on);
    const power = (service: 'turn_on' | 'turn_off' | 'toggle', ids: string[]) =>
      this.call(powerDomain(ids), service, { entity_id: ids });
    switch (d.a) {
      case 'lt':
        if (!d.e) break;
        if (d.e.startsWith('fx:')) power(on(d.e) ? 'turn_off' : 'turn_on', lightIds(d.e));
        else power('toggle', [d.e]);
        break;
      case 'room': {
        // anything on: the whole room off; else its group on
        const room = c.rooms[Number(d.i)];
        if (!room) break;
        const own = [room.group].concat(room.extra || []);
        const anyOn = own.concat(members(hass, room)).some(on);
        power(anyOn ? 'turn_off' : 'turn_on', anyOn ? own : [room.group]);
        break;
      }
      case 'scene':
        this.report(this.call('scene', 'turn_on', { entity_id: d.e }), `${d.n || 'Scene'} ✓`);
        break;
      case 'smore':
        if (d.i == null) break;
        this._allScenes[d.i] = !this._allScenes[d.i];
        this._sigs[`r${d.i}`] = null;
        this.refresh();
        break;
      case 'sheet':
        this._open(d.e);
        break;
      case 'close':
        this._sheet = null;
        this._sigs.sheet = null;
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
        this.report(power('turn_off', c.rooms.map((r) => r.group).concat(...c.rooms.map((r) => r.extra || []))), 'All lights off');
        this._sigs = {};
        this.refresh();
        break;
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

  /** Redraws the parts whose data changed: the background, the header, each room, the sheet. */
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
    const sceneIds = Object.keys(hass.states ?? {}).filter(id => id.startsWith('scene.'));
    const lights = allLights(hass, c.rooms);
    const head = headHtml(hass, c.rooms, lights);
    if (head !== this._sigs.head) {
      this._sigs.head = head;
      const header = root.getElementById('s-head');
      if (header) header.innerHTML = head;
    }
    c.rooms.forEach((room, i) => {
      const scenes = roomScenes(hass, room, sceneIds);
      const html = roomHtml(hass, room, i, { members: members(hass, room), items: this._items[i] ?? [], scenes, allScenes: !!this._allScenes[i] });
      if (html === this._sigs[`r${i}`]) return;
      this._sigs[`r${i}`] = html;
      const el = root.getElementById(`r-${i}`);
      if (el) {
        const hidden = el.hidden;
        el.outerHTML = html;
        if (hidden) root.getElementById(`r-${i}`)!.hidden = true;
      }
    });
    const sheet = this._sheet ? sheetHtml(hass, this._sheet) : '';
    if (sheet !== this._sigs.sheet) {
      this._sigs.sheet = sheet;
      const panel = root.getElementById('s-sheet');
      if (panel) panel.innerHTML = sheet;
    }
  }
}

defineCard('lights-panel-card', LightsPanel, { name: 'Lights panel', description: 'Lights page in the Living Room panel style' });
