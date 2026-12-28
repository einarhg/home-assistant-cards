// The Home Map itself: its life (options, hass, timers), which floor and room show, and when to redraw. Its parts share one PlanModel
// per update. index.ts lists them.

import { say } from '../../core/say.ts';
import { readVacuum, VacuumControl } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { daysOf, ForecastFeed } from '../../devices/weather.ts';
import { devicesOf, floorOf } from '../../home/home.ts';
import type { Floor, MapRoom } from '../../home/home.ts';
import type { Tab } from '../../home/settings.ts';
import { homeStore } from '../../home/store.ts';
import { inside } from '../../home/plan.ts';
import { warnings } from '../../features/warnings/warnings.ts';
import { BaseCard } from '../../ui/base-card.ts';
import { ThermostatTargets } from '../../devices/climate/thermostat.ts';
import { ConfirmTap } from '../../ui/confirm-tap.ts';
import { draw, html, nothing } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { wireActions } from './actions.ts';
import { CleanPart } from './clean-part.ts';
import { ClimatePart } from './climate-part.ts';
import { GlowPart } from './glow-part.ts';
import { HeaderPart } from './header-part.ts';
import { atLevel, LightsPart } from './lights-part.ts';
import { MapPart } from './map-part.ts';
import { MediaPart } from './media-part.ts';
import { PlanModel } from './model.ts';
import type { MapHass } from './model.ts';
import { MusicPart } from './music-part.ts';
import { OverlayPart } from './overlay-part.ts';
import { pageHtml, reveal } from './page.ts';
import { PopupPart } from './popup-part.ts';
import { RobotPart } from './robot-part.ts';
import { ScreenPart } from './screen-part.ts';
import { SecurityPart } from './security-part.ts';
import { SheetPart } from './sheet-part.ts';
import { SkyPart } from './sky-part.ts';
import { SidePart } from './side-part.ts';
import { StatusPart } from './status-part.ts';
import { CSS } from './styles.ts';
import { TabsPart } from './tabs-part.ts';

/** On a dashboard `floor` says which floor shows first; the first one unless set. */
export class HomeMap extends BaseCard<{ floor?: string }, MapHass> {
  vacuumControl = new VacuumControl(this);
  /** The first tap on a button that needs two. */
  confirm = new ConfirmTap(() => this.redraw(), { root: this.shadowRoot });
  /** Targets just set in a room's sheet or in Climate. */
  targets = new ThermostatTargets(this);

  private built = false;
  private wired = false;
  floor!: Floor;
  /** The room whose sheet is open. */
  room: MapRoom | undefined;
  /** The plan is turned a quarter. */
  portrait: boolean | null = null;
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
  status: StatusPart;
  tabs: TabsPart;
  side: SidePart;
  clean: CleanPart;
  security: SecurityPart;
  climate: ClimatePart;
  lights: LightsPart;
  overlay: OverlayPart;
  media: MediaPart;
  /** The room last opened on the map or picked in Lights or Climate. */
  picked: string | undefined;
  sheet: SheetPart;
  music: MusicPart;
  popup: PopupPart;
  screen: ScreenPart;
  sky: SkyPart;
  private clockTimer: ReturnType<typeof setInterval> | undefined;
  private previewing: ReturnType<typeof setTimeout> | undefined;
  /** Lights that are being dimmed, and the level the plan shows them at, whatever Home Assistant says meanwhile. */
  private preview: { ids: readonly string[]; level: number } | undefined;

  constructor() {
    super();
    this.map = new MapPart(this.shadowRoot, () => this.redraw());
    this.feed = new ForecastFeed(['hourly', 'daily'], () => {
      this.header.draw();
      this.side.draw();
      this.sky.draw();
    });
    this.glow = new GlowPart(this);
    this.header = new HeaderPart(this);
    this.status = new StatusPart(this);
    this.tabs = new TabsPart(this);
    this.side = new SidePart(this);
    this.clean = new CleanPart(this);
    this.security = new SecurityPart(this);
    this.climate = new ClimatePart(this);
    this.lights = new LightsPart(this);
    this.overlay = new OverlayPart(this);
    this.media = new MediaPart(this);
    this.sheet = new SheetPart(this);
    this.music = new MusicPart(this);
    this.popup = new PopupPart(this);
    this.screen = new ScreenPart(this);
    this.sky = new SkyPart(this);
  }

  protected override get defaults() { return {}; }

