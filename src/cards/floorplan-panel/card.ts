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

import { attrOf } from '../../core/ha.ts';
import { switchLights } from '../../devices/light/lights.ts';
import { readVacuum, VacuumControl } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { ForecastFeed } from '../../devices/weather.ts';
import { devicesOf, floorOf } from '../../home/home.ts';
import type { Floor, Lamp, MapRoom } from '../../home/home.ts';
import type { Tab } from '../../home/settings.ts';
import { inside } from '../../home/plan.ts';
import { warnings } from '../../features/warnings/warnings.ts';
import { BaseCard } from '../../ui/base-card.ts';
import { ConfirmTap } from '../../ui/confirm-tap.ts';
import { skyGradient, skyPhase } from '../../ui/sky.ts';
import { wireActions } from './actions.ts';
import { CleanPart } from './clean-part.ts';
import { GlowPart } from './glow-part.ts';
import { HeaderPart } from './header-part.ts';
import { MapPart } from './map-part.ts';
import { MediaPart } from './media-part.ts';
import { PlanModel } from './model.ts';
import type { MapHass } from './model.ts';
import { MusicPart } from './music-part.ts';
import { pageHtml } from './page.ts';
import { PopupPart } from './popup-part.ts';
import { RobotPart } from './robot-part.ts';
import { ScreensPart } from './screens-part.ts';
import { SheetPart } from './sheet-part.ts';
import { SidePart } from './side-part.ts';
import { CSS } from './styles.ts';
import { TabsPart } from './tabs-part.ts';

/** The layouts for a card this wide in this window (layout-styles.ts). Going by the space there is, folding a phone works too. */
function layoutFor(width: number) {
  const { innerHeight: height, innerWidth } = window;
  const medium = width >= 600 && width < 940 && height >= 560 && height <= 1.5 * width;
  return {
    medium,
    compact: !medium && (width < 940 || height < 620),
    /** The plan above the side panel, so that lamps close to each other stay apart. */
    stacked: medium && (width < 750 || height >= innerWidth),
    isport: !medium && height > 1.15 * width,
    /** The tabs go to the bottom edge. */
    narrow: width < 600,
  };
}

/** On a dashboard `floor` says which floor shows first; the first one unless set. */
export class HomeMap extends BaseCard<{ floor?: string }, MapHass> {
  vacuumControl = new VacuumControl(this);
  /** The first tap on a button that needs two. */
  confirm = new ConfirmTap(() => this.refresh());

  _built: boolean;
  _wired: boolean | undefined;
  floor!: Floor;
  /** The room whose sheet is open. */
  room: MapRoom | undefined;
  portrait: boolean | null;
  private currentModel: PlanModel | undefined;
  get model() {
    if (!this.currentModel) throw new Error('Map model is not ready');
    return this.currentModel;
  }
  map: MapPart;
  feed: ForecastFeed;
  glow: GlowPart;
  /** One per robot on this floor. */
  robots: RobotPart[] = [];
  header: HeaderPart;
  tabs: TabsPart;
  side: SidePart;
  clean: CleanPart;
  screens: ScreensPart;
  media: MediaPart;
  /** The room last opened on the map or picked in Lights or Climate. */
  picked: string | undefined;
  sheet: SheetPart;
  music: MusicPart;
  popup: PopupPart;
  _resizer: ResizeObserver | undefined;
  _clockTimer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    super();
    this._built = false;
    this.portrait = null; // portrait: the plan is turned a quarter
    this.map = new MapPart(this.shadowRoot, () => this.refresh());
    this.feed = new ForecastFeed(['hourly', 'daily'], () => {
      this.header.draw();
      this.side.draw();
    });
    this.glow = new GlowPart(this);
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

  protected override get defaults() { return {}; }

  override reset() {
    this._built = false;
    this.resetData();
    if (this.music.isOpen) this.music.open(false);
    this.music.pending = null;
    this.room = undefined;
    this.picked = undefined;
    this.screens.reset();
    this.media.reset();
    this.map.layer = 'lighting';
    this.pickFloor(this.config.floor);
  }

  private pickFloor(id?: string) {
    const { floors } = this.home;
    this.floor = floors.find((floor) => floor.id === id) ?? floors[0]!;
    this.robots = this.floor ? devicesOf(this.home, 'vacuum').filter((v) => floorOf(this.home, v) === this.floor).map((v) => new RobotPart(this, v)) : [];
  }

  /** Shows another floor. */
  showFloor(id: string) {
    if (this.floor.id === id) return;
    this.robots.forEach((robot) => robot.reset());
    this.pickFloor(id);
    this.room = undefined;
    this._built = false;
    this.refresh();
  }

  /** The room a robot is in, from its place on the plan. */
  roomOf(vacuum: Vacuum) {
    const at = this.robots.find((robot) => robot.vacuum.id === vacuum.id)?.point;
    return at ? this.floor.rooms.find((room) => inside(at, room.outline)) : undefined;
  }

  /** The room a robot says it is in. */
  robotRoom(vacuum: Vacuum) {
    return readVacuum(this.hass, vacuum).room;
  }

