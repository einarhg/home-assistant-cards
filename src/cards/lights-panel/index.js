// lights-panel-card: every room's lights on one page (dashboard dashboard-test), in the Living Room look.
// A room card has a power button, brightness, its Hue scenes and a tile per light; the tune button (or
// holding a tile) opens a sheet with brightness, warmth, colour and effect.
//
//   model.js     the rooms' lights and scenes; numbered lights of one kind become one tile
//   view.js      header, room card and adjust sheet as HTML
//   styles.js    the CSS
//   config.js    rooms (from house.js), scene order and icons, colour and white buttons
//   index.js     this file: the element, what each control does, redrawing
//
// Built on BaseCard (clicks on data-a, service calls, toast). Each part (header, each room, the sheet)
// redraws on its own when what it shows changes, and nothing redraws while a slider is dragged.

import { BaseCard, defineCard } from '../../shared/base-card.js';
import { attrOf, openMoreInfo, stateObj, stateOf } from '../../shared/ha.js';
import { dragLevel } from '../../shared/level-bar.js';
import { hasColorTemp, isDimmable } from '../../shared/lights.js';
import { skyGradient, skyPhase } from '../../shared/sky.js';
import { DEFAULTS } from './config.js';
import { allLights, lightIds, members, roomItems, roomScenes, withGroups } from './model.js';
import { CSS } from './styles.js';
import { headHtml, roomHtml, sheetHtml } from './view.js';

class LightsPanel extends BaseCard {
  constructor() {
    super();
    this._sigs = {}; // each part's signature when last drawn
    this._built = false;
    this._sheet = null; // the light whose adjust sheet is open
    this._drag = false; // a slider is being dragged
    this._groups = {}; // light group found for each set of lights
    this._allScenes = {}; // rooms showing all their scenes
  }

  setConfig(config) {
    this.config = Object.assign({}, DEFAULTS, config || {});
    this._sigs = {};
    this._built = false;
    if (this._hass) this.refresh();
  }

