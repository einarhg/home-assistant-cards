// living-room-panel-card: the Living Room wall panel (dashboard living-room), a touch screen with two pages.
// page: home   clock and chips, thermostat dial, light and scenes, cleanup and goodnight buttons, humidity
// page: music  the speaker: cover art, controls, volume, and the music library window
// Smoke covers everything in red.
//
//   model.js     reads HA into what each page shows
//   view.js      the pages as HTML
//   styles.js    the CSS
//   config.js    default entities, thermostat modes
//   index.js     this file: the element, taps, sliders, the dial, timers
//
// It shows the music library (<lr-music-browser>, src/shared/music-library.js) inside its music page;
// other cards open it over the page with openLibrary(). The page is redrawn whole when what it shows changes; not while a slider or the
// dial is being dragged.

import { outsideReading } from '../../shared/outside.js';
import { BaseCard, defineCard } from '../../shared/base-card.js';
import { ThermostatTargets, dragDial } from '../../shared/dial.js';
import { navigate, openMoreInfo, stateOf } from '../../shared/ha.js';
import { dragBrightness } from '../../shared/level-bar.js';
import { defineMusicLibrary } from '../../shared/music-library.js';
import { bindPlayer, playerHtml, tickPlayers } from '../../shared/music.js';
import { clamp } from '../../shared/num.js';
import { clock } from '../../shared/time.js';
import { VacuumControl } from '../../shared/vacuum.js';
import { DEFAULTS } from './config.js';
import { readHome, readMusic } from './model.js';
import { CSS } from './styles.js';
import { homeHtml, musicHtml } from './view.js';

class LivingRoomPanelCard extends BaseCard {
  vacuumControl = new VacuumControl(this);

  static actionKey = 'act';
  static defaults = DEFAULTS;

  constructor() {
    super();
    bindPlayer(this.shadowRoot, () => ({
      hass: this._hass,
      call: (domain, service, data) => this.call(domain, service, data),
      card: this,
      volumeDrag: (active) => {
        this.volumeDragging = active;
        if (!active) this.redraw();
      },
      library: () => this._openLib(),
    }));
    this._hist = null; // humidity over 24 h
    this._histAt = 0;
    this.targets = new ThermostatTargets(this);
  }

  static getStubConfig() {
    return { page: 'home' };
  }

  getCardSize() {
    return 10;
  }

  getGridOptions() {
    return { columns: 'full', rows: 10 };
  }

  connectedCallback() {
    this._timer = setInterval(() => this._tick(), 1e3);
    this._tick();
  }

  disconnectedCallback() {
    clearInterval(this._timer);
  }

  shouldUpdate(hass) {
    if (this._mb) this._mb.hass = hass;
    if (this._libOpen) {
      if (stateOf(hass, this.config.smoke) !== 'on') return false;
      this._libOpen = false;
      this._removeLib();
    }
    return !this.volumeDragging && !this.draggingDial && !this.draggingLight;
  }

  _ents() {
    const c = this.config;
    return [
      c.climate,
      c.light,
      c.scooter,
      c.goodnight,
      c.vacuum_status,
      c.vacuum,
      c.humidity,
      c.room_temp,
      c.weather,
      c.outside_temp,
      c.sun,
      c.player,
      c.washer,
      c.lock,
      c.smoke,
      c.laundry,
      c.washer_remaining,
    ].concat((c.scenes || []).map((s) => s.entity));
  }

  /** What the page shows, as one string: it redraws only when this changes (and every hour). */
  signature(hass) {
    return [JSON.stringify(outsideReading(hass, this.config)), this.sigOf(hass, this._ents()), this.config.page, this.vacuumControl.busy, this.targets.get(this.config.climate), this._hist?.length, new Date().getHours()].join('|');
  }

  /** Goes to another view of this dashboard ("music", "home"). */
  _nav(view) {
    const dashboard = window.location.pathname.split('/').slice(0, 2).join('/');
    navigate(`${dashboard}/${view}${window.location.search || ''}`);
  }

  /** Turns a script or switch on, or off while it's on (a running script reads as on). */
  _toggle(id) {
    this.call(id.split('.')[0], stateOf(this._hass, id) === 'on' ? 'turn_off' : 'turn_on', { entity_id: id });
  }

  onAction(d) {
    const c = this.config;
    switch (d.act) {
      case 'plus':
      case 'minus':
        this.targets.step(c.climate, d.act === 'plus' ? 1 : -1);
        break;
      case 'mode':
        this.call('climate', 'set_hvac_mode', { entity_id: c.climate, hvac_mode: d.mode });
        break;
      case 'light':
        this.call('light', 'toggle', { entity_id: c.light });
        break;
      case 'scene':
        this.call('scene', 'turn_on', { entity_id: d.ent });
        break;
      case 'scooter':
        this._toggle(c.scooter);
        break;
      case 'goodnight':
        this._toggle(c.goodnight);
        break;
      case 'cleanup':
        this.vacuumControl.toggle(c.cleanup_area);
        break;
      case 'nav':
        this._nav(d.path);
        break;
      case 'laundry':
        this.call('input_boolean', 'turn_off', { entity_id: c.laundry });
        break;
      case 'lock':
        this.call('lock', stateOf(this._hass, c.lock) === 'locked' ? 'unlock' : 'lock', { entity_id: c.lock });
        break;
      case 'more':
        openMoreInfo(this, d.ent);
        break;
      default:
    }
  }

