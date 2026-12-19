// floorplan-panel-card: the Home Map. This file holds the card itself: its life (config, hass, timers),
// when to redraw, fitting the plan to the screen, and placing popups.
// actions.js routes taps. The parts share one PlanModel per update.
//
//   map-part.js      the floor plan: building it, lights, rooms, badges, TV, speaker
//   glow-part.js     light on the floor from lamps, sun and moon
//   robot-part.js    the robot vacuum's dot and track
//   header-part.js   the top bar: clock, summary, chips
//   side-part.js     the side panel (music, weather, vacuum, lights)
//   sheet-part.js    the room sheet and its buttons
//   music-part.js    the player taps and the music popup
//   laundry-part.js  the laundry popup

import { wireActions } from './actions.js';
import { PlanModel } from './model.js';
import { BaseCard } from '../../shared/base-card.js';
import { attrOf, stateOf } from '../../shared/ha.ts';
import { skyGradient, skyPhase } from '../../shared/sky.js';
import { VacuumControl } from '../../shared/vacuum.js';
import { ForecastFeed } from '../../shared/weather.js';
import { DEFAULTS } from './config.js';
import { VIEW } from './geometry.js';
import { GlowPart } from './glow-part.js';
import { HeaderPart } from './header-part.js';
import { LaundryPart } from './laundry-part.js';
import { MapPart } from './map-part.js';
import { MusicPart } from './music-part.js';
import { pageHtml } from './page.js';
import { RobotPart } from './robot-part.js';
import { SheetPart } from './sheet-part.js';
import { SidePart } from './side-part.js';
import { CSS } from './styles.js';

export class HomeMap extends BaseCard {
  vacuumControl = new VacuumControl(this);

  constructor() {
    super();
    this._built = false;
    this.room = null; // index of the room whose sheet is open
    this.portrait = null; // portrait: the plan is turned a quarter
    this.map = new MapPart(this.shadowRoot, () => this.refresh());
    this.feed = new ForecastFeed(['hourly', 'daily'], () => {
      this.header.draw();
      this.side.draw();
    });
    this.glow = new GlowPart(this);
    this.robot = new RobotPart(this);
    this.header = new HeaderPart(this);
    this.side = new SidePart(this);
    this.sheet = new SheetPart(this);
    this.music = new MusicPart(this);
    this.laundry = new LaundryPart(this);
  }

  static defaults = DEFAULTS;

  setConfig(config) {
    this._built = false;
    this.resetData();
    if (this.music.isOpen) this.music.open(false);
    this.music.pending = null;
    this.room = null;
    // Older YAML used "hum" for the map's humidity sensor.
    const rooms = config?.rooms?.map((room) => ({ ...room, humidity: room.humidity ?? room.hum })) ?? DEFAULTS.rooms;
    super.setConfig({ ...config, rooms });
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
    if (this.hass) this.refresh();
    this._clockTimer = setInterval(() => {
      this.header.drawClock();
      if (this.hass) this.update(this.hass);
    }, 1e4);
  }

  disconnectedCallback() {
    if (this._resizer) this._resizer.disconnect();
    clearInterval(this._clockTimer);
    this.resetData();
    clearInterval(this.header.timer);
    clearInterval(this.side.progressTimer);
    this.header.timer = this.side.progressTimer = null;
  }

  resetData() {
    this.feed.close();
    this.map.reset();
    this.robot.reset();
    this.music.closeLibrary();
    if (this.laundry.panel) this.laundry.open(false);
  }

  shouldUpdate(hass) {
    this.model = new PlanModel(hass, this.config, this.portrait, this.room);
    this.laundry.setHass(hass);
    this.music.setHass(hass);
    if (!this._built || !this.shadowRoot.getElementById('stage')) this._build();
    if (this.isConnected) this.feed.connect(hass, this.config.weather);
    return true;
  }

  /** Draws everything again now (after a tap that changes what shows before HA reports back). */
  refresh() {
    this.redraw();
  }

  /** Opens room `ri`'s sheet; null closes it. */
  showRoom(ri) {
    this.room = ri;
    this.refresh();
  }

  signature() {
    return this.model.signature(this.music.speakers());
  }

  _build() {
    this._built = true;
    this.shadowRoot.innerHTML = `<style>${CSS}</style>${pageHtml(this.config)}`;
    // These delegated listeners belong to the shadow root, which survives reconfiguration.
    if (!this._wired) {
      this._wired = true;
      wireActions(this);
    }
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
      this.glow.reset();
      this.map.build(new PlanModel(this.hass, this.config, port, this.room));
      this._sig = null;
      if (this._hass) this.hass = this._hass;
      requestAnimationFrame(() => this._fitPlan());
    }
  }

  /** Draws everything from the current HA state, part by part. */
  render() {
    const sr = this.shadowRoot;
    const h = this._hass;
    const c = this.config;
    if (!sr.getElementById('over')) return;
    sr.getElementById('bg').style.background = skyGradient(skyPhase(attrOf(h, c.sun, 'elevation')));
    this.header.drawClock();
    sr.host.classList.toggle('alarmon', stateOf(h, c.smoke) === 'on');
    this.glow.setLamps(this.map.draw(this.model));
    this.robot.move();
    this.header.drawLock();
    this.map.drawTv(this.model);
    this.glow.drawSun();
    this.map.drawRipples(this.model);
    this.music.draw();
    this.header.draw();
    this.side.draw();
    this.map.drawSpeakerAndWeather(this.model);
    this.sheet.draw();
  }

  toggleFixture(fixture) {
    const q = this.model.fixtureState(fixture);
    if (q.na) this.toast(`${fixture.name} is offline`);
    else this.call('light', q.on ? 'turn_off' : 'turn_on', { entity_id: this.model.lightTarget(fixture) });
  }

  forecast() {
    return this.feed.data.hourly || [];
  }

  dailyForecast() {
    return this.feed.data.daily || [];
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