  override getCardSize() {
    return 12;
  }

  getGridOptions() {
    return { columns: 'full', rows: 12 };
  }

  private onResize = () => this._fitPlan();

  override start() {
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

  override stop(leaving: boolean) {
    window.removeEventListener('resize', this.onResize);
    this.tabs.disconnect();
    if (this._resizer) this._resizer.disconnect();
    clearInterval(this._clockTimer);
    if (leaving) this.sheet.targets.flush();
    else this.sheet.targets.cancel();
    this.confirm.clear();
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
    this.robots.forEach((robot) => robot.reset());
    this.music.library.close();
    if (this.popup.panel) this.popup.close();
  }

  override shouldUpdate(hass: MapHass | undefined) {
    if (!this.floor) {
      this.shadowRoot.innerHTML = '<p>This home has no floor plan in its settings</p>';
      return false;
    }
    this.currentModel = new PlanModel(hass, this.home, this.floor, this.portrait, this.room);
    this.popup.setHass(hass);
    this.screens.setHass(hass);
    const health = this.shadowRoot.querySelector('home-health-card');
    if (health) health.hass = hass;
    this.music.library.update();
    if (!this._built || !this.shadowRoot.getElementById('stage')) this._build();
    if (this.isConnected) this.feed.connect(hass, this.home.weather);
    return true;
  }

  /** Draws everything again now (after a tap that changes what shows before HA reports back). */
  refresh() {
    this.redraw();
  }

  /** Opens a room's sheet, on its floor; nothing closes it. */
  showRoom(id: string | undefined) {
    const floor = this.home.floors.find((f) => f.rooms.some((room) => room.id === id));
    if (floor) this.showFloor(floor.id);
    this.room = this.floor.rooms.find((room) => room.id === id);
    this.picked = id;
    this.refresh();
  }

  /** Home and Chores are one map: only the side panel and what a tap on a room does change. The others replace it. */
  showTab(tab: Tab) {
    if (tab === 'chores') this.clean.start(this.room);
    this.room = undefined;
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
    this.shadowRoot.innerHTML = `<style>${CSS}</style>${pageHtml(this.home, this.floor)}`;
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
    const { width } = this.getBoundingClientRect();
    const layout = layoutFor(width);
    for (const [name, on] of Object.entries(layout)) this.classList.toggle(name, on);
    const port = layout.isport;
    // Use layout coordinates so scrolling doesn't move the room panel or resize the plan.
    const top = stage.parentElement!.offsetTop;
    this.style.setProperty('--map-top', `${top}px`);
    this.style.setProperty('--plan', `${this.floor.view.w}/${this.floor.view.h}`);
    this.style.setProperty('--stH', `${Math.max(240, (sr.getElementById('root')?.clientHeight ?? 0) - top - 12)}px`);
    if (this.popup.panel || this.music.isOpen) {
      const popup = sr.querySelector<HTMLElement>('.wpop.open');
      if (popup) this.placePopup(popup);
    }
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    const away = !this.tabs.onMap && width > 0; // another screen is open: build the plan now, size it when it shows
    if (!away && (!w || !h)) return;
    const { view } = this.floor;
    const pw = port ? view.h : view.w;
    const ph = port ? view.w : view.h;
    const k = Math.min(w / pw, h / ph);
    if (k) {
      plan.style.width = pw * k + 'px';
      plan.style.height = ph * k + 'px';
      this.style.setProperty('--k', k.toFixed(4));
    }
    if (port !== this.portrait || force) {
      this.portrait = port;
      this.glow.reset();
      this.map.build(new PlanModel(this.hass, this.home, this.floor, port, this.room));
      this._sig = null;
      if (this._hass) this.hass = this._hass;
      requestAnimationFrame(() => this._fitPlan());
    }
  }

  /** Draws everything from the current HA state, part by part. */
  override render() {
    const sr = this.shadowRoot;
    if (!sr.getElementById('over')) return;
    const background = sr.getElementById('bg');
    if (background) background.style.background = skyGradient(skyPhase(attrOf(this._hass, this.home.sun, 'elevation')));
    this.header.drawClock();
    sr.host.classList.toggle('alarmon', warnings(this._hass, this.home).some(({ level }) => level === 3));
    this.glow.setLamps(this.map.draw(this.model));
    this.robots.forEach((robot) => robot.move());
    this.floor.rooms.forEach(({ outline }, ri) => {
      const robot = this.robots.some(({ point }) => point && inside(point, outline));
      sr.getElementById('fl-' + ri)?.classList.toggle('vac', robot);
    });
    this.map.drawTv(this.model);
    this.glow.drawSun();
    this.music.draw();
    this.header.draw();
    this.tabs.draw();
    this.side.draw();
    this.clean.draw();
    this.screens.draw();
    this.map.drawWeather(this.model);
    this.sheet.draw();
  }

  toggleLamp(lamp: Lamp) {
    const q = this.model.lampState(lamp);
    if (q.na) this.toast(`${lamp.name} is offline`);
    else void this.call(...switchLights(q.on ? 'turn_off' : 'turn_on', this.model.lampTarget(lamp)));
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
