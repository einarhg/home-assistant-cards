// room-panel-card: a wall panel for one room, a small landscape touch screen. On a dashboard `room` says which.
// home    clock and chips, thermostat dial, light with its lamps and favourite scenes, buttons, humidity or the player
// lights  each lamp, warmth, every scene
// covers  each curtain or blind, when the room has several
// alarm   the wake-up alarm, when the room has one
// movie   the films menu, when the home has settings for films
// rest    on a low screen: the scenes, buttons and readings that have no room on Home
// music   the speaker: cover art, controls, volume, the music library window; or the film while one is on
// All of them but Music are pages of one card. Music is a dashboard view of its own (page: music). Nothing scrolls.
// Photos cover it while nobody uses it, in a home that has set some. Smoke and gas cover everything in red.
//
//   model.ts     reads HA into what each page shows
//   view.ts      the pages
//   styles.ts    the CSS
//   covers.ts    the curtains: their tile, and a row for each
//   alarm.ts     the page of the alarm
//   sliders.ts   dragging the light, lamps, warmth, the dial, and how bright the alarm gets
//   humidity.ts  the humidity line over a day
//   space.ts     whether everything fits, and what goes to the page More when it doesn't
//   config.ts    the panel's options, thermostat modes
//   index.ts     this file: the element, taps, timers

import { navigate, openMoreInfo } from '../../core/ha.ts';
import type { HassServices, ServiceData } from '../../core/ha.ts';
import type { HassWebSocket } from '../../core/history.ts';
import { say } from '../../core/say.ts';
import { clock } from '../../core/time.ts';
import { emptiedKey, markEmptied } from '../../devices/appliance/index.ts';
import { modeCall, ThermostatTargets } from '../../devices/climate/thermostat.ts';
import { dangerOf } from '../../devices/detector.ts';
import { switchLights } from '../../devices/light/lights.ts';
import { lightRow } from '../../devices/light/room-lights.ts';
import { sceneCall } from '../../devices/light/scenes.ts';
import { filmModule, filmOn, filmPlayers, filmSetup } from '../../devices/player/film.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import { coverButtonCall } from '../../devices/cover.ts';
import { mapChange, readVacuum, VacuumControl } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import { runAction } from '../../features/actions/actions.ts';
import { AlarmControl } from '../../features/alarm/alarm.ts';
import { PageWeather } from '../../features/floorplan/outside/page-weather.ts';
import { toggleRoom } from '../../features/lights/controls.ts';
import { controlFilm, filmHtml } from '../../features/films/player.ts';
import { readyShelf } from '../../features/films/shelf.ts';
import { LibraryHost, bindPlayer, playerHtml, playerSignature, tickPlayers } from '../../features/music/music.ts';
import { mayRest, RestingPhotos } from '../../features/photos/resting.ts';
import { needsLook } from '../../features/warnings/warnings.ts';
import { actionsOn, devicesIn, devicesOf, mainPlayer } from '../../home/home.ts';
import type { Home, Room } from '../../home/home.ts';
import { BaseCard, defineCard } from '../../ui/base-card.ts';
import { clockHtml } from '../../ui/clock.ts';
import { ConfirmTap } from '../../ui/confirm-tap.ts';
import { draw, html } from '../../ui/html.ts';
import { HIDES, homeWithout } from './config.ts';
import type { Page, PanelOptions } from './config.ts';
import { HumidityLine } from './humidity.ts';
import { homePage, settleHome, readAlarmPage, readCoverPage, readLights, readMovie, readMusic, zoneOf } from './model.ts';
import { Sliders } from './sliders.ts';
import { Space } from './space.ts';
import { CSS } from './styles.ts';
import { alarmHtml, coversHtml, homeHtml, lightsHtml, movieHtml, musicHtml, restHtml } from './view.ts';

interface PanelHass extends PlayerHass, HassServices, HassWebSocket {
  locale?: { language?: string };
}
export type PageModel = ReturnType<typeof homePage | typeof readLights | typeof readCoverPage | typeof readAlarmPage | typeof readMovie | typeof readMusic>;
/** The pages that open in place. Music is another view of the dashboard. */
const HERE: readonly Page[] = ['home', 'lights', 'covers', 'alarm', 'movie', 'rest'];

