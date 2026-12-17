// overview-panel-card: the System Overview page (dashboard system-overview), in the Living Room
// panel style. Each section (climate, rooms, laundry, …) redraws on its own when its data
// changes, so a dial being dragged or an open list isn't reset by unrelated updates.
//
//   view.js      HTML of each section
//   laundry.js   the laundry section (and which settings each washer program allows)
//   model.js     lights on, home health
//   styles.js    the page's CSS
//   config.js    default entities
//   index.js     this file: the card element, its sections, and what each control does
//
// It uses BaseCard for clicks on data-a controls, service calls and the toast, but draws
// section by section instead of redrawing the whole card.

import { BaseCard, defineCard } from '../../shared/base-card.js';
import { ConfirmTap } from '../../shared/confirm-tap.js';
import { polar } from '../../shared/dial.js';
import { attrOf, navigate, openMoreInfo, stateObj, stateOf } from '../../shared/ha.js';
import { openLibrary, setVolume, toggleMute } from '../../shared/music.js';
import { clamp, oneDecimal } from '../../shared/num.js';
import { Pending } from '../../shared/pending.js';
import { skyGradient, skyPhase } from '../../shared/sky.js';
import { esc } from '../../shared/text.js';
import { clock } from '../../shared/time.js';
import { isCleaning } from '../../shared/vacuum.js';
import { WASHER_ENTRY } from '../../shared/washer.js';
import { DEFAULTS } from './config.js';
import { laundrySection, minutesLeft, optionsOf } from './laundry.js';
import { lightsOn, readHealth } from './model.js';
import { styles } from './styles.js';
import * as view from './view.js';

/** Sections in drawing order; each fills the element with id "s-<name>". */
const SECTIONS = ['alert', 'head', 'climate', 'rooms', 'actions', 'vacuum', 'music', 'laundry', 'security', 'weather', 'health', 'history'];

const PAGE = `<style>${styles}</style><div class="bg"></div><div class="shade"></div> <div class="wrap"><div id="s-alert"></div><div class="head" id="s-head"></div> <div class="cols"> <div class="col"><div class="card" id="s-climate"></div><div class="card" id="s-rooms"></div> <div class="pair"><div class="card" id="s-laundry"></div><div class="card" id="s-security"></div></div> <div class="card" id="s-history"></div></div> <div class="col"><div class="card" id="s-actions"></div><div class="card" id="s-vacuum"></div><div class="card mus" id="s-music"></div><div class="card" id="s-weather"></div><div class="card" id="s-health"></div></div> </div></div><div class="toast"></div>`;

/** State and last update of each entity, for section signatures. */
const stamps = (hass, ids) =>
  ids
    .map((id) => {
      const s = stateObj(hass, id);
      return s ? s.state + '~' + s.last_updated : 'x';
    })
    .join('|');

class OverviewPanel extends BaseCard {
  constructor() {
    super();
    this.sigs = {}; // each section's signature when last drawn
    this.confirm = new ConfirmTap(() => this.refresh()); // washer Abort needs two taps
    this.targets = {}; // thermostat targets just set, until HA reports them: entity → { v, until }
    this.options = new Pending(); // washer options just picked, until HA reports them
    this.forecast = null; // daily forecast, pushed by HA
    this.tempHistory = null; // the chart's data: { r, start, end, err } once loaded
    this.historyVersion = 0;
    this.busy = ''; // vacuum: "Starting…" for a few seconds after a press
    this.built = false;
  }

  setConfig(config) {
    this.config = Object.assign({}, DEFAULTS, config || {});
    this.config.washer = Object.assign({}, DEFAULTS.washer, (config && config.washer) || {});
    this.sigs = {};
    if (this._hass) this.refresh();
  }

