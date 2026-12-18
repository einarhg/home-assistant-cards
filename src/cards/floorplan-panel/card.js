// floorplan-panel-card: the Home Map. This file holds the card itself: its life (config, hass, timers),
// when to redraw, fitting the plan to the screen, and what several parts need (fixtures, rooms, popups).
// The parts each keep their own state, taps and drawing:
//
//   map-part.js      the floor plan: building it, its taps, lights, rooms, badges, TV, speaker
//   glow-part.js     light on the floor from lamps, sun and moon
//   robot-part.js    the robot vacuum's dot and track
//   header-part.js   the top bar: clock, summary, chips
//   side-part.js     the side panel (music, weather, vacuum, lights) and the top bar's taps
//   sheet-part.js    the room sheet and its buttons
//   music-part.js    the player taps and the music popup
//   laundry-part.js  the laundry popup

import { BaseCard } from '../../shared/base-card.js';
import { attrOf, isMissing, numberOf, stateObj, stateOf } from '../../shared/ha.js';
import { findLightGroup } from '../../shared/lights.js';
import { skyGradient, skyPhase } from '../../shared/sky.js';
import { MOP_PHASE } from '../../shared/vacuum.js';
import { WASHER, readWasher, secondsLeft, timeLeft } from '../../shared/washer.js';
import { subscribeForecast } from '../../shared/weather.js';
import { DEFAULTS, DOWNSTAIRS } from './config.js';
import { VIEW } from './geometry.js';
import { GlowPart } from './glow-part.js';
import { HeaderPart } from './header-part.js';
import { LaundryPart } from './laundry-part.js';
import { fixtureState } from './light.js';
import { MapPart } from './map-part.js';
import { MusicPart } from './music-part.js';
import { pageHtml } from './page.js';
import { RobotPart } from './robot-part.js';
import { SheetPart } from './sheet-part.js';
import { SidePart } from './side-part.js';
import { CSS } from './styles.js';

export class HomeMap extends BaseCard {
  constructor() {
    super();
    this._drawn = null; // signature of what was last drawn
    this._built = false;
    this._groups = {}; // light group of each multi-light fixture (null: none)
    this.room = null; // index of the room whose sheet is open
    this.portrait = null; // portrait: the plan is turned a quarter
    this.map = new MapPart(this);
    this.glow = new GlowPart(this);
    this.robot = new RobotPart(this);
    this.header = new HeaderPart(this);
    this.side = new SidePart(this);
    this.sheet = new SheetPart(this);
    this.music = new MusicPart(this);
    this.laundry = new LaundryPart(this);
  }

  setConfig(config) {
    this.config = Object.assign({}, DEFAULTS, config || {});
    this._built = false;
    this._drawn = null;
    if (this._hass) this.hass = this._hass;
  }

  getCardSize() {
    return 12;
  }

  getGridOptions() {
    return { columns: 'full', rows: 12 };
  }

  connectedCallback() {
    if (!this._resizer) this._resizer = new ResizeObserver(() => this._fitPlan());
    this._resizer.observe(this);
    this._clockTimer = setInterval(() => this.header.drawClock(), 1e4);
  }

  disconnectedCallback() {
    if (this._resizer) this._resizer.disconnect();
    clearInterval(this._clockTimer);
    if (this._forecastStop) this._forecastStop();
    this._forecastStop = null;
    this.music.closeLibrary();
  }

  set hass(hass) {
    this._hass = hass;
    this.laundry.setHass(hass);
    this.music.setHass(hass);
    if (!this.config) return;
    if (!this._built) this._build();
    if (this.sheet.dragging) return;
    let sig;
    try {
      sig = this._signature(hass);
    } catch (e) {
      sig = String(Math.random());
    }
    if (sig !== this._drawn) {
      this._drawn = sig;
      try {
        this._draw();
      } catch (e) {
        console.error('floorplan-panel', e);
      }
    }
  }

  get hass() {
    return this._hass;
  }

  /** Draws everything again now (after a tap that changes what shows before HA reports back). */
  refresh() {
    this._drawn = null;
    this.hass = this._hass;
  }

  /** Opens room `ri`'s sheet; null closes it. */
  showRoom(ri) {
    this.room = ri;
    this.refresh();
  }

