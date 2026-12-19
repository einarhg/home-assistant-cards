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

import { freshNumber, outsideReading } from '../../shared/outside.js';
import { BaseCard, defineCard } from '../../shared/base-card.js';
import { ConfirmTap } from '../../shared/confirm-tap.js';
import { ThermostatTargets, dragDial } from '../../shared/dial.js';
import { attrOf, navigate, openMoreInfo, stateObj, stateOf } from '../../shared/ha.js';
import { bindPlayer, openLibrary, playerSignature, tickPlayers } from '../../shared/music.js';
import { Pending } from '../../shared/pending.js';
import { skyGradient, skyPhase } from '../../shared/sky.js';
import { esc } from '../../shared/text.js';
import { subscribeForecast } from '../../shared/weather.js';
import { clock } from '../../shared/time.js';
import { VacuumControl } from '../../shared/vacuum.js';
import { WASHER_ENTRY } from '../../shared/washer.js';
import { DEFAULTS } from './config.js';
import { laundrySection, minutesLeft, optionsOf } from './laundry.js';
import { lightsOn, readHealth } from './model.js';
import { styles } from './styles.js';
import * as view from './view.js';

/** Sections in drawing order; each fills the element with id "s-<name>". */
const SECTIONS = ['alert', 'head', 'climate', 'rooms', 'actions', 'vacuum', 'music', 'laundry', 'security', 'weather', 'health', 'history'];

const PAGE = `<style>${styles}</style><div class="bg"></div><div class="shade"></div> <div class="wrap"><div id="s-alert"></div><div class="head" id="s-head"></div> <div class="cols"> <div class="col"><div class="card" id="s-climate"></div><div class="card" id="s-rooms"></div> <div class="pair"><div class="card" id="s-laundry"></div><div class="card" id="s-security"></div></div> <div class="card" id="s-history"></div></div> <div class="col"><div class="card" id="s-actions"></div><div class="card" id="s-vacuum"></div><div class="mus" id="s-music"></div><div class="card" id="s-weather"></div><div class="card" id="s-health"></div></div> </div></div><div class="toast"></div>`;

/** State and last update of each entity, for section signatures. */
const stamps = (hass, ids) =>
  ids
    .map((id) => {
      const s = stateObj(hass, id);
      return s ? s.state + '~' + s.last_updated : 'x';
    })
    .join('|');

class OverviewPanel extends BaseCard {
  vacuumControl = new VacuumControl(this);

  constructor() {
    super();
    this.sigs = {}; // each section's signature when last drawn
    this.confirm = new ConfirmTap(() => this.refresh()); // washer Abort needs two taps
    this.targets = new ThermostatTargets(this);
    this.options = new Pending(); // washer options just picked, until HA reports them
    this.forecast = null; // daily forecast, pushed by HA
    this.tempHistory = null; // the chart's data: { r, start, end, err } once loaded
    this.historyVersion = 0;
    this.built = false;
  }

  static defaults = DEFAULTS;

  setConfig(config) {
    this.sigs = {};
    super.setConfig({ ...config, washer: { ...DEFAULTS.washer, ...config?.washer } });
  }

  getCardSize() {
    return 20;
  }

  update(hass) {
    this._subscribe();
    this.refresh();
    if (this.library) this.library.setHass(hass);
  }

  connectedCallback() {
    clearInterval(this._clockTimer);
    this._clockTimer = setInterval(() => {
      if (this._hass) this.refresh();
    }, 2e4);
    clearInterval(this._historyTimer);
    this._historyTimer = setInterval(() => this._loadHistory(), 6e5);
    clearInterval(this._musicTimer);
    this._musicTimer = setInterval(() => tickPlayers(this.shadowRoot, this._hass), 1e3);
    if (this._hass) {
      this._subscribe();
      this.refresh();
    }
  }

  disconnectedCallback() {
    clearInterval(this._clockTimer);
    clearInterval(this._musicTimer);
    clearInterval(this._historyTimer);
    if (this._forecastStop) this._forecastStop();
    this._forecastStop = null;
    if (this.library) this.library.close();
  }

