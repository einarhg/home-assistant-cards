// overview-panel-card: the System Overview page (dashboard system-overview), in the Living Room
// panel style. Each section (climate, rooms, laundry, …) redraws on its own when its data
// changes, so a dial being dragged or an open list isn't reset by unrelated updates.
//
//   view.ts      HTML of each section
//   sections.ts  section rendering and interaction locks
//   model.ts     lights on, home health
//   styles.ts    the page's CSS
//   config.ts    default entities
//   index.ts     this file: the card element, its sections, and what each control does
//
// It uses SectionCard for clicks on data-a controls, service calls and the toast, but draws
// section by section instead of redrawing the whole card.

import { SectionCard, defineCard } from '../../shared/base-card.ts';
import './health-card.ts';
import { ThermostatTargets, dragDial } from '../../shared/dial.ts';
import { attrOf, lockAction, stateOf, navigate, openMoreInfo } from '../../shared/ha.ts';
import type { HassServices } from '../../shared/ha.ts';
import { bindPlayer, openLibrary, tickPlayers } from '../../shared/music.ts';
import type { PlayerHass } from '../../shared/music/model.ts';
import { skyGradient, skyPhase } from '../../shared/sky.ts';
import { esc } from '../../shared/text.ts';
import { VacuumControl } from '../../shared/vacuum.ts';
import { DEFAULTS } from './config.ts';
import type { OverviewConfig } from './config.ts';

import { PAGE } from './layout.ts';
import { sections } from './sections.ts';
import { Laundry } from '../../shared/laundry/controller.ts';
import { HistoryRequest } from '../../shared/history.ts';
import type { HassWebSocket, HistoryResult } from '../../shared/history.ts';
import { ForecastFeed } from '../../shared/weather.ts';
import type { ForecastHass } from '../../shared/weather.ts';

interface OverviewHass extends PlayerHass, HassServices, HassWebSocket, ForecastHass {
  locale?: { language?: string };
}
type OverviewOverrides = Omit<Partial<OverviewConfig>, 'washer'> & { washer?: OverviewConfig['washer'] | Partial<OverviewConfig['washer']> };

export class OverviewPanel extends SectionCard<OverviewConfig, OverviewHass> {
  vacuumControl = new VacuumControl(this);

  sigs: Record<string, string | null | undefined>;
  targets: ThermostatTargets;
  laundry: Laundry;
  feed: ForecastFeed;
  history: HistoryRequest;
  built: boolean;
  library: ReturnType<typeof openLibrary> | null | undefined;
  _clockTimer: ReturnType<typeof setInterval> | undefined;
  _historyTimer: ReturnType<typeof setInterval> | undefined;
  _musicTimer: ReturnType<typeof setInterval> | undefined;
  _historyLoaded: boolean | undefined;
  tempHistory: HistoryResult | null | undefined;
  volumeDragging: boolean | undefined;
  dragging: boolean | undefined;
  phase: ReturnType<typeof skyPhase> | undefined;

  constructor() {
    super();
    this.sigs = {}; // each section's signature when last drawn
    this.targets = new ThermostatTargets(this);
    this.laundry = new Laundry(this);
    this.feed = new ForecastFeed(['daily'], () => this.refresh());
    this.history = new HistoryRequest();
    this.built = false;
  }

  protected override get defaults() { return OverviewPanel.defaults; }
  static defaults = DEFAULTS;

  override setConfig(config?: OverviewOverrides | null) {
    this.sigs = {};
    this.library?.close();
    this.targets.cancel();
    this._resetData();
    super.setConfig({ ...config, washer: { ...DEFAULTS.washer, ...config?.washer } });
  }

  override getCardSize() {
    return 20;
  }

  override update(hass: OverviewHass | undefined) {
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
    this.targets.flush();
    this._resetData();
    this.library?.close();
  }

  _resetData() {
    this.dragging = false;
    this.sigs.climate = null;
    this.feed.close();
    this.history.cancel();
    this._historyLoaded = false;
    this.tempHistory = null;
    this.laundry.reset();
  }

  _subscribe() {
    if (!this.isConnected) return;
    this.feed.connect(this.hass, this.config.weather);
    if (!this._historyLoaded && this.hass?.callWS) this._loadHistory();
  }