  /** The entities the card shows. */
  _entities() {
    const c = this.config;
    const ids = [
      c.sun,
      c.weather,
      c.outside_temp,
      c.lock,
      c.door,
      c.smoke,
      c.vacuum,
      c.vacuum_status,
      c.vacuum_battery,
      c.washer,
      c.washer_left,
      c.laundry,
      c.player,
      c.hot_tub,
      c.scooter,
      c.vacuum_pos,
      MOP_PHASE,
      c.downstairs || DOWNSTAIRS,
    ].concat(c.curtains || [], c.tv || [], this.music.speakers());
    c.rooms.forEach((r) => {
      ids.push(r.temp, r.hum, r.climate);
      (r.presence || []).forEach((id) => ids.push(id));
      (r.fixtures || []).forEach((f) => f.ids.forEach((id) => ids.push(id)));
    });
    return ids.filter(Boolean);
  }

  /** What the card shows, as one string: it redraws only when this changes. */
  _signature(hass) {
    const parts = this._entities().map((id) => {
      const st = stateObj(hass, id);
      if (!st) return 'x';
      const a = st.attributes || {};
      return `${st.state}~${a.brightness}~${a.rgb_color}~${a.current_temperature}~${a.temperature}~${a.hvac_action}~${a.current_position}~${a.elevation}~${a.media_title}~${a.shuffle}`;
    });
    parts.push(this.room, this.portrait);
    return parts.join('|');
  }

  _build() {
    this._built = true;
    this.shadowRoot.innerHTML = `<style>${CSS}</style>${pageHtml(this.config)}`;
    // the order matters: capture-phase click handlers run in this order (music, then side panel)
    this.map.wire();
    this.music.wire();
    this.side.wire();
    this.classList.add('v2'); // the CSS lays the page out under .v2
    this._fitPlan(true);
  }

  /** Sizes the plan to the stage; rebuilds it when the screen turns between landscape and portrait. */
  _fitPlan(force) {
    const sr = this.shadowRoot;
    const stage = sr.getElementById('stage');
    const plan = sr.getElementById('plan');
    if (!stage || !plan) return;
    let box = this.getBoundingClientRect();
    const port = Math.min(box.height, window.innerHeight) > 1.05 * box.width;
    if (port) {
      // phone: the map fills the screen below the header, the side panel comes below it
      const hh = parseFloat(getComputedStyle(this).getPropertyValue('--header-height')) || 0;
      const stH = `${Math.max(240, Math.round(window.innerHeight - hh - (stage.getBoundingClientRect().top - box.top) - 12))}px`;
      if (this.style.getPropertyValue('--stH') !== stH) {
        this.style.setProperty('--stH', stH);
        box = this.getBoundingClientRect();
      }
    }
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    const pw = port ? VIEW.h : VIEW.w;
    const ph = port ? VIEW.w : VIEW.h;
    const k = Math.min(w / pw, h / ph);
    plan.style.width = pw * k + 'px';
    plan.style.height = ph * k + 'px';
    this.style.setProperty('--k', k.toFixed(4));
    if (port !== this.portrait || force) {
      this.portrait = port;
      this.map.build();
      this._drawn = null;
      if (this._hass) this.hass = this._hass;
      requestAnimationFrame(() => this._fitPlan());
    }
  }

  /** Draws everything from the current HA state, part by part. */
  _draw() {
    const sr = this.shadowRoot;
    const h = this._hass;
    const c = this.config;
    if (!sr.getElementById('over')) return;
    sr.getElementById('bg').style.background = skyGradient(skyPhase(attrOf(h, c.sun, 'elevation')));
    this.header.drawClock();
    sr.host.classList.toggle('alarmon', stateOf(h, c.smoke) === 'on');
    this.map.draw(); // also moves the robot, so the header and sheet below know where it is
    this.header.drawLock();
    this.map.drawTv();
    this.glow.drawSun();
    this.map.drawRipples();
    this.music.draw();
    this.header.draw();
    this.side.draw();
    this.map.drawSpeakerAndWeather();
    this.sheet.draw();
  }

  /** A data-act button: Goodnight, the speaker, the laundry popup's close, and the room sheet's buttons. */
  action(el) {
    const act = el.getAttribute('data-act');
    const c = this.config;
    if (act === 'night') {
      this.call('script', 'turn_on', { entity_id: c.goodnight });
      this.toast('Goodnight');
    } else if (act === 'spk') this.call('media_player', 'media_play_pause', { entity_id: c.player });
    else if (act === 'wclose') this.laundry.open(false);
    else this.sheet.action(el);
  }

  // ----- what several parts use -----

  /** Every light fixture: room r (index ri), fixture f (index fi), key "ri-fi". */
  fixtures() {
    const all = [];
    this.config.rooms.forEach((r, ri) => (r.fixtures || []).forEach((f, fi) => all.push({ r, ri, f, fi, key: `${ri}-${fi}` })));
    return all;
  }

  fixtureByKey(key) {
    return this.fixtures().find((x) => x.key === key);
  }

