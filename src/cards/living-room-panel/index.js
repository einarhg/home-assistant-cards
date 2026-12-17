// living-room-panel-card: the Living Room wall panel (dashboard living-room), a touch screen with two pages.
// page: home   clock and chips, thermostat dial, light and scenes, cleanup and goodnight buttons, humidity
// page: music  the speaker: cover art, controls, volume, and the music library window
// After idle_seconds without a touch a big clock covers the page; smoke covers everything in red.
//
//   model.js     reads HA into what each page shows
//   view.js      the pages as HTML
//   styles.js    the CSS
//   config.js    default entities, thermostat modes
//   index.js     this file: the element, taps, sliders, the dial, timers
//
// It also defines <lr-music-browser> (src/shared/music-library.js), which other cards open with
// openLibrary(). The page is redrawn whole when what it shows changes; not while a slider or the
// dial is being dragged.

import { attrOf, navigate, openMoreInfo, stateOf } from '../../shared/ha.js';
import { defineMusicLibrary } from '../../shared/music-library.js';
import { setVolume, toggleMute, trackTime } from '../../shared/music.js';
import { clamp } from '../../shared/num.js';
import { esc } from '../../shared/text.js';
import { isCleaning } from '../../shared/vacuum.js';
import { DEFAULTS } from './config.js';
import { playPosition, readHome, readIdle, readMusic } from './model.js';
import { CSS } from './styles.js';
import { homeHtml, musicHtml } from './view.js';

const WAKE_EVENTS = ['pointerdown', 'touchstart', 'mousedown', 'keydown'];
const PRESS_EVENTS = ['touchstart', 'mousedown', 'pointerdown'];
const RELEASE_EVENTS = ['touchend', 'mouseup', 'pointerup'];

class LivingRoomPanelCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._sig = null; // what was last drawn
    this._last = Date.now(); // last touch
    this._hist = null; // humidity over 24 h
    this._histAt = 0;
    this._pt = null; // target temperature just set here
    this._ptUntil = 0;
    this._lock = false; // a slider or the dial is being dragged: don't redraw
    this._holdT = null;
  }

  static getStubConfig() {
    return { page: 'home' };
  }

  setConfig(config) {
    this._c = Object.assign({}, DEFAULTS, config || {});
    this._sig = null;
    if (this._hass) this.hass = this._hass;
  }

  getCardSize() {
    return 10;
  }

  getGridOptions() {
    return { columns: 'full', rows: 10 };
  }

  connectedCallback() {
    this._wake = () => {
      this._last = Date.now();
    };
    WAKE_EVENTS.forEach((type) => this.addEventListener(type, this._wake, true));
    this._timer = setInterval(() => this._tick(), 1e3);
    this._tick();
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    if (this._wake) WAKE_EVENTS.forEach((type) => this.removeEventListener(type, this._wake, true));
  }

  set hass(hass) {
    if (this._mb) this._mb.hass = hass;
    if (this._libOpen && this._c) {
      // the music library stays open over the page, unless there is smoke
      if (stateOf(hass, this._c.smoke) !== 'on') {
        this._hass = hass;
        this._sig = null;
        return;
      }
      this._libOpen = false;
      this._removeLib();
    }
    this._hass = hass;
    if (!this._c) return;
    if (this._lock) {
      this._sig = null;
      return;
    }
    let sig;
    try {
      sig = this._signature(hass);
    } catch (e) {
      sig = String(Math.random());
    }
    if (sig !== this._sig) {
      this._sig = sig;
      try {
        this._render();
      } catch (e) {
        this.shadowRoot.innerHTML = `<div style="padding:16px;color:#f66">Panel error: ${esc(e.message)}</div>`;
        console.error(e);
      }
    }
  }

  get hass() {
    return this._hass;
  }

  _ents() {
    const c = this._c;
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
  _signature(hass) {
    const parts = this._ents().map((id) => {
      const st = hass && hass.states ? hass.states[id] : undefined;
      return st ? `${st.state}~${JSON.stringify(st.attributes)}` : 'x';
    });
    parts.push(this._c.page, this._pt, this._hist ? this._hist.length : 0, new Date().getHours());
    return parts.join('|');
  }

  _svc(domain, service, data, target) {
    if (this._hass) this._hass.callService(domain, service, data || {}, target);
  }

  /** Goes to another view of this dashboard ("music", "home"). */
  _nav(view) {
    const dashboard = window.location.pathname.split('/').slice(0, 2).join('/');
    navigate(`${dashboard}/${view}${window.location.search || ''}`);
  }

  _toggleScript(id) {
    this._svc('script', stateOf(this._hass, id) === 'on' ? 'turn_off' : 'turn_on', { entity_id: id });
  }

  /** One thermostat step up or down; shown at once, sent to HA once the taps stop. */
  _bump(dir) {
    const c = this._c;
    const a = (this._hass.states[c.climate] || {}).attributes || {};
    const step = parseFloat(a.target_temp_step) || 0.5;
    const min = parseFloat(a.min_temp) || 7;
    const max = parseFloat(a.max_temp) || 35;
    const now = this._pt != null && Date.now() < this._ptUntil ? this._pt : parseFloat(a.temperature);
    if (!Number.isFinite(now)) return;
    this._pt = clamp(Math.round((now + dir * step) / step) * step, min, max);
    this._ptUntil = Date.now() + 3e3;
    this._sig = null;
    this._render();
    clearTimeout(this._ptT);
    this._ptT = setTimeout(() => this._svc('climate', 'set_temperature', { entity_id: c.climate, temperature: this._pt }), 700);
  }

  _onAct(d) {
    const c = this._c;
    const call = (domain, service, data) => this._svc(domain, service, data);
    switch (d.act) {
      case 'lib':
        this._openLib();
        break;
      case 'plus':
        this._bump(1);
        break;
      case 'minus':
        this._bump(-1);
        break;
      case 'mode':
        this._svc('climate', 'set_hvac_mode', { entity_id: c.climate, hvac_mode: d.mode });
        break;
      case 'light':
        this._svc('light', 'toggle', { entity_id: c.light });
        break;
      case 'scene':
        this._svc('scene', 'turn_on', { entity_id: d.ent });
        break;
      case 'scooter':
        this._toggleScript(c.scooter);
        break;
      case 'goodnight':
        this._toggleScript(c.goodnight);
        break;
      case 'cleanup':
        if (isCleaning(this._hass, c.vacuum, c.vacuum_status)) this._svc('vacuum', 'return_to_base', { entity_id: c.vacuum });
        else this._svc('vacuum', 'start', {}, { area_id: c.cleanup_area });
        break;
      case 'vac':
        this._svc('vacuum', 'start', {}, { entity_id: c.vacuum });
        break;
      case 'nav':
        this._nav(d.path);
        break;
      case 'laundry':
        this._svc('input_boolean', 'turn_off', { entity_id: c.laundry });
        break;
      case 'lock':
        this._svc('lock', stateOf(this._hass, c.lock) === 'locked' ? 'unlock' : 'lock', { entity_id: c.lock });
        break;
      case 'more':
        openMoreInfo(this, d.ent);
        break;
      case 'mp_pp':
        this._svc('media_player', 'media_play_pause', { entity_id: c.player });
        break;
      case 'mp_prev':
        this._svc('media_player', 'media_previous_track', { entity_id: c.player });
        break;
      case 'mp_next':
        this._svc('media_player', 'media_next_track', { entity_id: c.player });
        break;
      case 'mp_mute':
        toggleMute(call, this._hass, c.player);
        break;
      case 'mp_power':
        this._svc('media_player', stateOf(this._hass, c.player) === 'off' ? 'turn_on' : 'turn_off', { entity_id: c.player });
        break;
      default:
    }
  }

  /** Wires the page just drawn: buttons, the vacuum hold, the idle clock, sliders, the progress bar, the dial. */
  _bind() {
    const sr = this.shadowRoot;
    sr.querySelectorAll('[data-act]').forEach((el) =>
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this._onAct(el.dataset);
      }),
    );
    // data-hold: tap = start the vacuum, hold = send it home
    sr.querySelectorAll('[data-hold]').forEach((el) => {
      let held = false;
      const stop = () => clearTimeout(this._holdT);
      el.addEventListener('pointerdown', () => {
        held = false;
        clearTimeout(this._holdT);
        this._holdT = setTimeout(() => {
          held = true;
          this._svc('vacuum', 'return_to_base', { entity_id: this._c.vacuum });
        }, 650);
      });
      el.addEventListener('pointerup', () => {
        stop();
        if (!held) this._svc('vacuum', 'start', { entity_id: this._c.vacuum });
      });
      ['pointerleave', 'pointercancel'].forEach((type) =>
        el.addEventListener(type, () => {
          stop();
          held = true;
        }),
      );
    });
    const idle = sr.querySelector('.idle');
    if (idle) {
      const wake = (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
        this._last = Date.now();
        idle.classList.remove('on');
      };
      ['touchstart', 'click', 'mousedown'].forEach((type) => idle.addEventListener(type, wake));
    }
    const hold = () => {
      this._lock = true;
    };
    const release = () => {
      this._lock = false;
      this._sig = null;
    };
    const brightness = sr.querySelector('#lsl');
    if (brightness) {
      let sent = 0;
      const send = (final) => {
        const pct = parseInt(brightness.value, 10);
        brightness.style.setProperty('--p', `${pct}%`);
        const label = sr.querySelector('#lpct');
        if (label) label.innerHTML = `${pct}<small>%</small>`;
        const now = Date.now();
        if (final || now - sent > 250) {
          // while dragging at most 4 calls a second
          sent = now;
          if (pct <= 0) this._svc('light', 'turn_off', { entity_id: this._c.light });
          else this._svc('light', 'turn_on', { entity_id: this._c.light, brightness_pct: pct });
        }
      };
      PRESS_EVENTS.forEach((type) => brightness.addEventListener(type, hold));
      brightness.addEventListener('input', () => send(false));
      brightness.addEventListener('change', () => {
        send(true);
        setTimeout(release, 400);
      });
      RELEASE_EVENTS.forEach((type) => brightness.addEventListener(type, () => setTimeout(release, 600)));
    }
    const volume = sr.querySelector('#vsl');
    if (volume) {
      PRESS_EVENTS.forEach((type) => volume.addEventListener(type, hold));
      volume.addEventListener('input', () => volume.style.setProperty('--p', `${volume.value}%`));
      volume.addEventListener('change', () => {
        setVolume((d, s, data) => this._svc(d, s, data), this._c.player, volume.value);
        setTimeout(release, 400);
      });
      RELEASE_EVENTS.forEach((type) => volume.addEventListener(type, () => setTimeout(release, 600)));
    }
    const progress = sr.querySelector('#prog');
    if (progress)
      progress.addEventListener('click', (ev) => {
        const duration = attrOf(this._hass, this._c.player, 'media_duration');
        if (!duration) return;
        const box = progress.getBoundingClientRect();
        const f = clamp((ev.clientX - box.left) / (box.width || 1), 0, 1);
        this._svc('media_player', 'media_seek', { entity_id: this._c.player, seek_position: Math.round(f * duration) });
      });
    this._bindDial();
  }

  /** Drag the target marker around the dial (the ring, not the middle); sent to HA when let go. */
  _bindDial() {
    const svg = this.shadowRoot.querySelector('.dial svg');
    if (!svg) return;
    svg.style.touchAction = 'none';
    svg.style.cursor = 'pointer';
    const attrs = () => ((this._hass && this._hass.states && this._hass.states[this._c.climate]) || {}).attributes || {};
    // pointer to dial units
    const at = (ev) => {
      try {
        const pt = svg.createSVGPoint();
        pt.x = ev.clientX;
        pt.y = ev.clientY;
        const p = pt.matrixTransform(svg.getScreenCTM().inverse());
        return { x: p.x, y: p.y };
      } catch (e) {
        const r = svg.getBoundingClientRect();
        const s = Math.min(r.width, r.height) / 200 || 1;
        return { x: (ev.clientX - r.left - (r.width - 200 * s) / 2) / s, y: (ev.clientY - r.top - (r.height - 200 * s) / 2) / s };
      }
    };
    const tempAt = (x, y) => {
      const deg = clamp((Math.atan2(x - 100, -(y - 100)) * 180) / Math.PI, -130, 130);
      const a = attrs();
      const step = parseFloat(a.target_temp_step) || 0.5;
      const min = Math.max(10, parseFloat(a.min_temp) || 7);
      const max = Math.min(30, parseFloat(a.max_temp) || 35);
      const t = Math.round((10 + ((deg + 130) / 260) * 20) / step) * step;
      return clamp(t, min, max);
    };
    let dragging = false;
    let target = null;
    const show = (ev) => {
      const p = at(ev);
      target = tempAt(p.x, p.y);
      const a = ((-130 + (260 * (target - 10)) / 20 - 90) * Math.PI) / 180;
      const marker = svg.querySelector('circle[r="8"]');
      if (marker) {
        marker.setAttribute('cx', (100 + 96 * Math.cos(a)).toFixed(1));
        marker.setAttribute('cy', (100 + 96 * Math.sin(a)).toFixed(1));
      }
      const label = svg.querySelectorAll('text')[1];
      if (label) label.textContent = `target ${target.toFixed(1)}°`;
    };
    svg.addEventListener('pointerdown', (ev) => {
      if (!svg.querySelector('circle[r="8"]')) return;
      const p = at(ev);
      if (Math.hypot(p.x - 100, p.y - 100) < 62) return;
      dragging = true;
      this._lock = true;
      try {
        svg.setPointerCapture(ev.pointerId);
      } catch (e) {
        /* the pointer is gone already */
      }
      ev.preventDefault();
      show(ev);
    });
    svg.addEventListener('pointermove', (ev) => {
      if (!dragging) return;
      ev.preventDefault();
      show(ev);
    });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      if (target != null) {
        this._pt = target;
        this._ptUntil = Date.now() + 4e3;
        this._svc('climate', 'set_temperature', { entity_id: this._c.climate, temperature: target });
      }
      setTimeout(() => {
        this._lock = false;
        this._sig = null;
        if (this._hass) this.hass = this._hass;
      }, 300);
    };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
  }

  /** Every second: the clock, the idle cover, the music position; the humidity history every 15 min. */
  _tick() {
    const sr = this.shadowRoot;
    if (!sr || !this._c || !this._hass) return;
    const idle = readIdle(this._hass, this._c);
    sr.querySelectorAll('.clk').forEach((el) => {
      if (el.textContent !== idle.clock.time) el.textContent = idle.clock.time;
    });
    sr.querySelectorAll('.dt').forEach((el) => {
      if (el.textContent !== idle.clock.date) el.textContent = idle.clock.date;
    });
    const cover = sr.querySelector('.idle');
    if (cover) {
      const on = Date.now() - this._last > 1e3 * this._c.idle_seconds;
      if (on !== cover.classList.contains('on')) cover.classList.toggle('on', on);
    }
    if (this._c.page === 'music') this._tickMusic();
    else if (Date.now() - this._histAt > 9e5) this._loadHist();
  }

  _tickMusic() {
    const bar = this.shadowRoot.querySelector('#pbar');
    if (!bar) return;
    const p = playPosition(this._hass, this._c.player);
    if (!p) return;
    bar.style.width = `${(p.position / p.duration) * 100}%`;
    const time = this.shadowRoot.querySelector('#ptime');
    if (time) time.textContent = trackTime(p.position);
  }

  /** Humidity over the last 24 h from HA's history, as 48 half-hour averages. */
  _loadHist() {
    this._histAt = Date.now();
    const hass = this._hass;
    if (!hass || !hass.callWS) return;
    const end = new Date();
    const start = new Date(end.getTime() - 864e5);
    const id = this._c.humidity;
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
        if (!this._lock) this._render();
      })
      .catch(() => {
        this._hist = [];
      });
  }

  _render() {
    if (this._c && this._c.page !== 'music') this._libOpen = false;
    const idle = readIdle(this._hass, this._c);
    if (this._c.page === 'music') this.shadowRoot.innerHTML = musicHtml(readMusic(this._hass, this._c), CSS, idle);
    else {
      const pending = this._pt != null && Date.now() < this._ptUntil ? this._pt : null;
      this.shadowRoot.innerHTML = homeHtml(readHome(this._hass, this._c, pending, this._hist), this._c, CSS, idle);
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
    this._mb.entity = this._c.player;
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
if (!customElements.get('living-room-panel-card')) customElements.define('living-room-panel-card', LivingRoomPanelCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'living-room-panel-card', name: 'Living room wall panel', description: 'Touch panel UI for the living room (home + music pages)' });

