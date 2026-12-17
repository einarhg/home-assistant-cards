// vacuum-panel-card: the robot vacuum page (dashboard "vacuum-map"), in the Living Room panel style.
//
//   model.js    reads the robot's state from HA
//   view.js     turns it into HTML
//   styles.js   the page's CSS
//   config.js   default entities
//   index.js    this file: the card element, and what each button does

import { BaseCard, defineCard } from '../../shared/base-card.js';
import { ConfirmTap } from '../../shared/confirm-tap.js';
import { attrOf, openMoreInfo, stateOf } from '../../shared/ha.js';
import { Pending } from '../../shared/pending.js';
import { skyPhase } from '../../shared/sky.js';
import { esc } from '../../shared/text.js';
import { MOP_PHASE } from '../../shared/vacuum.js';
import { DEFAULTS } from './config.js';
import { readPart, readRobot } from './model.js';
import { styles } from './styles.js';
import * as view from './view.js';

class VacuumPanel extends BaseCard {
  static defaults = DEFAULTS;
  static styles = styles;

  constructor() {
    super();
    this.pending = new Pending(); // options and switches just picked, until HA confirms them
    this.confirm = new ConfirmTap(() => this.redraw()); // Reset on a maintenance part needs two taps
    this.busy = ''; // short status ("Starting…") shown for a few seconds after a button press
  }

  getCardSize() {
    return 12;
  }

  /** Entities whose state is shown, so a change to any of them redraws the card. */
  _watched() {
    const c = this.config;
    const ids = [c.vacuum, c.status, c.battery, c.charging, c.area, c.time, c.mop, MOP_PHASE];
    c.settings.forEach((s) => ids.push(s.entity));
    c.toggles.forEach((t) => ids.push(t.entity));
    c.parts.forEach((p) => {
      ids.push(p.entity);
      if (p.left) ids.push(p.left);
    });
    return ids;
  }

  signature(hass) {
    const c = this.config;
    this.pending.settle(hass);
    return [
      ...this._watched().map((id) => stateOf(hass, id)),
      JSON.stringify(attrOf(hass, c.vacuum, 'vacuum.cleaning_progress')),
      this.pending.key(),
      this.confirm.armed,
      this.busy,
      skyPhase(attrOf(hass, c.sun, 'elevation')),
    ].join('|');
  }

  render() {
    const hass = this.hass;
    const c = this.config;
    const robot = readRobot(hass, c);
    const shown = (id) => this.pending.value(hass, id);
    const dnd = c.toggles.find((t) => /no_disturb/.test(t.entity));
    this._mapSrc = this._mapUrl();
    return view.page({
      config: c,
      robot,
      status: this.busy || robot.statusText,
      phase: skyPhase(attrOf(hass, c.sun, 'elevation')),
      mapUrl: this._mapSrc,
      chips: view.chips(robot, !!dnd && shown(dnd.entity) === 'on'),
      settings: c.settings.map((s) => view.settingRow(s, attrOf(hass, s.entity, 'options') || [], shown(s.entity))).join(''),
      toggles: view.toggleButtons(c.toggles, (id) => shown(id) === 'on'),
      parts: c.parts.map((p) => view.partRow(readPart(hass, p), !!p.reset && this.confirm.isArmed(p.reset))).join(''),
    });
  }

  afterRender() {
    const img = this.shadowRoot.querySelector('.map img');
    if (img)
      img.addEventListener('error', () => {
        if (img.parentNode) img.parentNode.innerHTML = view.NO_MAP;
      });
  }

  /** A new map picture doesn't redraw the page: it is loaded first, then swapped in without a flicker. */
  quietUpdate() {
    const url = this._mapUrl();
    if (!url || url === this._mapSrc) return;
    const img = this.shadowRoot.querySelector('.map img');
    if (!img) {
      this.redraw();
      return;
    }
    const next = new Image();
    next.onload = () => {
      img.src = url;
      this._mapSrc = url;
    };
    next.src = url;
  }

  onAction(d) {
    const c = this.config;
    const vacuum = c.vacuum;
    switch (d.a) {
      case 'go':
        this.call('vacuum', 'start', { entity_id: vacuum });
        this._showBusy('Starting…');
        break;
      case 'home':
        this.call('vacuum', 'return_to_base', { entity_id: vacuum });
        this._showBusy('Heading home…');
        break;
      case 'pause':
        this.call('vacuum', 'pause', { entity_id: vacuum });
        this._showBusy('Pausing…');
        break;
      case 'resume':
        this.call('vacuum', 'start', { entity_id: vacuum });
        this._showBusy('Resuming…');
        break;
      case 'kind': // start one kind of clean
        this.call('button', 'press', { entity_id: d.e });
        this._showBusy('Starting…');
        break;
      case 'locate':
        this.call('button', 'press', { entity_id: c.locate });
        this.toast('Robot is saying hello');
        break;
      case 'press': // dock jobs
        this.call('button', 'press', { entity_id: d.e });
        this.toast((d.n || 'Done') + ' ✓');
        break;
      case 'opt':
        this.pending.set(d.e, d.v);
        this.call('select', 'select_option', { entity_id: d.e, option: d.v });
        this.redraw();
        break;
      case 'tog': {
        const on = stateOf(this.hass, d.e) === 'on';
        this.pending.set(d.e, on ? 'off' : 'on');
        this.call('switch', on ? 'turn_off' : 'turn_on', { entity_id: d.e });
        this.redraw();
        break;
      }
      case 'reset':
        if (this.confirm.tap(d.e)) {
          this._resetPart(d.e);
          this.toast((d.n || 'Part') + ' reset to 100%');
        }
        this.redraw();
        break;
      case 'zoom':
        this._zoom();
        break;
      case 'info':
        openMoreInfo(this, d.e || vacuum);
        break;
      default:
    }
  }

  /** `reset` is a button entity or "miot:<siid>:<aiid>" (a MIoT action on the vacuum). */
  _resetPart(reset) {
    if (/^miot:/.test(reset)) {
      const [, siid, aiid] = reset.split(':');
      this.call('xiaomi_miot', 'call_action', { entity_id: this.config.vacuum, siid: +siid, aiid: +aiid, params: [] });
    } else this.call('button', 'press', { entity_id: reset });
  }

  /** Shows `text` as the status for a few seconds after a button press, until HA catches up. */
  _showBusy(text) {
    this.busy = text;
    clearTimeout(this._busyTimer);
    this._busyTimer = setTimeout(() => {
      this.busy = '';
      this.redraw();
    }, 6000);
    this.redraw();
  }

  _mapUrl() {
    const hass = this.hass;
    const pic = attrOf(hass, this.config.map, 'entity_picture');
    if (!pic) return '';
    return hass.hassUrl && pic.charAt(0) === '/' ? hass.hassUrl(pic) : pic;
  }

  /** Full-screen map; a tap anywhere closes it. */
  _zoom() {
    const url = this._mapUrl();
    if (!url) return;
    const box = document.createElement('div');
    box.className = 'zoom';
    box.innerHTML = `<img src="${esc(url)}" alt="Map">`;
    box.addEventListener('click', () => box.remove());
    this.shadowRoot.appendChild(box);
  }
}

defineCard('vacuum-panel-card', VacuumPanel, { name: 'Vacuum panel', description: 'Robot vacuum page in the Living Room panel style' });