  /** Subscribes to the daily forecast, and loads the temperature history the first time. */
  _subscribe() {
    const hass = this._hass;
    const c = this.config;
    if (!this._forecastStop && stateObj(hass, c.weather))
      this._forecastStop = subscribeForecast(hass, c.weather, 'daily', (forecast) => {
        this.forecast = forecast;
        this.refresh();
      });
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
    root.addEventListener('pointerdown', (ev) => {
      if (ev.target.classList?.contains('hit')) this._dragDial(ev, ev.target);
    });
    bindPlayer(root, () => ({
      hass: this._hass,
      call: (domain, service, data) => this.call(domain, service, data),
      card: this,
      volumeDrag: (active) => {
        this.volumeDragging = active;
        if (!active) this.refresh();
      },
      library: (id) => {
        if (!this.library) this.library = openLibrary(this, this._hass, id, () => (this.library = null));
      },
    }));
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
    this.options.settle(hass);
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
          JSON.stringify(outsideReading(hass, c)),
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
            .join('|') + c.climates.map((r) => this.targets.get(r.entity)).join(',')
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
            return s ? s.state + JSON.stringify([s.attributes.brightness, s.attributes.rgb_color, s.attributes.current_temperature, s.attributes.current_humidity]) : 'x';
          })
          .join('|');
      }
      case 'actions':
        return c.actions.map((a) => stateOf(hass, a.script)).join('|') + armed;
      case 'vacuum':
        return [stateOf(hass, c.vacuum), stateOf(hass, c.vacuum_status), stateOf(hass, c.vacuum_battery), stateOf(hass, c.vacuum_area), stateOf(hass, c.vacuum_time), this.vacuumControl.busy].join('|');
      case 'music':
        return playerSignature(hass, c.player);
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
          JSON.stringify(outsideReading(hass, c)),
          stateOf(hass, c.outside_hum),
          JSON.stringify(this.forecast),
        ].join('|');
      case 'health':
        return JSON.stringify(readHealth(hass)) + stateOf(hass, c.lock) + stateOf(hass, c.smoke);
      case 'history':
        return this.historyVersion + '|' + c.history.map((h) => freshNumber(hass, h.entity)).join(',');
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
        return view.vacuumSection(hass, c, this.vacuumControl.busy);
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
        this.report(this.call('lock', 'lock', { entity_id: c.lock }), 'Locking…');
        break;
      case 'unlock':
        this._disarm();
        this.report(this.call('lock', 'unlock', { entity_id: c.lock }), 'Unlocking…');
        break;
      case 'script':
        this._disarm();
        this.report(this.call('script', 'turn_on', { entity_id: d.e }), (d.n || 'Done') + ' ✓');
        break;
      case 'tstep':
        this.targets.step(d.e, Number(d.d));
        break;
      case 'vgo':
        this.vacuumControl.toggle();
        break;
      case 'nav':
        navigate(d.p);
        break;
      case 'guest':
        this.report(this.call('input_boolean', 'toggle', { entity_id: c.guest }), 'Guest mode switched');
        break;
      case 'emptied':
        this.report(this.call('input_boolean', 'turn_off', { entity_id: c.laundry }), 'Marked as emptied');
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
      this.options.track(this, el.dataset.sel, this.call('select', 'select_option', { entity_id: el.dataset.sel, option: el.value }));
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
      this.options.track(this, p.id, this.call('select', 'select_option', { entity_id: p.id, option: p.v }));
    }
  }

  /** Dragging a dial's ring moves its target dot; letting go sets the target. */
  _dragDial(ev, ring) {
    dragDial(ev, ring, this.targets, ring.dataset.e, {
      dot: ring.ownerSVGElement.querySelector('.mk'),
      lock: (active) => {
        this.dragging = active;
        if (!active) this.sigs.climate = null;
      },
    });
  }
}

defineCard('overview-panel-card', OverviewPanel, { name: 'Overview panel', description: 'System Overview in the Living Room panel style' });