  fixtureState(fixture) {
    return fixtureState(this._hass, fixture);
  }

  /** What to switch for a fixture: its light, or the light group with exactly its lights, else all its lights. */
  lightTarget(fixture) {
    if (fixture.ids.length === 1) return fixture.ids;
    const key = fixture.ids.slice().sort().join(',');
    if (this._groups[key] === undefined) this._groups[key] = findLightGroup(this._hass, fixture.ids);
    return this._groups[key] ? [this._groups[key]] : fixture.ids;
  }

  toggleFixture(fixture) {
    const q = this.fixtureState(fixture);
    if (q.na) this.toast(`${fixture.name} is offline`);
    else this.call('light', q.on ? 'turn_off' : 'turn_on', { entity_id: this.lightTarget(fixture) });
  }

  /** A room's temperature t and humidity hu: from its sensors, else from its thermostat (null when none). */
  roomTemp(room) {
    const h = this._hass;
    let t = room.temp ? numberOf(h, room.temp) : null;
    let hu = room.hum ? numberOf(h, room.hum) : null;
    if (t == null && room.climate) {
      const v = parseFloat(attrOf(h, room.climate, 'current_temperature'));
      if (Number.isFinite(v)) t = v;
    }
    if (hu == null && room.climate) {
      const v = parseFloat(attrOf(h, room.climate, 'current_humidity'));
      if (Number.isFinite(v)) hu = v;
    }
    return { t, hu };
  }

  heating(room) {
    return !!room.climate && attrOf(this._hass, room.climate, 'hvac_action') === 'heating';
  }

  occupied(room) {
    return (room.presence || []).some((id) => stateOf(this._hass, id) === 'on');
  }

  /** The washer: { w (readWasher), running (a program on: running, paused or waiting) }. */
  washerState() {
    const w = readWasher(this._hass, { ...WASHER, op: this.config.washer });
    return { w, running: w.run || w.pause || w.waiting };
  }

  /** The washer in a few words, for the laundry room chip and sheet. */
  washerText() {
    const h = this._hass;
    const { w, running } = this.washerState();
    if (!running && stateOf(h, this.config.laundry) === 'on') return 'Empty washer';
    if (running) {
      const left = timeLeft(secondsLeft(h, this.config.washer_left));
      return left ? `${left} left` : 'Running';
    }
    if (isMissing(stateOf(h, this.config.washer))) return 'Washer offline';
    if (w.finished) return 'Done';
    return `Washer ${w.status.toLowerCase()}`;
  }

  /** The hourly forecast. Subscribes the first time; HA pushes new ones, and the top bar and side panel redraw. */
  forecast() {
    const c = this.config;
    if (!this._forecastStop && c.weather && this._hass.states[c.weather]) {
      const redraw = () => {
        this.header.draw();
        this.side.draw();
      };
      const hourly = subscribeForecast(this._hass, c.weather, 'hourly', (f) => {
        this._hourly = f;
        redraw();
      });
      const daily = subscribeForecast(this._hass, c.weather, 'daily', (f) => {
        this._daily = f;
        redraw();
      });
      this._forecastStop = () => {
        hourly();
        daily();
      };
    }
    return this._hourly || [];
  }

  dailyForecast() {
    return this._daily || [];
  }

  /** Plan x, y as [left, top] in % of the plan box (turned in portrait). */
  planPercent(x, y) {
    const fx = (x - VIEW.x) / VIEW.w;
    const fy = (y - VIEW.y) / VIEW.h;
    return this.portrait ? [100 * fy, 100 * (1 - fx)] : [100 * fx, 100 * fy];
  }

  planStyle(x, y) {
    const p = this.planPercent(x, y);
    return `left:${p[0].toFixed(3)}%;top:${p[1].toFixed(3)}%`;
  }

  setText(id, text) {
    const el = this.shadowRoot.getElementById(id);
    if (el && el.textContent !== text) el.textContent = text;
  }

  /** Phone layout: the card is taller than the screen, so popups go where the user is looking. */
  visibleBox() {
    const r = this.getBoundingClientRect();
    const hh = parseFloat(getComputedStyle(this).getPropertyValue('--header-height')) || 0;
    const t = Math.max(r.top, hh);
    const b = Math.min(r.bottom, window.innerHeight);
    return { top: Math.max(0, Math.round(t - r.top)), h: Math.max(220, Math.round(b - t)) };
  }

  placePopup(pop) {
    if (this.portrait) {
      const v = this.visibleBox();
      Object.assign(pop.style, { top: `${v.top}px`, bottom: 'auto', height: `${v.h}px` });
    } else Object.assign(pop.style, { top: '', bottom: '', height: '' });
  }
}
