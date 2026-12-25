// The Home Map itself: its life (options, hass, timers), when to redraw, fitting the plan to the screen, and placing
// popups. Its parts share one PlanModel per update. index.ts lists them.

import { attrOf } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { readVacuum, VacuumControl } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { ForecastFeed } from '../../devices/weather.ts';
import { devicesOf, floorOf } from '../../home/home.ts';
import type { Floor, MapRoom } from '../../home/home.ts';
import type { Tab } from '../../home/settings.ts';
import { inside } from '../../home/plan.ts';
import { warnings } from '../../features/warnings/warnings.ts';
import { BaseCard } from '../../ui/base-card.ts';
import { ThermostatTargets } from '../../devices/climate/thermostat.ts';
import { ConfirmTap } from '../../ui/confirm-tap.ts';
import { barHeight, menuIsStuck } from '../../ui/menu.ts';
import { textScale } from '../../ui/text-size.ts';
import { skyGradient, skyPhase } from '../../ui/sky.ts';
import { wireActions } from './actions.ts';
import { CleanPart } from './clean-part.ts';
import { ClimatePart } from './climate-part.ts';
import { GlowPart } from './glow-part.ts';
import { HeaderPart } from './header-part.ts';
import { LabelFit } from './label-fit.ts';
import { floorsOnPanel, isTurned, layoutFor } from './layout.ts';
import { atLevel, LightsPart } from './lights-part.ts';
import { MapPart } from './map-part.ts';
import { MediaPart } from './media-part.ts';
import { PlanModel } from './model.ts';
import type { MapHass } from './model.ts';
import { MusicPart } from './music-part.ts';
import { OverlayPart } from './overlay-part.ts';
import { pageHtml, placeFloors } from './page.ts';
import { PopupPart } from './popup-part.ts';
import { RobotPart } from './robot-part.ts';
import { SheetPart } from './sheet-part.ts';
import { SidePart } from './side-part.ts';
import { CSS } from './styles.ts';
import { TabsPart } from './tabs-part.ts';