export class RoomPanel extends BaseCard<PanelOptions, PanelHass> {
  static override actionKey = 'act';
  static override styles = CSS;
  protected override get defaults(): PanelOptions { return { page: 'home' }; }

  /** The home without what this panel hides. */
  private shown: Home | undefined;
  private vacuumControl = new VacuumControl(this);
  alarm = new AlarmControl(this);
  private humidity = new HumidityLine(() => this.redraw());
  private minute: number | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;
  private library = new LibraryHost(this, { inline: true, onClose: () => { if (this.isConnected) this.redraw(); } });
  private confirm = new ConfirmTap(() => this.redraw(), { root: this.shadowRoot });
  private space = new Space(this, () => this.redraw());
  private weather = new PageWeather(this);
  /** They begin from any page, and end on the one that the dashboard has set. */
  private photos = new RestingPhotos(this, {
    photos: () => this.home.photos,
    may: (hass) => !this.unsaved && mayRest(hass, this.home, needsLook(hass, this.home)),
    changed: () => { this.opened = null; this.redraw(); },
  });
  private volumeDragging = false;
  private source: 'music' | 'film' | null = null;
  targets = new ThermostatTargets(this);
  private sliders = new Sliders(this);
  /** None in a home without rooms. Films and music need none. */
  room: Room | undefined;
  pageModel?: PageModel;
  /** The page opened from another one here; else the configured one. */
  private opened: Page | null = null;
  /** Kept while its page is open, so a redraw doesn't lose unsaved preset levels. */
  private movieCard: HTMLElementTagNameMap['movie-night-card'] | null = null;