  getCardSize() {
    return 14;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this.config) return;
    this._hass = withGroups(hass, this.config.rooms, this.config.split, this._groups);
    this.refresh();
  }

  get hass() {
    return this._hass;
  }

  /** Service call; a made-up group ("fx:a,b") is sent as its lights. */
  call(domain, service, data) {
    if (data && data.entity_id) {
      const ids = [].concat(...[].concat(data.entity_id).map(lightIds));
      data = Object.assign({}, data, { entity_id: ids.length === 1 ? ids[0] : ids });
    }
    return super.call(domain, service, data);
  }

  /** The page with empty parts, and the listeners for sliders, the effect list and holding a tile. */
  _build() {
    const root = this.shadowRoot;
    root.innerHTML = `<style>${CSS}</style><div class="bg"></div><div class="shade"></div><div class="wrap"><div class="head" id="s-head"></div><div class="rooms" id="s-rooms">${this.config.rooms.map((r, i) => `<div class="card room" id="r-${i}"></div>`).join('')}</div></div><div id="s-sheet"></div><div class="toast"></div>`;
    // the click that ends holding a tile is not a tap (BaseCard's click listener comes after this one)
    root.addEventListener(
      'click',
      (ev) => {
        if (this._lp) {
          this._lp = false;
          ev.stopPropagation();
        }
      },
      true,
    );
    root.addEventListener('change', (ev) => {
      const el = ev.target;
      if (!el) return;
      if (el.dataset && el.dataset.fx) this.call('light', 'turn_on', { entity_id: el.dataset.fx, effect: el.value });
    });
    root.addEventListener('pointerdown', (ev) => {
      this._lp = false;
      const el = ev.target;
      const bar = el && el.closest ? el.closest('[data-lv]') : null;
      if (bar) {
        this._drag = true;
        this._dragBar(bar, ev);
        return;
      }
      // hold a light tile (not its tune button) for its adjust sheet
      const tile = el && el.closest ? el.closest('.lt') : null;
      if (!tile || (el.closest && el.closest('.tb'))) return;
      clearTimeout(this._lpt);
      this._lpt = setTimeout(() => {
        this._lp = true;
        this._open(tile.dataset.e);
      }, 550);
    });
    // after letting go of a slider the page may redraw again
    const released = () => {
      clearTimeout(this._lpt);
      if (!this._drag) return;
      clearTimeout(this._dt);
      this._dt = setTimeout(() => {
        this._drag = false;
        this.refresh();
      }, 800);
    };
    root.addEventListener('pointerup', released);
    root.addEventListener('pointercancel', released);
    root.addEventListener('pointerleave', () => clearTimeout(this._lpt));
    this._built = true;
  }

  /**
   * Brightness, warmth or colour: press or drag along its level bar (data-lv bri, ctk or hue); sets the light
   * when let go. Brightness under 2 % is off.
   */
  _dragBar(bar, ev) {
    ev.preventDefault();
    const kind = bar.dataset.lv;
    const id = bar.dataset.e;
    const num = (k, d) => (bar.dataset[k] != null ? +bar.dataset[k] : d);
    const value = bar.querySelector('.lvb-v');
    dragLevel(bar, ev, {
      lo: num('lo', 0),
      hi: num('hi', 100),
      step: num('step', 1),
      onMove: (v) => {
        if (kind === 'bri') bar.classList.toggle('on', v >= 2);
        if (value) value.textContent = kind === 'bri' ? (v >= 2 ? `${v}%` : 'Off') : kind === 'ctk' ? `${v}K` : '';
      },
      onEnd: (v) => {
        if (v == null) return;
        if (kind === 'bri') {
          if (v < 2) this.call('light', 'turn_off', { entity_id: id });
          else this.call('light', 'turn_on', { entity_id: id, brightness_pct: v });
        } else if (kind === 'ctk') this.call('light', 'turn_on', { entity_id: id, color_temp_kelvin: v });
        else if (kind === 'hue') this.call('light', 'turn_on', { entity_id: id, hs_color: [v, 100] });
        this._sigs = {};
      },
    });
  }

  _open(id) {
    this._sheet = id;
    this._sigs.sheet = null;
    this.refresh();
  }

  onAction(d) {
    const hass = this._hass;
    const c = this.config;
    const on = (id) => stateOf(hass, id) === 'on';
    const lightsOn = (test) => allLights(hass, c.rooms).filter((id) => on(id) && test(hass, id));
    switch (d.a) {
      case 'lt':
        if (String(d.e).indexOf('fx:') === 0) this.call('light', on(d.e) ? 'turn_off' : 'turn_on', { entity_id: d.e });
        else this.call('light', 'toggle', { entity_id: d.e });
        break;
      case 'room': {
        // anything on: the whole room off; else its group on
        const room = c.rooms[+d.i];
        const own = [room.group].concat(room.extra || []);
        const anyOn = own.concat(members(hass, room)).some(on);
        this.call('light', anyOn ? 'turn_off' : 'turn_on', { entity_id: anyOn ? own : room.group });
        break;
      }
      case 'scene':
        this.call('scene', 'turn_on', { entity_id: d.e });
        this.toast(`${d.n || 'Scene'} ✓`);
        break;
      case 'smore':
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
        openMoreInfo(this, d.e);
        break;
      case 'hs':
        this.call('light', 'turn_on', { entity_id: d.e, hs_color: [+d.h, +d.s] });
        break;
      case 'kel':
        this.call('light', 'turn_on', { entity_id: d.e, color_temp_kelvin: +d.k });
        break;
      case 'alloff':
        this.call('light', 'turn_off', { entity_id: c.rooms.map((r) => r.group).concat(...c.rooms.map((r) => r.extra || [])) });
        this.toast('All lights off');
        this._sigs = {};
        this.refresh();
        break;
      case 'dim': {
        const ids = lightsOn(isDimmable);
        if (ids.length) this.call('light', 'turn_on', { entity_id: ids, brightness_pct: 30, transition: 2 });
        this.toast('Dimmed to 30%');
        break;
      }
      case 'warm': {
        const ids = lightsOn(hasColorTemp);
        if (ids.length) this.call('light', 'turn_on', { entity_id: ids, color_temp_kelvin: 2700, transition: 2 });
        this.toast('Warm white');
        break;
      }
      case 'bright': {
        const ids = lightsOn(isDimmable);
        if (ids.length) this.call('light', 'turn_on', { entity_id: ids, brightness_pct: 100, transition: 1 });
        const whites = ids.filter((id) => hasColorTemp(hass, id));
        if (whites.length) this.call('light', 'turn_on', { entity_id: whites, color_temp_kelvin: 4e3 });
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
      root.querySelector('.bg').style.background = skyGradient(phase);
    }
    if (this._drag) return;
    const look = (id) => {
      const st = stateObj(hass, id);
      if (!st) return 'x';
      const a = st.attributes;
      return [st.state, a.brightness, a.rgb_color, a.color_temp_kelvin, a.effect].join(',');
    };
    const lights = allLights(hass, c.rooms);
    const head = lights.map(look).join('|');
    if (head !== this._sigs.head) {
      this._sigs.head = head;
      root.getElementById('s-head').innerHTML = headHtml(hass, c.rooms, lights);
    }
    c.rooms.forEach((room, i) => {
      const scenes = roomScenes(hass, room);
      const sig = [room.group].concat(members(hass, room)).map(look).join('|') + scenes.map((s) => s.id).join(',');
      if (sig === this._sigs[`r${i}`]) return;
      this._sigs[`r${i}`] = sig;
      const el = root.getElementById(`r-${i}`);
      if (el) el.outerHTML = roomHtml(hass, room, i, { members: members(hass, room), items: roomItems(hass, room, c.split, this._groups), scenes, allScenes: !!this._allScenes[i] });
    });
    const sheet = this._sheet ? look(this._sheet) + JSON.stringify(attrOf(hass, this._sheet, 'effect_list') || []) : '';
    if (sheet !== this._sigs.sheet) {
      this._sigs.sheet = sheet;
      root.getElementById('s-sheet').innerHTML = this._sheet ? sheetHtml(hass, this._sheet) : '';
    }
  }
}

defineCard('lights-panel-card', LightsPanel, { name: 'Lights panel', description: 'Lights page in the Living Room panel style' });
