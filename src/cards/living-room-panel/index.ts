// living-room-panel-card: the Living Room wall panel (dashboard living-room), a small landscape touch screen.
// home    clock and chips, thermostat dial, light with its lamps and two scenes, buttons, humidity or the player
// lights  each lamp, warmth, every scene
// movie   the Movie night menu (movie-night-card, in fancy-cards.js), when `movie` is configured
// music   the speaker: cover art, controls, volume, the music library window; or Plex while it plays on the TV
// Home, Lights and Movie night are pages of one card. Music is a dashboard view of its own (page: music), as it
// was. Nothing scrolls. Smoke covers everything in red.
//
//   model.ts     reads HA into what each page shows
//   view.ts      the pages as HTML
//   styles.ts    the CSS
//   config.ts    default entities, thermostat modes
//   index.ts     this file: the element, taps, sliders, the dial, timers
//
// It shows the music library (<lr-music-browser>, src/shared/music-library.ts) inside its music page;
// other cards open it over the page with openLibrary(). The page is redrawn whole when what it shows changes; not while a slider or the
// dial is being dragged.

import { HistoryRequest } from '../../core/history.ts';
import type { HassWebSocket } from '../../core/history.ts';
import { BaseCard, defineCard } from '../../ui/base-card.ts';
import { ThermostatTargets, dragDial } from '../../ui/dial.ts';
import { navigate, openMoreInfo, stateOf } from '../../core/ha.ts';
import type { HassServices, ServiceData } from '../../core/ha.ts';
import { dragLevel } from '../../ui/level-bar.ts';
import { dragBrightness } from '../../devices/light/brightness.ts';
import { powerDomain } from '../../devices/light/lights.ts';
import { bindPlayer, openLibrary, playerHtml, playerSignature, tickPlayers } from '../../features/music/music.ts';
import type { PlayerHass } from '../../features/music/model.ts';
import { clamp } from '../../core/num.ts';
import { clock } from '../../core/time.ts';
import { VacuumControl } from '../../devices/vacuum/vacuum.ts';
import { DEFAULTS } from './config.ts';
import type { LivingConfig, Page } from './config.ts';
import { readHome, readLights, readMovie, readMusic } from './model.ts';
import { controlPlex, plexHtml } from '../../features/films/plex.ts';
import { CSS } from './styles.ts';
import { homeHtml, lightsHtml, movieHtml, musicHtml } from './view.ts';

interface LivingHass extends PlayerHass, HassServices, HassWebSocket {
  locale?: { language?: string };
}

class LivingRoomPanelCard extends BaseCard<LivingConfig, LivingHass> {
  history = new HistoryRequest();
  vacuumControl = new VacuumControl(this);

  static override actionKey = 'act';
  static override styles = CSS;
  protected override get defaults() { return LivingRoomPanelCard.defaults; }
  static defaults = DEFAULTS;

  _hist: number[] | null;
  _histAt: number;
  _minute: number | undefined;
  _timer: ReturnType<typeof setInterval> | undefined;
  _releaseLight: ReturnType<typeof setTimeout> | undefined;
  library: ReturnType<typeof openLibrary> | null | undefined;
  volumeDragging: boolean | undefined;
  draggingDial: boolean | undefined;
  draggingLight: boolean | undefined;
  targets: ThermostatTargets;
  private source: 'music' | 'plex' | null = null;
  pageModel?: ReturnType<typeof readHome | typeof readLights | typeof readMovie | typeof readMusic>;
  /** The page opened from another one here; else the configured one. */
  private opened: Page | null = null;
  get page() { return this.opened ?? this.config.page; }
  /** Kept while its page is open, so a redraw doesn't lose unsaved preset levels. */
  private movieCard: HTMLElementTagNameMap['movie-night-card'] | null = null;