/** On a dashboard `floor` says which floor shows first; the first one unless set. */
export class HomeMap extends BaseCard<{ floor?: string }, MapHass> {
  vacuumControl = new VacuumControl(this);
  /** The first tap on a button that needs two. */
  confirm = new ConfirmTap(() => this.redraw());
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
  tabs: TabsPart;
  side: SidePart;
  clean: CleanPart;
  climate: ClimatePart;
  lights: LightsPart;
  overlay: OverlayPart;
  media: MediaPart;
  /** The room last opened on the map or picked in Lights or Climate. */
  picked: string | undefined;
  sheet: SheetPart;
  music: MusicPart;
  popup: PopupPart;
  private fit = new LabelFit(this.shadowRoot);
  private resizer: ResizeObserver | undefined;
  private clockTimer: ReturnType<typeof setInterval> | undefined;
  private previewing: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    super();
    this.map = new MapPart(this.shadowRoot, () => this.redraw());
    this.feed = new ForecastFeed(['hourly', 'daily'], () => {
      this.header.draw();
      this.side.draw();
    });
    this.glow = new GlowPart(this);
    this.header = new HeaderPart(this);
    this.tabs = new TabsPart(this);
    this.side = new SidePart(this);
    this.clean = new CleanPart(this);
    this.climate = new ClimatePart(this);
    this.lights = new LightsPart(this);
    this.overlay = new OverlayPart(this);
    this.media = new MediaPart(this);
    this.sheet = new SheetPart(this);
    this.music = new MusicPart(this);
    this.popup = new PopupPart(this);
  }

  protected override get defaults() { return {}; }

  override reset() {
    this.built = false;
    this.resetData();
    this.music.reset();
    this.room = undefined;
    this.picked = undefined;
    this.media.reset();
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
    this.overlay.close({ atOnce: true });
    this.robots.forEach((robot) => robot.reset());
    this.pickFloor(id);
    this.room = undefined;
    this.built = false;
    this.redraw();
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

  private onResize = () => this.fitPlan();

  override start() {
    window.addEventListener('resize', this.onResize);
    if (!this.resizer) this.resizer = new ResizeObserver(() => this.fitPlan());
    this.resizer.observe(this);
    this.tabs.connect();
    if (this.hass) this.redraw();
    this.clockTimer = setInterval(() => {
      this.header.drawClock();
      this.findMenu(); // kiosk mode can hide it later than the bar, and then nothing changes size
      if (this.hass) this.update(this.hass);
    }, 1e4);
  }

  override stop(leaving: boolean) {
    window.removeEventListener('resize', this.onResize);
    this.tabs.disconnect();
    if (this.resizer) this.resizer.disconnect();
    clearInterval(this.clockTimer);
    if (leaving) this.targets.flush();
    else this.targets.cancel();
    this.confirm.clear();
    this.resetData();
    clearInterval(this.header.timer ?? undefined);
    clearInterval(this.side.progressTimer ?? undefined);
    this.header.timer = this.side.progressTimer = null;
  }

  resetData() {
    this.sheet.lights.reset();
    this.overlay.close({ atOnce: true });
    clearTimeout(this.previewing);
    this.glow.live = false;
    this.feed.close();
    this.climate.close();
    this.header.health.close();
    this.map.reset();
    this.robots.forEach((robot) => robot.reset());
    if (this.popup.panel) this.popup.close();
  }

  override shouldUpdate(hass: MapHass | undefined) {
    if (!this.floor) {
      this.shadowRoot.innerHTML = `<p>${say('This home has no floor plan in its settings')}</p>`;
      return false;
    }
    this.currentModel = new PlanModel(hass, this.home, this.floor, this.portrait, this.room);
    this.popup.setHass(hass);
    const health = this.shadowRoot.querySelector('home-health-card');
    if (health) health.hass = hass;
    if (!this.built || !this.shadowRoot.getElementById('stage')) this.build();
    if (this.isConnected) this.feed.connect(hass, this.home.weather);
    return true;
  }

  /** Opens a room's sheet, on its floor; nothing closes it. */
  showRoom(id: string | undefined) {
    const floor = this.home.floors.find((f) => f.rooms.some((room) => room.id === id));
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

  /** The tabs are one map: what it shows, the side panel and what a tap on a room does change. */
  showTab(tab: Tab) {
    this.overlay.close();
    this.media.close();
    this.shadowRoot.getElementById('root')?.scrollTo({ top: 0 }); // on a phone the panel may cover the plan
    if (tab === 'chores') this.clean.start(this.room);
    this.room = undefined;
    for (const name of ['lights', 'climate', 'chores']) this.classList.toggle(name, tab === name);
    if (!this.hass) return;
    this.redraw();
    this.fitPlan();
  }

  override signature() {
    return this.model.signature(this.music.speakers()) + this.climate.signature() + this.lights.signature() + this.clean.signature();
  }

  private build() {
    this.built = true;
    this.shadowRoot.innerHTML = `<style>${CSS}</style>${pageHtml(this.home, this.floor)}`;
    // These delegated listeners belong to the shadow root, which survives reconfiguration.
    if (!this.wired) {
      this.wired = true;
      wireActions(this);
    }
    this.classList.add('v2'); // the CSS lays the page out under .v2
    this.style.setProperty('--last-seen', `"${say('Last seen')}"`); // beside a robot whose place is old
    this.fitPlan(true);
  }

  /** Shows the button for Home Assistant's menu where nothing else opens it. */
  private findMenu() {
    this.classList.toggle('stuck', menuIsStuck(this, this.hass));
  }

  /** Sizes the plan to the stage; rebuilds it when it has to lie the other way round. */
  private fitPlan(force = false) {
    const sr = this.shadowRoot;
    const stage = sr.getElementById('stage');
    const plan = sr.getElementById('plan');
    if (!stage || !plan) return;
    const { width } = this.getBoundingClientRect();
    const text = textScale(sr);
    const layout = layoutFor(width, text);
    this.style.setProperty('--text', String(text));
    this.findMenu();
    for (const [name, on] of Object.entries(layout)) this.classList.toggle(name, on);
    // Use layout coordinates so scrolling doesn't move the room panel or resize the plan.
    const top = stage.parentElement!.offsetTop;
    this.style.setProperty('--map-top', `${top}px`);
    const room = Math.max(240, (sr.getElementById('root')?.clientHeight ?? 0) - top - 12);
    this.style.setProperty('--stH', `${room}px`);
    const { view } = this.floor;
    const turned = isTurned(layout, view);
    const [pw, ph] = turned ? [view.h, view.w] : [view.w, view.h];
    this.classList.toggle('turned', turned);
    this.style.setProperty('--plan', `${pw}/${ph}`);
    placeFloors(sr, floorsOnPanel(layout, stage.clientWidth, room, [pw, ph]));
    if (this.popup.panel) this.placePopup(sr.getElementById('wpop')!);
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    const k = Math.min(w / pw, h / ph);
    if (k) {
      plan.style.width = pw * k + 'px';
      plan.style.height = ph * k + 'px';
      this.style.setProperty('--k', k.toFixed(4));
      this.makeRoom();
    }
    if (turned !== this.portrait || force) {
      this.portrait = turned;
      this.glow.reset();
      this.map.build(new PlanModel(this.hass, this.home, this.floor, turned, this.room));
      if (this.hass) this.redraw();
      requestAnimationFrame(() => this.fitPlan());
    }
  }

  /** Draws everything from the current HA state, part by part. */
  override render() {
    const sr = this.shadowRoot;
    if (!sr.getElementById('over')) return;
    const background = sr.getElementById('bg');
    const sky = skyGradient(skyPhase(attrOf(this.hass, this.home.sun, 'elevation')));
    if (background) background.style.background = sky;
    this.style.setProperty('--sky', sky);
    this.header.drawClock();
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
    this.media.draw();
    this.map.drawWeather(this.model);
    this.sheet.draw();
    this.overlay.draw();
    this.makeRoom();
  }

  /** Where labels on the plan are in each other's way. */
  private makeRoom() {
    this.fit.fit(this.style.getPropertyValue('--k'), this.lights.open || this.climate.view !== 'light');
  }

  /** The banner over everything: smoke, gas or a leak. */
  private drawDanger() {
    const root = this.shadowRoot;
    const dangers = warnings(this.hass, this.home).filter(({ level }) => level === 3);
    this.classList.toggle('alarmon', dangers.length > 0);
    this.setText('danger', dangers.map(({ text }) => text).join(', '));
    if (dangers[0]?.icon) root.querySelector('.banner ha-icon')?.setAttribute('icon', dangers[0].icon);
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
        this.glow.live = false;
        this.redraw();
      }, 800);
      return;
    }
    this.glow.live = true;
    this.currentModel = new PlanModel(atLevel(this.hass, ids, level), this.home, this.floor, this.portrait, this.room);
    this.drawPlan();
    if (this.lights.open) this.lights.drawButtons();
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
    const t = Math.max(r.top, barHeight(this) || 0);
    const b = Math.min(r.bottom, window.innerHeight);
    return { top: Math.max(0, Math.round(t - r.top)), h: Math.max(220, Math.round(b - t)) };
  }

  placePopup(pop: HTMLElement) {
    if (this.matches('.isport')) {
      const v = this.visibleBox();
      Object.assign(pop.style, { top: `${v.top}px`, bottom: 'auto', height: `${v.h}px` });
    } else Object.assign(pop.style, { top: '', bottom: '', height: '' });
  }
}
