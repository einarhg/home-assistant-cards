// floorplan-panel-card: the Home Map. This file holds the card itself: its life (config, hass, timers),
// when to redraw, fitting the plan to the screen, and placing popups.
// actions.ts routes taps. The parts share one PlanModel per update.
//
//   map-part.ts      the floor plan: building it, lights, rooms, badges, TV, speaker
//   glow-part.ts     light on the floor from lamps, sun and moon
//   robot-part.ts    the robot vacuum's dot and track
//   header-part.ts   the top bar: clock, summary, warnings
//   tabs-part.ts     the top bar's tabs
//   side-part.ts     the side panel on Home (music, weather, vacuum, three buttons)
//   clean-part.ts    Chores: picking rooms for the vacuum, and its side panel
//   screens-part.ts  the other tabs' screens: Lights and Climate
//   media-part.ts    the Media tab: the player with the music library, and Movie night
//   sheet-part.ts    the room sheet and its buttons
//   music-part.ts    the player taps and the music popup
//   popup-part.ts    washer, Climate, Movie night and vacuum popups

import { wireActions } from './actions.ts';
import { CleanPart } from './clean-part.ts';
import { PlanModel } from './model.ts';
import type { MapHass } from './model.ts';
import { BaseCard } from '../../ui/base-card.ts';
import { attrOf, stateOf } from '../../core/ha.ts';
import { powerDomain } from '../../devices/light/lights.ts';
import { skyGradient, skyPhase } from '../../ui/sky.ts';
import { VacuumControl } from '../../devices/vacuum/vacuum.ts';
import { ForecastFeed } from '../../features/weather/weather.ts';
import { DEFAULTS } from './config.ts';
import type { MapConfig, MapFixture } from './config.ts';
import { VIEW } from '../../features/floorplan/geometry.ts';
import { GlowPart } from './glow-part.ts';
import { HeaderPart } from './header-part.ts';
import { PopupPart } from './popup-part.ts';
import { MapPart } from './map-part.ts';
import { MediaPart } from './media-part.ts';
import { MusicPart } from './music-part.ts';
import { pageHtml } from './page.ts';
import { RobotPart } from './robot-part.ts';
import { SheetPart } from './sheet-part.ts';
import { SidePart } from './side-part.ts';
import { CSS } from './styles.ts';
import { ScreensPart } from './screens-part.ts';
import { TabsPart } from './tabs-part.ts';
import type { Tab } from './tabs-part.ts';

export class HomeMap extends BaseCard<MapConfig, MapHass> {
  vacuumControl = new VacuumControl(this);