  _loadHistory() {
    if (!this.hass?.callWS || !this.config.history.length || !this.config.features.history) return;
    this._historyLoaded = true;
    this.history.load(this.hass, this.config.history.map((h) => h.entity), 864e5, (history) => {
      this.tempHistory = history;
      this.refresh();
    });
  }

  /** The page with empty sections, and the listeners for lists, the volume slider and the dials. */
  _build() {
    const root = this.shadowRoot;
    root.innerHTML = PAGE;
    root.addEventListener('pointerdown', (ev) => {
      if (ev instanceof PointerEvent && ev.target instanceof SVGElement && ev.target.classList.contains('hit')) {
        this._dragDial(ev, ev.target);
      }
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
    const hass = this._hass;
    const c = this.config;
    if (!hass || !c) return;
    if (!this.built) this._build();
    const root = this.shadowRoot;
    const phase = skyPhase(attrOf(hass, c.sun, 'elevation'));
    if (phase !== this.phase) {
      this.phase = phase;
      const background = root.querySelector<HTMLElement>('.bg');
      if (background) background.style.background = skyGradient(phase);
    }
    for (const [name, section] of Object.entries(sections)) {
      if (section.paused?.(this)) continue;
      const el = root.getElementById('s-' + name);
      if (!el) continue;
      const enabled = c.features[name] !== false && (name !== 'actions' || c.actions.length);
      if (!enabled) {
        el.hidden = true;
        el.style.display = 'none';
        el.replaceChildren();
        continue;
      }
      if (el.hidden) {
        el.hidden = false;
        el.style.removeProperty('display');
      }
      try {
        const key = section.key?.(this);
        if (section.key && key === this.sigs[name]) continue;
        const html = section.draw(this);
        if (!section.key && html === this.sigs[name]) continue;
        el.innerHTML = html;
        this.sigs[name] = section.key ? key : html;
      } catch (e) {
        delete this.sigs[name];
        el.innerHTML = `<div class="msg">Error: ${esc(e instanceof Error ? e.message : undefined)}</div>`;
        console.error(e);
      }
      el.querySelectorAll('img').forEach((img) =>
        img.addEventListener('error', () => {
          if (img.parentNode) img.parentNode.removeChild(img);
        }),
      );
    }
  }

  override onAction(d: DOMStringMap) {
    const c = this.config;
    if (d.a !== 'wabort') this.laundry.disarm();
    switch (d.a) {
      case 'info':
        if (d.e) openMoreInfo(this, d.e);
        break;
      case 'light':
        this.call('light', 'toggle', { entity_id: d.e });
        break;
      case 'lock':
        if (lockAction(stateOf(this.hass, c.lock)) !== 'lock') return;
        this.report(this.call('lock', 'lock', { entity_id: c.lock }), 'Locking…');
        break;
      case 'unlock':
        if (lockAction(stateOf(this.hass, c.lock)) !== 'unlock') return;
        this.report(this.call('lock', 'unlock', { entity_id: c.lock }), 'Unlocking…');
        break;
      case 'script':
        this.report(this.call('script', 'turn_on', { entity_id: d.e }), (d.n || 'Done') + ' ✓');
        break;
      case 'tstep':
        if (d.e) this.targets.step(d.e, Number(d.d));
        break;
      case 'vgo':
        this.vacuumControl.toggle();
        break;
      case 'nav':
        if (d.p) navigate(d.p);
        break;
      case 'guest':
        this.report(this.call('input_boolean', 'toggle', { entity_id: c.guest }), 'Guest mode switched');
        break;
      case 'cover': // data-s is the cover service
        if (d.s) this.call('cover', d.s, { entity_id: d.e });
        break;
      default:
        this.laundry.action(d);
    }
  }

  /** Dragging a dial's ring moves its target dot; letting go sets the target. */
  _dragDial(ev: PointerEvent, ring: SVGElement) {
    if (!ring.dataset.e) return;
    dragDial(ev, ring, this.targets, ring.dataset.e, {
      dot: ring.ownerSVGElement?.querySelector('.mk') ?? null,
      lock: (active) => {
        this.dragging = active;
        if (!active) this.sigs.climate = null;
      },
    });
  }
}

defineCard('overview-panel-card', OverviewPanel, { name: 'Overview panel', description: 'System Overview in the Living Room panel style' });