  constructor() {
    super();
    this.shadowRoot.addEventListener('click', event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-film]') : null;
      const id = button && filmOn(this.hass, filmSetup(this.home)); // without a button there may be no home yet
      if (button?.dataset.film && id) void controlFilm(this, id, button.dataset.film, () => tickPlayers(this.shadowRoot, this.hass));
    });
    bindPlayer(this.shadowRoot, () => ({
      hass: this.hass,
      call: (domain: string, service: string, data: ServiceData) => this.call(domain, service, data),
      card: this,
      volumeDrag: (active: boolean) => {
        this.volumeDragging = active;
        if (!active) this.redraw();
      },
      library: (id: string) => this.library.open(id),
    }));
  }

  static override getStubConfig() { return { page: 'home' }; }

  override getCardSize() {
    return 10;
  }

  getGridOptions() {
    return { columns: 'full', rows: 10 };
  }

  override get home() {
    return this.shown ?? super.home;
  }

  /** The page on screen. All but Home need something to show. */
  get page(): Page | 'photos' {
    if (this.photos.on) return 'photos';
    const page = this.opened ?? this.config.page;
    const { home, room } = this;
    const empty = {
      home: false, lights: false, covers: !room || !devicesIn(home, room.id, 'cover').length, alarm: !room?.alarm, movie: !home.films, music: !mainPlayer(home),
      rest: !this.space.short,
    };
    return empty[page] ? 'home' : page;
  }

  /** Levels for a film that nobody has saved yet. */
  override get unsaved() { return !!this.movieCard?.unsaved; }

  protected override optionProblem({ hide }: Partial<PanelOptions>) {
    if (hide !== undefined && (!Array.isArray(hide) || hide.some((v) => !HIDES.includes(v)))) {
      return say('Set hide to a list of films, music or photos');
    }
    return undefined;
  }

  override reset() {
    const { config } = this;
    this.shown = homeWithout(super.home, config.hide ?? []);
    const { home } = this;
    this.room = home.rooms.find(({ id }) => id === config.room) ?? home.main;
    this.humidity.reset();
    this.opened = null;
    this.movieCard = null;
  }

  override start() {
    this.weather.draw();
    this.timer = setInterval(() => this.tick(), 1e3);
    this.space.connect(this);
    this.photos.start();
    this.tick();
  }

  resetGestures() {
    this.sliders.cancel();
    this.volumeDragging = false;
  }

  override stop(leaving: boolean) {
    if (leaving) this.targets.flush();
    else this.targets.cancel();
    this.alarm.cancel();
    this.resetGestures();
    this.confirm.clear();
    clearInterval(this.timer);
    this.space.disconnect();
    this.weather.stop();
    this.photos.stop();
    this.humidity.stop();
    this.library.close();
  }

  override shouldUpdate(hass: PanelHass | undefined) {
    const { page } = this;
    this.photos.update();
    if (page !== this.page) this.drawnAs = null; // a photo comes or goes by what others read
    if (!this.room && ['home', 'lights', 'rest'].includes(this.page)) {
      draw(html`<p>${say('This home has no rooms in its settings')}</p>`, this.shadowRoot);
      return false;
    }
    const danger = dangerOf(hass, this.home);
    if (this.library.isOpen) {
      if (this.page === 'music' && !danger) {
        this.library.update();
        return false;
      }
      this.library.close();
    }
    if (danger) this.resetGestures();
    return !this.volumeDragging && !this.sliders.active;
  }

  // Draw the same model we compared. The clock ticks independently.
  override signature(hass: PanelHass | undefined) {
    const { home, room } = this;
    const player = mainPlayer(home)?.entity;
    switch (this.page) {
      case 'lights': return room && JSON.stringify(this.pageModel = readLights(hass, home, room));
      case 'covers': return room && JSON.stringify(this.pageModel = readCoverPage(hass, home, room));
      case 'alarm': return room?.alarm && JSON.stringify(this.pageModel = readAlarmPage(hass, home, room, this.alarm.read(room.alarm)));
      case 'movie': return JSON.stringify(this.pageModel = readMovie(hass, home));
      case 'photos': return 'photos'; // they say themselves when they change
      case 'music': {
        const setup = filmSetup(home);
        this.pageModel = readMusic(hass, home);
        return JSON.stringify([this.pageModel, playerSignature(hass, player), this.sigOf(hass, filmPlayers(setup)), this.source]);
      }
      default: {
        if (!room) return undefined;
        const target = room.climate ? this.targets.get(room.climate) : null;
        const pressed = (vacuum: Vacuum) => this.vacuumControl.busy(vacuum);
        const alarm = room.alarm ? this.alarm.read(room.alarm) : null;
        settleHome(hass, home, this.confirm);
        this.pageModel = homePage(hass, home, room, target, this.humidity.values, pressed, this.confirm.armed, alarm);
        const { clock, ...shown } = this.pageModel;
        return JSON.stringify([this.page, this.space.short, clock.hour, shown, shown.player && playerSignature(hass, shown.player)]);
      }
    }
  }

  /** Opens another page: here, except to and from Music, which is another view of this dashboard. */
  private nav(view?: string) {
    if (!view) return;
    const here = HERE.find((page) => page === view);
    if (this.config.page !== 'music' && here) {
      this.opened = here;
      this.resetGestures(); // a light just dragged would hold this redraw back
      this.redraw();
      return;
    }
    const { panel_home: home, panel_music: music } = this.home.pages;
    const dashboard = window.location.pathname.split('/').slice(0, 2).join('/');
    navigate(((view === 'music' ? music : home) || `${dashboard}/${view}`) + (window.location.search || ''));
  }

  override onAction(d: DOMStringMap) {
    const { home, room } = this;
    switch (d.act) {
      case 'source':
        this.source = d.source === 'film' ? 'film' : 'music';
        this.redraw();
        break;
      case 'plus':
      case 'minus':
        if (room?.climate) this.targets.step(room.climate, d.act === 'plus' ? 1 : -1);
        break;
      case 'mode': if (room?.climate && d.mode) void this.call(...modeCall(room.climate, d.mode)); break;
      case 'light':
      case 'lamps':
        if (room) toggleRoom(this, lightRow(this.hass, home, room));
        break;
      case 'lamp': {
        const lamp = this.lamp(d.k);
        if (lamp?.na) this.toast(say('{name} is offline', { name: lamp.name }));
        else if (lamp) void this.call(...switchLights(lamp.on ? 'off' : 'on', lamp.ids));
        break;
      }
      case 'cover': {
        const covers = room ? devicesIn(home, room.id, 'cover')
          .filter((_, k) => (d.k == null || k === Number(d.k))).map(({ entity }) => entity) : [];
        const call = coverButtonCall(this.hass, d.do, covers, true);
        if (call) void this.call(...call);
        break;
      }
      case 'alarm':
        if (room?.alarm) this.alarm.toggle(room.alarm, Number(d.k));
        break;
      case 'alarm-move':
        if (room?.alarm) this.alarm.move(room.alarm, Number(d.k), Number(d.by));
        break;
      case 'alarm-does':
        if (room?.alarm) this.alarm.toggleDoes(room.alarm, d.k === 'covers' ? 'covers' : 'lights');
        break;
      case 'scene': if (d.ent) void this.call(...sceneCall(d.ent)); break;
      case 'action': {
        const action = actionsOn(home, 'room-panel', room).find(({ key }) => key === d.id);
        if (action) runAction(this, action, this.confirm);
        this.redraw();
        break;
      }
      case 'cleanup': {
        const vacuum = devicesOf(home, 'vacuum').find(({ id }) => id === d.id);
        const zone = vacuum && room && zoneOf(this.hass, home, room, vacuum);
        if (!vacuum) return;
        const change = mapChange(this.hass, vacuum);
        if (change && (change.another || room && change.gone.includes(room.id)) && !readVacuum(this.hass, vacuum).cleaning) return;
        void this.vacuumControl.toggle(vacuum, zone == null ? [] : [zone], this.confirm);
        break;
      }
      case 'nav':
        this.nav(d.path);
        break;
      case 'emptied': {
        const appliance = devicesOf(home, 'appliance').find(({ id }) => id === d.id);
        if (appliance && this.confirm.tap(emptiedKey(appliance))) void this.report(this.call(...markEmptied(appliance)), say('Marked as emptied'));
        this.redraw();
        break;
      }
      case 'more':
        if (d.ent) openMoreInfo(this, d.ent);
        break;
      default:
    }
  }

  /** The lamp of a bar or button on the Lights page. */
  lamp(index?: string) {
    return this.pageModel?.page === 'lights' ? this.pageModel.lamps[Number(index)] : undefined;
  }

  /** Every second: the clock, the music position; the humidity history every 15 min. */
  private tick() {
    const minute = Math.floor(Date.now() / 60000);
    if (this.hass && this.page !== 'music' && this.minute !== minute) {
      this.minute = minute;
      this.update(this.hass);
      if (this.home.films) readyShelf(this.hass, filmSetup(this.home));
    }
    if (!this.hass) return;
    const sr = this.shadowRoot;
    const now = clock(this.home);
    sr.querySelectorAll<HTMLElement>('.clk').forEach((el) => draw(clockHtml(now.time), el));
    sr.querySelectorAll('.dt').forEach((el) => {
      if (el.textContent !== now.date) el.textContent = now.date;
    });
    if (this.page === 'music') tickPlayers(sr, this.hass);
    else if (['home', 'rest'].includes(this.page)) this.humidity.tick(this.hass, this.room?.humidity);
  }

  override render() {
    const { pageModel: model, home } = this;
    if (this.photos.on) return html`${this.photos.html()}`;
    if (!model) return html``;
    if (model.page !== 'movie') this.movieCard = null;
    switch (model.page) {
      case 'lights': return lightsHtml(model);
      case 'covers': return coversHtml(model);
      case 'alarm': return alarmHtml(model);
      case 'movie': return movieHtml(model, this.menu());
      case 'music': {
        const setup = filmSetup(home);
        const showFilm = !!model.film && this.source !== 'music';
        return musicHtml(model, showFilm && model.film
          ? filmHtml(this.hass, setup, model.film, { page: true })
          : playerHtml(this.hass, home, mainPlayer(home)?.entity, { page: true, power: true }), filmModule(setup), showFilm);
      }
      default: {
        const player = model.player ? playerHtml(this.hass, home, model.player, { strip: { 'data-act': 'nav', 'data-path': 'music' } }) : '';
        return this.page === 'rest' ? restHtml(model, player) : homeHtml(model, player, this.space.short);
      }
    }
  }

  override afterRender() {
    this.weather.draw();
    this.tick();
  }

  override quietUpdate() {
    if (this.movieCard) this.movieCard.hass = this.hass;
  }

  /** The films menu that other cards show too. */
  private menu() {
    if (!this.movieCard) {
      this.movieCard = document.createElement('movie-night-card');
      this.movieCard.setAttribute('embedded', '');
      this.movieCard.setAttribute('wide', '');
      this.movieCard.setConfig({});
    }
    this.movieCard.hass = this.hass;
    return this.movieCard;
  }
}

defineCard('room-panel-card', RoomPanel, { name: 'Room panel', description: 'A small touch screen for one room: climate, lights, films and music' },
  'living-room-panel-card');