  override reset() {
    this.built = false;
    this.resetData();
    this.music.reset();
    this.room = undefined;
    this.picked = undefined;
    this.media.reset();
    this.clean.reset();
    this.climate.reset();
    this.lights.reset();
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
    this.confirm.clear();
    this.overlay.close({ atOnce: true });
    this.robots.forEach((robot) => robot.reset());
    this.pickFloor(id);
    this.room = undefined;
    this.built = false;
    this.redraw();
  }

  /** The floor that a room is drawn on. */
  private floorWith(room: string | undefined) {
    return this.home.floors.find(({ rooms }) => rooms.some(({ id }) => id === room));
  }

  /** The room is on the floor that shows, or on none: then it is in the lists of every floor. */
  isHere(room: string | undefined) {
    return (this.floorWith(room) ?? this.floor) === this.floor;
  }

  /**
   * A room was picked for the side panel, on the plan or in a list of all rooms. Its floor shows with it, and `control`, the first
   * thing to use there, where the panel is below the plan.
   */
  pick(room: string, control?: string) {
    const floor = this.floorWith(room);
    if (floor) this.showFloor(floor.id);
    this.picked = room;
    this.redraw();
    if (control && this.matches('.isport,.stacked')) reveal(this.shadowRoot, control);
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

  override getCardSize() { return 12; }

  getGridOptions() {
    return { columns: 'full', rows: 12 };
  }

  override start() {
    this.screen.connect();
    this.tabs.connect();
    if (this.hass) this.redraw();
    this.clockTimer = setInterval(() => {
      this.screen.findMenu(); // kiosk mode can hide it later than the bar, and then nothing changes size
      if (this.hass) this.update(this.hass);
    }, 1e4);
  }

  override stop(leaving: boolean) {
    this.screen.disconnect();
    this.tabs.disconnect();
    clearInterval(this.clockTimer);
    if (leaving) this.targets.flush();
    else this.targets.cancel();
    // When only the settings change, the window stays: they may have been changed in it.
    if (leaving || !homeStore.home) this.status.stop();
    this.confirm.clear();
    this.resetData();
    clearInterval(this.header.timer ?? undefined);
    clearInterval(this.side.progressTimer ?? undefined);
    this.header.timer = this.side.progressTimer = null;
  }
  resetData() {
    this.sheet.meters.stop();
    this.sheet.lights.reset();
    this.overlay.close({ atOnce: true });
    clearTimeout(this.previewing);
    this.preview = undefined;
    this.glow.live = false;
    this.feed.close();
    this.climate.close();
    this.header.health.close();
    this.map.reset();
    this.sky.stop();
    this.robots.forEach((robot) => robot.reset());
    if (this.popup.panel) this.popup.close();
  }

  override shouldUpdate(hass: MapHass | undefined) {
    this.status.setHass(hass);
    if (!this.floor) {
      draw(html`<p>${say('This home has no floor plan in its settings')}</p>`, this.shadowRoot);
      return false;
    }
    this.readPlan(hass);
    this.popup.setHass(hass);
    if (!this.built || !this.shadowRoot.getElementById('stage')) this.build();
    if (this.isConnected) this.feed.connect(hass, this.home.weather);
    return true;
  }

  private readPlan(hass: MapHass | undefined) {
    const { preview } = this;
    const shown = hass && preview ? atLevel(hass, preview.ids, preview.level) : hass;
    this.currentModel = new PlanModel(shown, this.home, this.floor, this.portrait, this.room);
  }

  /** Opens a room's sheet, on its floor; nothing closes it. */
  showRoom(id: string | undefined) {
    const floor = this.floorWith(id);
    if (floor) this.showFloor(floor.id);
    this.room = this.floor.rooms.find((room) => room.id === id);
    this.picked = id;
    this.redraw();
  }

  /** Home as it is with nothing opened. */
  clear() {
    this.overlay.close();
    this.media.close();
    this.showRoom(undefined);
  }

  /**
   * Closes what was opened last: the window with warnings and settings or a list of all rooms (both a step at a time), a popup, films and
   * music, or a room's sheet. False when nothing is open.
   */
  closeTop() {
    if (this.status.isOpen) this.status.back();
    else if (this.popup.panel) this.popup.close();
    else if (this.overlay.shown) this.overlay.back();
    else if (this.media.opened) this.media.close();
    else if (this.room) this.showRoom(undefined);
    else return false;
    return true;
  }

  /** Something lies over the tab or its side panel, for closeTop. */
  get isOpen() { return !!(this.status.isOpen || this.popup.panel || this.overlay.shown || this.media.opened || this.room); }

  /** The tabs are one map: what it shows, the side panel and what a tap on a room does change. */
  showTab(tab: Tab) {
    this.confirm.clear();
    this.overlay.close();
    this.media.close();
    this.shadowRoot.getElementById('root')?.scrollTo({ top: 0 }); // on a phone the panel may cover the plan
    if (tab === 'chores') this.clean.start(this.room);
    this.room = undefined;
    for (const name of ['lights', 'climate', 'chores', 'security']) this.classList.toggle(name, tab === name);
    if (!this.hass) return;
    this.redraw();
    this.screen.fitPlan();
  }

  override signature() {
    return this.model.signature(this.music.speakers(), this.lights.showing) + this.climate.signature() + this.clean.signature();
  }

  /** The page for this floor. It is drawn once, and then its parts draw what is in it. */
  private build() {
    this.built = true;
    draw(html`<style>${CSS}</style>${pageHtml(this.home, this.floor)}`, this.shadowRoot, { anew: true });
    // These delegated listeners belong to the shadow root, which survives reconfiguration.
    if (!this.wired) {
      this.wired = true;
      wireActions(this);
    }
    this.classList.add('v2'); // the CSS lays the page out under .v2
    this.style.setProperty('--last-seen', JSON.stringify(say('Last seen'))); // beside a robot whose place is old
    this.header.draw(); // the plan gets the room that this leaves
    this.tabs.draw();
    this.screen.fitPlan(true);
  }

  /** Draws what is in one of the page's places (page.ts). */
  fill(id: string, content: Html | '' | typeof nothing) {
    const place = this.shadowRoot.getElementById(id);
    if (place) draw(content, place);
  }

  /** Lays the plan the other way round, or the same way anew. */
  turn(portrait: boolean) {
    this.portrait = portrait;
    this.glow.reset();
    this.sky.reset();
    this.map.build(new PlanModel(this.hass, this.home, this.floor, portrait, this.room));
    if (this.hass) this.redraw();
  }

  /** Draws everything from the current HA state, part by part. */
  override render() {
    const sr = this.shadowRoot;
    if (!sr.getElementById('over')) return;
    this.drawDanger();
    this.drawPlan();
    this.robots.forEach((robot) => robot.move());
    this.floor.rooms.forEach(({ outline }, ri) => {
      const robot = this.robots.some(({ point }) => point && inside(point, outline));
      sr.getElementById('fl-' + ri)?.classList.toggle('vac', robot);
    });
    this.map.drawTvs(this.model);
    this.glow.drawSun();
    this.header.draw();
    this.tabs.draw();
    this.side.draw();
    this.climate.draw();
    this.lights.draw();
    this.clean.draw();
    this.security.draw();
    this.media.draw();
    this.sheet.draw();
    this.overlay.draw();
    this.climate.drawn();
    this.screen.makeRoom();
    this.sky.draw();
  }

  /** The banner over everything: smoke, gas or a leak. */
  private drawDanger() {
    const dangers = warnings(this.hass, this.home).filter(({ level }) => level === 3);
    this.classList.toggle('alarmon', dangers.length > 0);
    this.fill('danger', dangers.length ? html`${haIcon(dangers[0]!.icon ?? 'mdi:alert')}<span>${dangers.map(({ text }) => text).join(', ')}</span>` : nothing);
  }

  /** The rooms, their names, the lamps and the light on the floor. */
  private drawPlan() {
    const { climate, lights } = this;
    this.glow.setLamps(this.map.draw(this.model, lights.open ? 'brightness' : climate.view, lights.room ?? climate.room ?? this.room));
  }

  /** Shows some lights at another level on the plan, while a bar is held anywhere. `null`: it was let go. */
  previewLights(ids: readonly string[] | null, level = 0) {
    clearTimeout(this.previewing);
    if (!ids || !this.hass) {
      // What it showed stays until Home Assistant has had a chance to say the same.
      this.previewing = setTimeout(() => {
        this.preview = undefined;
        this.glow.live = false;
        this.redraw();
      }, 800);
      return;
    }
    this.glow.live = true;
    this.preview = { ids, level };
    this.readPlan(this.hass);
    this.drawPlan();
    this.sky.draw();
    if (this.lights.open) this.lights.drawButtons();
  }

  forecast() {
    return this.feed.data.hourly || [];
  }

  /** By the day, or the days of the one by the hour when the weather entity has no other. */
  dailyForecast() {
    const { daily } = this.feed.data;
    return daily?.length ? daily : daysOf(this.forecast(), this.home);
  }
}