  constructor() {
    super();
    this.shadowRoot.addEventListener('click', event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-plex]') : null;
      const id = this.config.plex;
      if (button?.dataset.plex && id) void controlPlex(this, id, button.dataset.plex, () => tickPlayers(this.shadowRoot, this._hass));
    });
    bindPlayer(this.shadowRoot, () => ({
      hass: this._hass,
      call: (domain: string, service: string, data: ServiceData) => this.call(domain, service, data),
      card: this,
      volumeDrag: (active: boolean) => {
        this.volumeDragging = active;
        if (!active) this.redraw();
      },
      library: (id: string) => {
        this.library ??= openLibrary(this, this.hass, id, () => {
          this.library = null;
          if (this.isConnected) this.redraw();
        }, { inline: true });
      },
    }));
    this._hist = null; // humidity over 24 h
    this._histAt = 0;
    this.targets = new ThermostatTargets(this);
  }

  static override getStubConfig() {
    return { page: 'home' };
  }

  override getCardSize() {
    return 10;
  }

  getGridOptions() {
    return { columns: 'full', rows: 10 };
  }

  override setConfig(config?: Partial<LivingConfig> | null) {
    this.targets.cancel();
    this.resetGestures();
    this.history.cancel();
    this._hist = null;
    this._histAt = 0;
    this.library?.close();
    this.opened = null;
    this.movieCard = null;
    const missing = config?.page === 'music' ? !(config.player ?? DEFAULTS.player) : config?.page === 'movie' && !config.movie;
    super.setConfig(missing ? { ...config, page: 'home' } : config);
  }

  connectedCallback() {
    this._timer = setInterval(() => this._tick(), 1e3);
    this._tick();
  }

  resetGestures() {
    clearTimeout(this._releaseLight);
    this.volumeDragging = this.draggingDial = this.draggingLight = false;
  }

  disconnectedCallback() {
    this.targets.flush();
    this.resetGestures();
    clearInterval(this._timer);
    this.history.cancel();
    this._histAt = 0;
    this.library?.close();
  }

  override shouldUpdate(hass: LivingHass | undefined) {
    if (this.library) {
      if (this.page === 'music' && stateOf(hass, this.config.smoke) !== 'on') {
        this.library.setHass(hass);
        return false;
      }
      this.library.close();
    }
    if (stateOf(hass, this.config.smoke) === 'on') this.resetGestures();
    return !this.volumeDragging && !this.draggingDial && !this.draggingLight;
  }

  // Draw the same model we compared. The clock ticks independently.
  override signature(hass: LivingHass | undefined) {
    const c = this.config;
    if (this.page === 'lights') return JSON.stringify(this.pageModel = readLights(hass, c));
    if (this.page === 'movie') return JSON.stringify(this.pageModel = readMovie(hass, c));
    if (this.page === 'music') {
      this.pageModel = readMusic(hass, c);
      return JSON.stringify([this.pageModel, playerSignature(hass, c.player), this.sigOf(hass, [c.plex, c.tv]), this.source]);
    }
    this.pageModel = readHome(hass, c, c.climate ? this.targets.get(c.climate) : null, this._hist, this.vacuumControl.busy);
    const { clock, ...home } = this.pageModel;
    return JSON.stringify([clock.hour, home, home.player && playerSignature(hass, home.player)]);
  }

  /** Opens another page: here, except to and from Music, which is another view of this dashboard. */
  _nav(view?: string) {
    if (!view) return;
    if (this.config.page !== 'music' && (view === 'home' || view === 'lights' || view === 'movie')) {
      if (view === 'movie' && !customElements.get('movie-night-card')) {
        this.toast('Movie night is unavailable');
        return;
      }
      this.opened = view;
      this.resetGestures(); // a light just dragged would hold this redraw back
      this.redraw();
      return;
    }
    const dashboard = window.location.pathname.split('/').slice(0, 2).join('/');
    const path = this.config.paths[view] || `${dashboard}/${view}`;
    navigate(path + (window.location.search || ''));
  }

  /** Turns a script or switch on, or off while it's on (a running script reads as on). */
  _toggle(id?: string | null) {
    if (!id) return;
    this.call(id.split('.')[0]!, stateOf(this._hass, id) === 'on' ? 'turn_off' : 'turn_on', { entity_id: id });
  }

  override onAction(d: DOMStringMap) {
    const c = this.config;
    switch (d.act) {
      case 'source':
        this.source = d.source === 'plex' ? 'plex' : 'music';
        this.redraw();
        break;
      case 'plus':
      case 'minus':
        if (c.climate) this.targets.step(c.climate, d.act === 'plus' ? 1 : -1);
        break;
      case 'mode':
        this.call('climate', 'set_hvac_mode', { entity_id: c.climate, hvac_mode: d.mode });
        break;
      case 'light':
        if (c.light) this.call(powerDomain([c.light]), 'toggle', { entity_id: c.light });
        break;
      case 'lamp': {
        const lamp = this._lamp(d.k);
        if (lamp?.na) this.toast(`${lamp.name} is offline`);
        else if (lamp) this.call(powerDomain(lamp.ids), lamp.on ? 'turn_off' : 'turn_on', { entity_id: lamp.ids });
        break;
      }
      case 'scene':
        this.call('scene', 'turn_on', { entity_id: d.ent });
        break;
      case 'scooter':
        this._toggle(c.scooter);
        break;
      case 'goodnight':
        this._toggle(c.goodnight);
        break;
      case 'cleanup':
        this.vacuumControl.toggle(c.vacuum_room);
        break;
      case 'nav':
        this._nav(d.path);
        break;
      case 'laundry':
        this.call('input_boolean', 'turn_off', { entity_id: c.laundry });
        break;
      case 'more':
        if (d.ent) openMoreInfo(this, d.ent);
        break;
      default:
    }
  }

  /** The lamp of a bar or button on the Lights page. */
  _lamp(index?: string) {
    return this.pageModel?.page === 'lights' ? this.pageModel.lamps[Number(index)] : undefined;
  }

  /**
   * Drag anywhere on `bar`, except on its own button. The page isn't redrawn meanwhile, nor for a moment after a
   * change (`done(true)`), until HA reports it.
   */
  _slider(bar: HTMLElement | null, start: (ev: PointerEvent, done: (changed: boolean) => void) => void) {
    bar?.addEventListener('pointerdown', (ev) => {
      if (ev.target instanceof Element && ev.target.closest('button')) return;
      clearTimeout(this._releaseLight);
      this.draggingLight = true;
      start(ev, (changed) => {
        this._releaseLight = setTimeout(() => {
          this.draggingLight = false;
          this.redraw();
        }, changed ? 700 : 0);
      });
    });
  }

  /** Wires the page just drawn: sliders and the thermostat dial. */
  _bind() {
    const model = this.pageModel;
    if (model?.page === 'home') {
      const bar = this.shadowRoot.querySelector<HTMLElement>('#lsl');
      if (bar && model.light.dimmable) this._slider(bar, (ev, done) => dragBrightness(bar, ev, this, this.config.light, { finish: (pct) => done(pct != null) }));
      this._bindDial();
    } else if (model?.page === 'lights') {
      this.shadowRoot.querySelectorAll<HTMLElement>('[data-lamp]').forEach((bar) => {
        const lamp = this._lamp(bar.dataset.lamp);
        if (lamp?.dimmable) this._slider(bar, (ev, done) => dragBrightness(bar, ev, this, lamp.ids, { finish: (pct) => done(pct != null) }));
      });
      const { warmth } = model;
      const bar = this.shadowRoot.querySelector<HTMLElement>('#warm');
      if (bar && warmth) this._slider(bar, (ev, done) => {
        ev.preventDefault();
        dragLevel(bar, ev, {
          lo: warmth.lo, hi: warmth.hi, step: 50,
          onEnd: (kelvin) => {
            if (kelvin != null) this.call('light', 'turn_on', { entity_id: warmth.ids, color_temp_kelvin: kelvin });
            done(kelvin != null);
          },
        });
      });
    }
  }

  /** Drag the target marker around the dial (the ring, not the middle); sent to HA when let go. */
  _bindDial() {
    const ring = this.shadowRoot.querySelector<SVGElement>('.dial .hit');
    const climate = this.config.climate;
    if (!ring || !climate) return;
    ring.addEventListener('pointerdown', (ev) => {
      dragDial(ev, ring, this.targets, climate, {
        dot: ring.ownerSVGElement?.querySelector('.mk') ?? null,
        lock: (active) => { this.draggingDial = active; },
      });
    });
  }

  /** Every second: the clock, the music position; the humidity history every 15 min. */
  _tick() {
    if (this._hass && this.config && this.page !== 'music' && this._minute !== Math.floor(Date.now() / 60000)) {
      this._minute = Math.floor(Date.now() / 60000);
      this.update(this._hass);
    }
    const sr = this.shadowRoot;
    if (!sr || !this.config || !this._hass) return;
    const now = clock(this.config.time_zone, this._hass);
    sr.querySelectorAll('.clk').forEach((el) => {
      if (el.textContent !== now.time) el.textContent = now.time;
    });
    sr.querySelectorAll('.dt').forEach((el) => {
      if (el.textContent !== now.date) el.textContent = now.date;
    });
    if (this.page === 'music') tickPlayers(sr, this._hass);
    else if (this.page === 'home' && Date.now() - this._histAt > 9e5) this._loadHist();
  }

  /** Humidity over the last 24 h from HA's history, as 48 half-hour averages. */
  _loadHist() {
    this._histAt = Date.now();
    const hass = this._hass;
    if (!hass || !hass.callWS || !this.config.humidity) return;
    const id = this.config.humidity;
    this.history.load(hass, [id], 864e5, ({ r, start, end, err }) => {
      if (err) return;
      const points: [number, number][] = [];
      ((r && r[id]) || []).forEach((o) => {
        const v = parseFloat(String(o.s ?? o.state));
        let t = o.lu != null ? 1e3 * o.lu : Date.parse(String(o.last_updated || o.last_changed || o.lc || ''));
        if (o.lc != null && typeof o.lc === 'number') t = 1e3 * o.lc;
        if (Number.isFinite(v) && Number.isFinite(t)) points.push([t, v]);
      });
      const t0 = start;
      const span = end - t0;
      const sums = new Array<number>(48).fill(0);
      const counts = new Array<number>(48).fill(0);
      points.forEach(([t, v]) => {
        const i = clamp(Math.floor(((t - t0) / span) * 48), 0, 47);
        sums[i]! += v;
        counts[i]!++;
      });
      // each half hour's average; a half hour with no reading keeps the last value
      const values = [];
      let last = points.length ? points[0]![1] : null;
      for (let i = 0; i < 48; i++) {
        if (counts[i]!) last = sums[i]! / counts[i]!;
        if (last != null) values.push(last);
      }
      this._hist = values;
      this.redraw();
    }, { include_start_time_state: true });
  }

  override render() {
    const c = this.config;
    const model = this.pageModel;
    if (!model) return '';
    if (model.page !== 'movie') this.movieCard = null;
    switch (model.page) {
      case 'lights': return lightsHtml(model);
      case 'movie': return movieHtml(model);
      case 'music': {
        const showPlex = !!model.plex && this.source !== 'music';
        return musicHtml(model, showPlex && model.plex
          ? plexHtml(this._hass, model.plex, { page: true })
          : playerHtml(this._hass, c.player, { page: true, power: true }), showPlex);
      }
      default: return homeHtml(model, c, model.player ? playerHtml(this._hass, model.player, { strip: 'data-act="nav" data-path="music"' }) : '');
    }
  }

  override afterRender() {
    if (this.page === 'movie') this._showMovie();
    this._bind();
    this._tick();
  }

  override quietUpdate() {
    if (this.movieCard) this.movieCard.hass = this._hass;
  }

  /** Puts the shared Movie night menu on its page. */
  _showMovie() {
    const { movie, tv } = this.config;
    if (!movie) return;
    if (!this.movieCard) {
      this.movieCard = document.createElement('movie-night-card');
      this.movieCard.setAttribute('embedded', '');
      this.movieCard.setAttribute('wide', '');
      this.movieCard.setConfig(tv ? { tv, ...movie } : movie);
    }
    this.movieCard.hass = this._hass;
    this.shadowRoot.querySelector('.movie')?.append(this.movieCard);
  }
}

defineCard('living-room-panel-card', LivingRoomPanelCard, { name: 'Living room wall panel', description: 'Touch panel for the living room: home, lights, Movie night and music' });