  _built: boolean;
  _wired: boolean | undefined;
  room: number | null;
  portrait: boolean | null;
  private currentModel: PlanModel | undefined;
  get model() {
    if (!this.currentModel) throw new Error('Map model is not ready');
    return this.currentModel;
  }
  map: MapPart;
  feed: ForecastFeed;
  glow: GlowPart;
  robot: RobotPart;
  header: HeaderPart;
  tabs: TabsPart;
  side: SidePart;
  clean: CleanPart;
  screens: ScreensPart;
  media: MediaPart;
  /** Index of the room last opened on the map or picked in Lights or Climate, -1 for none. */
  picked = -1;
  sheet: SheetPart;
  music: MusicPart;
  popup: PopupPart;
  _resizer: ResizeObserver | undefined;
  _clockTimer: ReturnType<typeof setInterval> | undefined;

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
    this.tabs = new TabsPart(this);
    this.side = new SidePart(this);
    this.clean = new CleanPart(this);
    this.screens = new ScreensPart(this);
    this.media = new MediaPart(this);
    this.sheet = new SheetPart(this);
    this.music = new MusicPart(this);
    this.popup = new PopupPart(this);
  }

  protected override get defaults() { return HomeMap.defaults; }
  static defaults = DEFAULTS;

  override setConfig(config?: Partial<MapConfig> | null) {
    this._built = false;
    this.sheet.targets.cancel();
    this.resetData();
    if (this.music.isOpen) this.music.open(false);
    this.music.pending = null;
    this.room = null;
    this.picked = -1;
    this.screens.reset();
    this.media.reset();
    this.map.layer = 'lighting';
    // Older YAML used "hum" for the map's humidity sensor.
    const rooms = config?.rooms?.map((room) => ({ ...room, ...(room.hum && !room.humidity ? { humidity: room.hum } : {}) })) ?? DEFAULTS.rooms;
    super.setConfig({ ...config, rooms });
  }

  override getCardSize() {
    return 12;
  }

  getGridOptions() {
    return { columns: 'full', rows: 12 };
  }

  private onResize = () => this._fitPlan();

  connectedCallback() {
    window.addEventListener('resize', this.onResize);
    if (!this._resizer) this._resizer = new ResizeObserver(() => this._fitPlan());
    this._resizer.observe(this);
    this.tabs.connect();
    if (this.hass) this.refresh();
    this._clockTimer = setInterval(() => {
      this.header.drawClock();
      if (this.hass) this.update(this.hass);
    }, 1e4);
  }

  disconnectedCallback() {
    window.removeEventListener('resize', this.onResize);
    this.tabs.disconnect();
    if (this._resizer) this._resizer.disconnect();
    clearInterval(this._clockTimer);
    this.sheet.targets.flush();
    this.resetData();
    clearInterval(this.header.timer ?? undefined);
    clearInterval(this.side.progressTimer ?? undefined);
    this.header.timer = this.side.progressTimer = null;
  }

  resetData() {
    clearTimeout(this.sheet.releaseTimer);
    this.sheet.dragging = false;
    this.feed.close();
    this.map.reset();
    this.robot.reset();
    this.music.closeLibrary();
    if (this.popup.panel) this.popup.close();
  }

  override shouldUpdate(hass: MapHass | undefined) {
    this.currentModel = new PlanModel(hass, this.config, this.portrait, this.room);
    this.popup.setHass(hass);
    this.screens.setHass(hass);
    const health = this.shadowRoot.querySelector('home-health-card');
    if (health) health.hass = hass;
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
  showRoom(ri: number | null) {
    this.room = ri;
    this.picked = ri ?? -1;
    this.refresh();
  }

  /** Home and Chores are one map: only the side panel and what a tap on a room does change. The others replace it. */
  showTab(tab: Tab) {
    if (tab === 'chores') this.clean.start(this.room == null ? undefined : this.config.rooms[this.room]);
    this.room = null;
    this.map.layer = 'lighting';
    this.classList.toggle('chores', tab === 'chores');
    this.classList.toggle('away', !this.tabs.onMap);
    this.screens.open();
    if (!this.hass) return;
    this.refresh();
    this._fitPlan();
  }

  override signature() {
    return this.model.signature(this.music.speakers()) + this.clean.signature();
  }

  _build() {
    this._built = true;
    this.shadowRoot.innerHTML = `<style>${CSS}</style>${pageHtml(this.config)}`;
    const menu = this.shadowRoot.getElementById('layers');
    const toggle = this.shadowRoot.querySelector('.layer-toggle');
    if (menu && toggle) menu.addEventListener('beforetoggle', () => {
      if (menu.matches(':popover-open')) return;
      const box = toggle.getBoundingClientRect();
      menu.style.left = `${Math.max(8, Math.min(box.left, innerWidth - 196))}px`;
      const above = box.top >= innerHeight - box.bottom;
      menu.style.top = above ? 'auto' : `${box.bottom + 6}px`;
      menu.style.bottom = above ? `${innerHeight - box.top + 6}px` : 'auto';
      menu.style.maxHeight = `${Math.max(box.top, innerHeight - box.bottom) - 14}px`;
    });
    // These delegated listeners belong to the shadow root, which survives reconfiguration.
    if (!this._wired) {
      this._wired = true;
      wireActions(this);
    }
    this.classList.add('v2'); // the CSS lays the page out under .v2
    this._fitPlan(true);
  }

  /** Sizes the plan to the stage; rebuilds it when the screen turns between landscape and portrait. */
  _fitPlan(force?: boolean) {
    const sr = this.shadowRoot;
    const stage = sr.getElementById('stage');
    const plan = sr.getElementById('plan');
    if (!stage || !plan) return;
    const box = this.getBoundingClientRect();
    const { width } = box;
    const height = window.innerHeight;
    // Use available space so resizing and folding work without device detection.
    const medium = width >= 600 && width < 940 && height >= 560 && height <= 1.5 * width;
    const port = !medium && height > 1.15 * width;
    this.classList.toggle('compact', !medium && (width < 940 || height < 620));
    this.classList.toggle('medium', medium);
    // Keep the horizontal plan large enough to separate nearby fixtures.
    this.classList.toggle('stacked', medium && (width < 750 || height >= window.innerWidth));
    this.classList.toggle('isport', port);
    this.classList.toggle('narrow', width < 600); // the tabs go to the bottom edge
    // Use layout coordinates so scrolling doesn't move the room panel or resize the plan.
    const top = stage.parentElement!.offsetTop;
    this.style.setProperty('--map-top', `${top}px`);
    this.style.setProperty('--stH', `${Math.max(240, (sr.getElementById('root')?.clientHeight ?? 0) - top - 12)}px`);
    if (this.popup.panel || this.music.isOpen) {
      const popup = sr.querySelector<HTMLElement>('.wpop.open');
      if (popup) this.placePopup(popup);
    }
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    const away = !this.tabs.onMap && width > 0; // another screen is open: build the plan now, size it when it shows
    if (!away && (!w || !h)) return;
    const pw = port ? VIEW.h : VIEW.w;
    const ph = port ? VIEW.w : VIEW.h;
    const k = Math.min(w / pw, h / ph);
    if (k) {
      plan.style.width = pw * k + 'px';
      plan.style.height = ph * k + 'px';
      this.style.setProperty('--k', k.toFixed(4));
    }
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
  override render() {
    const sr = this.shadowRoot;
    const h = this._hass;
    const c = this.config;
    if (!sr.getElementById('over')) return;
    const background = sr.getElementById('bg');
    if (background) background.style.background = skyGradient(skyPhase(attrOf(h, c.sun, 'elevation')));
    this.header.drawClock();
    sr.host.classList.toggle('alarmon', stateOf(h, c.smoke) === 'on');
    this.glow.setLamps(this.map.draw(this.model));
    this.robot.move();
    this.map.drawTv(this.model);
    this.glow.drawSun();
    this.music.draw();
    this.header.draw();
    this.tabs.draw();
    this.side.draw();
    this.clean.draw();
    this.screens.draw();
    this.map.drawSpeakerAndWeather(this.model);
    this.sheet.draw();
  }

  toggleFixture(fixture: MapFixture) {
    const q = this.model.fixtureState(fixture);
    if (q.na) this.toast(`${fixture.name} is offline`);
    else this.call(powerDomain(fixture.ids), q.on ? 'turn_off' : 'turn_on', { entity_id: this.model.lightTarget(fixture) });
  }

  forecast() {
    return this.feed.data.hourly || [];
  }

  dailyForecast() {
    return this.feed.data.daily || [];
  }

  setText(id: string, text: string) {
    const el = this.shadowRoot.getElementById(id);
    if (el && el.textContent !== text) el.textContent = text;
  }

  /** Phone layout: the card is taller than the screen, so popups go where the user is looking. */
  visibleBox() {
    const r = this.getBoundingClientRect();
    const style = getComputedStyle(this);
    const hh = parseFloat(style.getPropertyValue('--kiosk-header-height') || style.getPropertyValue('--header-height')) || 0;
    const t = Math.max(r.top, hh);
    const b = Math.min(r.bottom, window.innerHeight);
    return { top: Math.max(0, Math.round(t - r.top)), h: Math.max(220, Math.round(b - t)) };
  }

  placePopup(pop: HTMLElement) {
    if (this.portrait) {
      const v = this.visibleBox();
      Object.assign(pop.style, { top: `${v.top}px`, bottom: 'auto', height: `${v.h}px` });
    } else Object.assign(pop.style, { top: '', bottom: '', height: '' });
  }
}