  getCardSize() {
    return 20;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this.config) return;
    this._subscribe();
    this.refresh();
    if (this.library) this.library.setHass(hass);
  }

  get hass() {
    return this._hass;
  }

  connectedCallback() {
    clearInterval(this._clockTimer);
    this._clockTimer = setInterval(() => {
      if (this._hass) this.refresh();
    }, 2e4);
    clearInterval(this._historyTimer);
    this._historyTimer = setInterval(() => this._loadHistory(), 6e5);
    if (this._hass) {
      this._subscribe();
      this.refresh();
    }
  }

  disconnectedCallback() {
    clearInterval(this._clockTimer);
    clearInterval(this._historyTimer);
    if (this._forecastUnsub) {
      Promise.resolve(this._forecastUnsub)
        .then((unsub) => {
          try {
            if (unsub) unsub();
          } catch (e) {
            /* already gone */
          }
        })
        .catch(() => {});
      this._forecastUnsub = null;
    }
    if (this.library) this.library.close();
  }

  /** Subscribes to the daily forecast, and loads the temperature history the first time. */
  _subscribe() {
    const hass = this._hass;
    const c = this.config;
    if (!this._forecastUnsub && hass && hass.connection && hass.connection.subscribeMessage && stateObj(hass, c.weather))
      try {
        this._forecastUnsub = hass.connection.subscribeMessage(
          (msg) => {
            this.forecast = (msg && msg.forecast) || [];
            this.refresh();
          },
          { type: 'weather/subscribe_forecast', forecast_type: 'daily', entity_id: c.weather },
        );
        Promise.resolve(this._forecastUnsub).catch(() => {
          this._forecastUnsub = null;
        });
      } catch (e) {
        this._forecastUnsub = null;
      }
    if (!this._historyLoaded && hass && hass.callWS) {
      this._historyLoaded = true;
      this._loadHistory();
    }
  }

  /** The last 24 hours of the chart's sensors (again every 10 minutes). */
  _loadHistory() {
    const hass = this._hass;
    const c = this.config;
    if (!hass || !hass.callWS) return;
    const end = new Date();
    const start = new Date(end.getTime() - 864e5);
    hass
      .callWS({
        type: 'history/history_during_period',
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        entity_ids: c.history.map((h) => h.entity),
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      })
      .then((r) => {
        this.tempHistory = { r: r || {}, start: start.getTime(), end: end.getTime() };
        this.historyVersion++;
        this.refresh();
      })
      .catch(() => {
        this.tempHistory = { r: {}, start: start.getTime(), end: end.getTime(), err: true };
        this.historyVersion++;
        this.refresh();
      });
  }

  /** The page with empty sections, and the listeners for lists, the volume slider and the dials. */
  _build() {
    const root = this.shadowRoot;
    root.innerHTML = PAGE;
    root.addEventListener('change', (ev) => this._pickNotOffered(ev), true); // runs first, may stop the next one
    root.addEventListener('change', (ev) => this._onChange(ev));
    root.addEventListener('input', (ev) => {
      const el = ev.target;
      if (el && el.classList && el.classList.contains('vsl')) {
        this.volumeDragging = true;
        el.style.setProperty('--p', el.value + '%');
      }
    });
    root.addEventListener('pointerdown', (ev) => {
      const el = ev.target;
      if (el && el.classList && el.classList.contains('hit')) this._dragDial(ev, el);
      else if (el && el.classList && el.classList.contains('vsl')) this.volumeDragging = true;
    });
    // After letting go of the volume slider, the music section may redraw again.
    const released = () => {
      if (!this.volumeDragging) return;
      clearTimeout(this._volumeTimer);
      this._volumeTimer = setTimeout(() => {
        this.volumeDragging = false;
        this.refresh();
      }, 600);
    };
    root.addEventListener('pointerup', released);
    root.addEventListener('pointercancel', released);
    this.built = true;
  }

  /** Draws the sections whose data changed (all of them the first time). */
  refresh() {
    this._retryPick();
    const hass = this._hass;
    const c = this.config;
    if (!hass || !c) return;
    if (!this.built) this._build();
    const root = this.shadowRoot;
    const phase = skyPhase(attrOf(hass, c.sun, 'elevation'));
    if (phase !== this.phase) {
      this.phase = phase;
      root.querySelector('.bg').style.background = skyGradient(phase);
    }
    const now = Date.now();
    this.options.settle(hass);
    Object.keys(this.targets).forEach((id) => {
      const t = this.targets[id];
      if (now > t.until || Math.abs(parseFloat(attrOf(hass, id, 'temperature')) - t.v) < 0.01) delete this.targets[id];
    });
    for (const name of SECTIONS) {
      if (name === 'climate' && this.dragging) continue; // not under the finger
      if (name === 'music' && this.volumeDragging) continue;
      if (name === 'laundry' && root.activeElement && root.activeElement.tagName === 'SELECT') continue; // a list is open
      let sig;
      try {
        sig = this._signature(name);
      } catch (e) {
        sig = 'err' + Math.random();
      }
      if (sig === this.sigs[name]) continue;
      this.sigs[name] = sig;
      const el = root.getElementById('s-' + name);
      if (!el) continue;
      try {
        el.innerHTML = this._html(name);
      } catch (e) {
        el.innerHTML = `<div class="msg">Error: ${esc(e.message)}</div>`;
        console.error(e);
      }
      el.querySelectorAll('img').forEach((img) =>
        img.addEventListener('error', () => {
          if (img.parentNode) img.parentNode.removeChild(img);
        }),
      );
    }
  }

  /** What a section shows, as a string: the section redraws when it changes. */
  _signature(name) {
    const hass = this._hass;
    const c = this.config;
    const w = c.washer;
    const armed = this.confirm.armed;
    switch (name) {
      case 'alert':
        return stateOf(hass, c.smoke);
      case 'head':
        return [
          clock(c.time_zone, hass).time,
          lightsOn(hass),
          stateOf(hass, c.person),
          stateOf(hass, c.weather),
          stateOf(hass, c.outside_temp),
          attrOf(hass, c.weather, 'humidity'),
          stateOf(hass, c.lock),
          armed,
          stateOf(hass, w.op),
          stateOf(hass, c.laundry),
          minutesLeft(hass, w),
          stateOf(hass, c.door),
          stateOf(hass, c.guest),
        ].join('|');
      case 'climate':
        return (
          c.climates
            .map((room) => {
              const s = stateObj(hass, room.entity);
              if (!s) return 'x';
              const a = s.attributes;
              return [s.state, a.current_temperature, a.temperature, a.hvac_action].join(',');
            })
            .join('|') + JSON.stringify(this.targets)
        );
      case 'rooms': {
        const ids = [];
        c.rooms.forEach((room) => {
          [room.light, room.temp, room.humidity, room.climate].forEach((id) => id && ids.push(id));
          const members = attrOf(hass, room.light, 'entity_id');
          if (Array.isArray(members)) members.forEach((id) => ids.push(id));
        });
        return ids
          .map((id) => {
            const s = stateObj(hass, id);
            return s ? s.state + JSON.stringify([s.attributes.brightness, s.attributes.rgb_color, s.attributes.current_temperature]) : 'x';
          })
          .join('|');
      }
      case 'actions':
        return c.actions.map((a) => stateOf(hass, a.script)).join('|') + armed;
      case 'vacuum':
        return [stateOf(hass, c.vacuum), stateOf(hass, c.vacuum_status), stateOf(hass, c.vacuum_battery), stateOf(hass, c.vacuum_area), stateOf(hass, c.vacuum_time), this.busy].join('|');
      case 'music': {
        const s = stateObj(hass, c.player);
        if (!s) return 'x';
        const a = s.attributes;
        return [s.state, a.media_title, a.media_artist, a.entity_picture, a.volume_level, a.is_volume_muted].join('|');
      }
      case 'laundry':
        return (
          stamps(hass, [w.op, w.power_switch, w.power_state, w.active, w.program, w.progress, w.finished, w.temp, w.spin, w.start, w.pause, w.abort, w.count, c.laundry].concat(w.errors)) +
          '|' +
          minutesLeft(hass, w) +
          armed +
          this.options.key() +
          (this.loading ? 1 : 0)
        );
      case 'security':
        return stamps(hass, [c.lock, c.door, c.smoke].concat(c.curtains.map((x) => x.entity))) + c.curtains.map((x) => attrOf(hass, x.entity, 'current_position')).join(',') + armed;
      case 'weather':
        return [
          stateOf(hass, c.weather),
          attrOf(hass, c.weather, 'temperature'),
          attrOf(hass, c.weather, 'wind_speed'),
          stateOf(hass, c.outside_temp),
          stateOf(hass, c.outside_hum),
          JSON.stringify(this.forecast),
        ].join('|');
      case 'health':
        return JSON.stringify(readHealth(hass)) + stateOf(hass, c.lock) + stateOf(hass, c.smoke);
      case 'history':
        return this.historyVersion + '|' + c.history.map((h) => stateOf(hass, h.entity)).join(',');
      default:
        return '';
    }
  }

  _html(name) {
    const hass = this._hass;
    const c = this.config;
    switch (name) {
      case 'alert':
        return view.alertSection(hass, c);
      case 'head':
        return view.headSection(hass, c, { clock: clock(c.time_zone, hass), lights: lightsOn(hass) });
      case 'climate':
        return view.climateSection(hass, c, this.targets);
      case 'rooms':
        return view.roomsSection(hass, c);
      case 'actions':
        return view.actionsSection(hass, c);
      case 'vacuum':
        return view.vacuumSection(hass, c, this.busy);
      case 'music':
        return view.musicSection(hass, c);
      case 'laundry':
        return laundrySection(hass, c.washer, {
          waiting: stateOf(hass, c.laundry) === 'on',
          shown: (id) => this.options.value(hass, id),
          pendingProgram: this.options.get(c.washer.program),
          loading: this.loading,
          abortArmed: this.confirm.isArmed('abort'),
        });
      case 'security':
        return view.securitySection(hass, c);
      case 'weather':
        return view.weatherSection(hass, c, this.forecast);
      case 'health':
        return view.healthSection(hass, c, readHealth(hass));
      case 'history':
        return view.historySection(hass, c, this.tempHistory);
      default:
        return '';
    }
  }

  onAction(d) {
    const hass = this._hass;
    const c = this.config;
    const call = (domain, service, data) => this.call(domain, service, data);
    switch (d.a) {
      case 'info':
        openMoreInfo(this, d.e);
        break;
      case 'light':
        this.call('light', 'toggle', { entity_id: d.e });
        break;
      case 'lock':
        this.call('lock', 'lock', { entity_id: c.lock });
        this.toast('Locking…');
        break;
      case 'unlock':
        this._disarm();
        this.call('lock', 'unlock', { entity_id: c.lock });
        this.toast('Unlocking…');
        break;
      case 'script':
        this._disarm();
        this.call('script', 'turn_on', { entity_id: d.e });
        this.toast((d.n || 'Done') + ' ✓');
        break;
      case 'tstep':
        this._stepTarget(d.e, parseFloat(d.d));
        break;
      case 'vgo':
        if (isCleaning(hass, c.vacuum, c.vacuum_status)) {
          this.call('vacuum', 'return_to_base', { entity_id: c.vacuum });
          this._showBusy('Heading home…');
        } else {
          this.call('vacuum', 'start', { entity_id: c.vacuum });
          this._showBusy('Starting…');
        }
        break;
      case 'nav':
        navigate(d.p);
        break;
      case 'mp': // player buttons: data-s is the media_player service
        this.call('media_player', d.s, { entity_id: c.player });
        break;
      case 'mute':
        toggleMute(call, hass, c.player);
        break;
      case 'lib':
        if (!this.library) this.library = openLibrary(this, hass, c.player, () => (this.library = null));
        break;
      case 'guest':
        this.call('input_boolean', 'toggle', { entity_id: c.guest });
        this.toast('Guest mode switched');
        break;
      case 'emptied':
        this.call('input_boolean', 'turn_off', { entity_id: c.laundry });
        this.toast('Marked as emptied');
        break;
      case 'wpower':
        this.call('switch', 'toggle', { entity_id: c.washer.power_switch });
        break;
      case 'wbtn':
        this.call('button', 'press', { entity_id: d.e });
        break;
      case 'wabort': {
        const confirmed = this.confirm.tap('abort');
        this.refresh();
        if (confirmed) this.call('button', 'press', { entity_id: c.washer.abort });
        break;
      }
      case 'cover': // data-s is the cover service
        this.call('cover', d.s, { entity_id: d.e });
        break;
      default:
    }
  }

  /** Another button was used: a first tap on Abort no longer counts. */
  _disarm() {
    this.confirm.clear();
    this.refresh();
  }

  /** − and + on a dial: one step from the target (or from one just set). */
  _stepTarget(id, dir) {
    const s = stateObj(this._hass, id);
    if (!s) return;
    const a = s.attributes;
    const step = parseFloat(a.target_temp_step) || 0.5;
    const from = this.targets[id] ? this.targets[id].v : parseFloat(a.temperature);
    if (!Number.isFinite(from)) return;
    const t = clamp(Math.round((from + dir * step) / step) * step, parseFloat(a.min_temp) || 7, parseFloat(a.max_temp) || 35);
    this.targets[id] = { v: t, until: Date.now() + 5e3 };
    this.call('climate', 'set_temperature', { entity_id: id, temperature: t });
    this.refresh();
  }

  /** Shows `text` as the vacuum's state for a few seconds after a press, until HA catches up. */
  _showBusy(text) {
    this.busy = text;
    clearTimeout(this._busyTimer);
    this._busyTimer = setTimeout(() => {
      this.busy = '';
      this.refresh();
    }, 6e3);
    this.refresh();
  }

  /** A list changed (washer settings), or the volume slider was let go. */
  _onChange(ev) {
    const el = ev.target;
    if (!el) return;
    const c = this.config;
    if (el.dataset && el.dataset.sel) {
      try {
        el.blur();
      } catch (e) {
        /* nothing focused */
      }
      this.options.set(el.dataset.sel, el.value);
      this.call('select', 'select_option', { entity_id: el.dataset.sel, option: el.value });
    } else if (el.classList && el.classList.contains('vsl')) {
      this.volumeDragging = false;
      setVolume((domain, service, data) => this.call(domain, service, data), c.player, el.value);
    }
    // A new program: the washer loads its settings a moment later, so show "Updating…" meanwhile.
    if (el.dataset && c && c.washer && el.dataset.sel === c.washer.program) {
      clearTimeout(this._loadingTimer);
      this.loading = true;
      this._loadingTimer = setTimeout(() => {
        this.loading = false;
        this.refresh();
      }, 3e3);
      this.refresh();
    }
  }

  /**
   * The washer's temperature and spin lists freeze when its integration loads, so a value the new
   * program allows may not be offered yet. Then the washer is reloaded first, and the value is set
   * once it is offered (_retryPick), within 25 seconds.
   */
  _pickNotOffered(ev) {
    const el = ev.target;
    const c = this.config;
    if (!(el && el.dataset && c && c.washer)) return;
    const id = el.dataset.sel;
    if (id !== c.washer.temp && id !== c.washer.spin) return;
    if (optionsOf(this._hass, id).indexOf(el.value) > -1) return;
    ev.stopPropagation();
    try {
      el.blur();
    } catch (e) {
      /* nothing focused */
    }
    this.options.set(id, el.value, 25e3);
    this.waitingPick = { id, v: el.value, until: Date.now() + 25e3 };
    this.toast('Refreshing washer settings…');
    this.call('homeassistant', 'reload_config_entry', { entry_id: c.washer.entry_id || WASHER_ENTRY });
    this.refresh();
  }

  /** Sets a value picked in _pickNotOffered once the washer offers it, or gives up after 25 seconds. */
  _retryPick() {
    const p = this.waitingPick;
    const hass = this._hass;
    if (!p || !hass) return;
    if (Date.now() > p.until) {
      this.waitingPick = null;
      this.options.drop(p.id);
      this.toast('The washer did not accept that setting');
      return;
    }
    const s = hass.states[p.id];
    if (s && s.state !== 'unavailable' && optionsOf(hass, p.id).indexOf(p.v) > -1) {
      this.waitingPick = null;
      this.options.set(p.id, p.v);
      this.call('select', 'select_option', { entity_id: p.id, option: p.v });
    }
  }

  /** Dragging a dial's ring moves its target dot; letting go sets the target. */
  _dragDial(ev, ring) {
    const id = ring.dataset.e;
    const svg = ring.ownerSVGElement;
    const cell = ring.closest('.dc');
    if (!svg || !cell) return;
    const s = stateObj(this._hass, id);
    if (!s) return;
    const a = s.attributes;
    const step = parseFloat(a.target_temp_step) || 0.5;
    const min = Math.max(parseFloat(a.min_temp) || 7, 10);
    const max = Math.min(parseFloat(a.max_temp) || 35, 30);
    /** The target under the pointer, or null when the dial isn't laid out. */
    const targetAt = (e) => {
      const box = svg.getBoundingClientRect();
      if (!box.width) return null;
      const x = (200 * (e.clientX - box.left)) / box.width - 100;
      const y = (200 * (e.clientY - box.top)) / box.height - 100;
      const angle = clamp((180 * Math.atan2(x, -y)) / Math.PI, view.DIAL_FROM, view.DIAL_TO);
      return clamp(Math.round((10 + ((angle - view.DIAL_FROM) / 260) * 20) / step) * step, min, max);
    };
    const dot = svg.querySelector('.mk');
    const label = svg.querySelector('.tg');
    const show = (t) => {
      const p = polar(100, 100, 96, view.dialAngle(t));
      if (dot) {
        dot.setAttribute('cx', p[0].toFixed(1));
        dot.setAttribute('cy', p[1].toFixed(1));
        dot.setAttribute('r', '10');
      }
      if (label) label.textContent = 'target ' + oneDecimal(t) + '°';
    };
    let target = targetAt(ev);
    if (target == null) return;
    ev.preventDefault();
    try {
      ring.setPointerCapture(ev.pointerId);
    } catch (e) {
      /* not a real pointer */
    }
    this.dragging = true;
    cell.classList.add('drag');
    show(target);
    const move = (e) => {
      const t = targetAt(e);
      if (t == null) return;
      target = t;
      show(t);
    };
    const end = (commit) => {
      ring.removeEventListener('pointermove', move);
      ring.removeEventListener('pointerup', up);
      ring.removeEventListener('pointercancel', cancel);
      cell.classList.remove('drag');
      this.dragging = false;
      const now = parseFloat(a.temperature);
      if (commit && target != null && !(Math.abs(now - target) < 0.01)) {
        this.targets[id] = { v: target, until: Date.now() + 5e3 };
        this.call('climate', 'set_temperature', { entity_id: id, temperature: target });
      }
      this.sigs.climate = null;
      this.refresh();
    };
    const up = () => end(true);
    const cancel = () => end(false);
    ring.addEventListener('pointermove', move);
    ring.addEventListener('pointerup', up);
    ring.addEventListener('pointercancel', cancel);
  }
}

defineCard('overview-panel-card', OverviewPanel, { name: 'Overview panel', description: 'System Overview in the Living Room panel style' });