  /** Wires the page just drawn: sliders and the thermostat dial. */
  _bind() {
    const sr = this.shadowRoot;
    const bar = sr.querySelector('#lsl');
    if (bar) bar.addEventListener('pointerdown', (ev) => {
      clearTimeout(this._releaseLight);
      this.draggingLight = true;
      dragBrightness(bar, ev, this, this.config.light, {
        preview: (pct) => {
          const label = sr.querySelector('#lpct');
          if (label) label.innerHTML = pct + '<small>%</small>';
        },
        finish: (pct) => {
          this._releaseLight = setTimeout(() => {
            this.draggingLight = false;
            this.redraw();
          }, pct == null ? 0 : 700);
        },
      });
    });
    this._bindDial();
  }

  /** Drag the target marker around the dial (the ring, not the middle); sent to HA when let go. */
  _bindDial() {
    const ring = this.shadowRoot.querySelector('.dial .hit');
    if (!ring) return;
    ring.addEventListener('pointerdown', (ev) => {
      dragDial(ev, ring, this.targets, this.config.climate, {
        dot: ring.ownerSVGElement.querySelector('.mk'),
        lock: (active) => { this.draggingDial = active; },
      });
    });
  }

  /** Every second: the clock, the music position; the humidity history every 15 min. */
  _tick() {
    if (this._hass && this.config && this.config.page !== 'music' && this._minute !== Math.floor(Date.now() / 60000)) {
      this._minute = Math.floor(Date.now() / 60000);
      this.update(this._hass);
    }
    const sr = this.shadowRoot;
    if (!sr || !this.config || !this._hass) return;
    const now = clock(this.config.time_zone, this._hass);
    sr.querySelectorAll('.clk').forEach((el) => {
      if (el.textContent !== now.time) el.textContent = now.time;
    });
    sr.querySelectorAll('.dt').forEach((el) => {
      if (el.textContent !== now.date) el.textContent = now.date;
    });
    if (this.config.page === 'music') this._tickMusic();
    else if (Date.now() - this._histAt > 9e5) this._loadHist();
  }

  _tickMusic() {
    tickPlayers(this.shadowRoot, this._hass);
  }

  /** Humidity over the last 24 h from HA's history, as 48 half-hour averages. */
  _loadHist() {
    this._histAt = Date.now();
    const hass = this._hass;
    if (!hass || !hass.callWS) return;
    const end = new Date();
    const start = new Date(end.getTime() - 864e5);
    const id = this.config.humidity;
    hass
      .callWS({
        type: 'history/history_during_period',
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        entity_ids: [id],
        include_start_time_state: true,
        significant_changes_only: false,
        minimal_response: true,
        no_attributes: true,
      })
      .then((r) => {
        const points = [];
        ((r && r[id]) || []).forEach((o) => {
          const v = parseFloat(o.s != null ? o.s : o.state);
          let t = o.lu != null ? 1e3 * o.lu : Date.parse(o.last_updated || o.last_changed || o.lc || '');
          if (o.lc != null && typeof o.lc === 'number') t = 1e3 * o.lc;
          if (Number.isFinite(v) && Number.isFinite(t)) points.push([t, v]);
        });
        const t0 = start.getTime();
        const span = end.getTime() - t0;
        const sums = new Array(48).fill(0);
        const counts = new Array(48).fill(0);
        points.forEach(([t, v]) => {
          const i = clamp(Math.floor(((t - t0) / span) * 48), 0, 47);
          sums[i] += v;
          counts[i]++;
        });
        // each half hour's average; a half hour with no reading keeps the last value
        const values = [];
        let last = points.length ? points[0][1] : null;
        for (let i = 0; i < 48; i++) {
          if (counts[i]) last = sums[i] / counts[i];
          if (last != null) values.push(last);
        }
        this._hist = values;
        this._sig = null;
        this.redraw();
      })
      .catch(() => {
        this._hist = [];
      });
  }

  render() {
    if (this.config && this.config.page !== 'music') this._libOpen = false;
    if (this.config.page === 'music') this.shadowRoot.innerHTML = musicHtml(readMusic(this._hass, this.config), CSS, playerHtml(this._hass, this.config.player, { page: true, power: true }));
    else {
      const pending = this.targets.get(this.config.climate);
      this.shadowRoot.innerHTML = homeHtml(readHome(this._hass, this.config, pending, this._hist, this.vacuumControl.busy), this.config, CSS);
    }
    this._bind();
    this._tick();
    if (this._libOpen && this._mb) this.shadowRoot.appendChild(this._mb);
  }

  /** Opens the music library over the music page; it closes itself after starting something. */
  _openLib() {
    if (!this._mb) {
      this._mb = document.createElement('lr-music-browser');
      this._mb.addEventListener('lr-close', () => this._closeLib());
      this._mb.addEventListener('lr-played', () => this._closeLib());
    }
    this._mb.entity = this.config.player;
    this._mb.hass = this._hass;
    this._libOpen = true;
    this.shadowRoot.appendChild(this._mb);
  }

  _removeLib() {
    if (this._mb && this._mb.parentNode) this._mb.parentNode.removeChild(this._mb);
  }

  _closeLib() {
    this._libOpen = false;
    this._removeLib();
    this._sig = null;
    if (this._hass) this.hass = this._hass;
  }
}

defineMusicLibrary();
defineCard('living-room-panel-card', LivingRoomPanelCard, { name: 'Living room wall panel', description: 'Touch panel UI for the living room (home + music pages)' });
