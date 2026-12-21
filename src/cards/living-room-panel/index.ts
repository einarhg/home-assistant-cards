// living-room-panel-card: the Living Room wall panel (dashboard living-room), a touch screen with two pages.
// page: home   clock and chips, thermostat dial, light and scenes, cleanup and goodnight buttons, humidity
// page: music  the speaker: cover art, controls, volume, and the music library window
// Smoke covers everything in red.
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

import { HistoryRequest } from '../../shared/history.ts';
import type { HassWebSocket } from '../../shared/history.ts';
import { BaseCard, defineCard } from '../../shared/base-card.ts';
import { ThermostatTargets, dragDial } from '../../shared/dial.ts';
import { lockAction, navigate, openMoreInfo, stateOf } from '../../shared/ha.ts';
import type { HassServices, ServiceData } from '../../shared/ha.ts';
import { dragBrightness } from '../../shared/level-bar.ts';
import { powerDomain } from '../../shared/lights.ts';
import { bindPlayer, openLibrary, playerHtml, playerSignature, tickPlayers } from '../../shared/music.ts';
import type { PlayerHass } from '../../shared/music/model.ts';
import { clamp } from '../../shared/num.ts';
import { clock } from '../../shared/time.ts';
import { VacuumControl } from '../../shared/vacuum.ts';
import { DEFAULTS } from './config.ts';
import type { LivingConfig } from './config.ts';
import { readHome, readMusic } from './model.ts';
import { activePlex, controlPlex, plexHtml, tickPlex } from '../../shared/plex.ts';
import { CSS } from './styles.ts';
import { homeHtml, musicHtml } from './view.ts';

interface LivingHass extends PlayerHass, HassServices, HassWebSocket {
  locale?: { language?: string };
}

class LivingRoomPanelCard extends BaseCard<LivingConfig, LivingHass> {
  history = new HistoryRequest();
  vacuumControl = new VacuumControl(this);

  static override actionKey = 'act';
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
  pageModel?: ReturnType<typeof readHome> | ReturnType<typeof readMusic>;

  constructor() {
    super();
    this.shadowRoot.addEventListener('click', event => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('.plex [data-a]') : null;
      const id = this.config.plex;
      if (button?.dataset.a && id && this.config.page === 'music') {
        void controlPlex(this, id, button.dataset.a, () => this._tickMusic());
      }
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
    this.source = null;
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
    const player = config?.player ?? DEFAULTS.player;
    super.setConfig(!player && config?.page === 'music' ? { ...config, page: 'home' } : config);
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
    this.targets.cancel();
    this.resetGestures();
    clearInterval(this._timer);
    this.history.cancel();
    this._histAt = 0;
    this.library?.close();
  }

  override shouldUpdate(hass: LivingHass | undefined) {
    if (this.library) {
      if (this.config.page === 'music' && stateOf(hass, this.config.smoke) !== 'on') {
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
    if (c.page === 'music') {
      this.pageModel = readMusic(hass, c);
      return JSON.stringify(['music', this.pageModel, playerSignature(hass, c.player), this.sigOf(hass, [c.plex, c.tv]), this.source]);
    }
    this.pageModel = readHome(hass, c, c.climate ? this.targets.get(c.climate) : null, this._hist, this.vacuumControl.busy);
    const { clock, ...home } = this.pageModel;
    return JSON.stringify(['home', clock.hour, home]);
  }

  /** Goes to another view of this dashboard ("music", "home"). */
  _nav(view?: string) {
    if (!view) return;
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
        this.vacuumControl.toggle(c.cleanup_area);
        break;
      case 'nav':
        this._nav(d.path);
        break;
      case 'laundry':
        this.call('input_boolean', 'turn_off', { entity_id: c.laundry });
        break;
      case 'lock':
      case 'unlock':
        // A slider can hold the old label on screen while HA updates the lock.
        if (c.lock && lockAction(stateOf(this.hass, c.lock)) === d.act)
          this.call('lock', d.act, { entity_id: c.lock });
        break;
      case 'more':
        if (d.ent) openMoreInfo(this, d.ent);
        break;
      default:
    }
  }

  /** Wires the page just drawn: sliders and the thermostat dial. */
  _bind() {
    const sr = this.shadowRoot;
    const bar = sr.querySelector<HTMLElement>('#lsl');
    if (bar) bar.addEventListener('pointerdown', (ev) => {
      clearTimeout(this._releaseLight);
      this.draggingLight = true;
      dragBrightness(bar, ev, this, this.config.light, {
        preview: (pct) => {
          const label = sr.querySelector('#lpct');
          if (label) label.innerHTML = pct + '<small>%</small>';
        },
        finish: (pct) => {
          this._releaseLight = setTimeout(() => {
            this.draggingLight = false;
            this.redraw();
          }, pct == null ? 0 : 700);
        },
      });
    });
    this._bindDial();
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
    if (this._hass && this.config && this.config.page !== 'music' && this._minute !== Math.floor(Date.now() / 60000)) {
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
    if (this.config.page === 'music') this._tickMusic();
    else if (Date.now() - this._histAt > 9e5) this._loadHist();
  }

  _tickMusic() {
    tickPlayers(this.shadowRoot, this._hass);
    tickPlex(this.shadowRoot, this._hass, this.config.plex);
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
    const model = this.pageModel;
    if (!model) return;
    if ('art' in model) {
      const c = this.config;
      const plex = activePlex(this._hass, c.plex, c.tv);
      const showPlex = !!plex && this.source !== 'music';
      const player = showPlex ? plexHtml(this._hass, plex) : playerHtml(this._hass, c.player, { page: true, power: true });
      this.shadowRoot.innerHTML = musicHtml(model, CSS, player, c.name, !!plex, showPlex);
    } else this.shadowRoot.innerHTML = homeHtml(model, this.config, CSS);
    this._bind();
    this._tick();
  }
}

defineCard('living-room-panel-card', LivingRoomPanelCard, { name: 'Living room wall panel', description: 'Touch panel UI for the living room (home + music pages)' });
