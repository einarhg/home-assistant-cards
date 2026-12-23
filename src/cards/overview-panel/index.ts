// overview-panel-card: the home on one page, in the Living Room panel style. Each section (climate, rooms, laundry, …)
// redraws on its own when its data changes, so a dial being dragged or an open list isn't reset by unrelated updates.
//
//   view.ts      HTML of each section
//   sections.ts  which sections there are, and their interaction locks
//   layout.ts    where they are on the page
//   model.ts     counts for Home health
//   styles.ts    the page's CSS
//   index.ts     this file: the card element, and what each control does

import { attrOf, canLock, stateOf, navigate, openMoreInfo } from '../../core/ha.ts';
import type { HassServices } from '../../core/ha.ts';
import { HistoryRequest } from '../../core/history.ts';
import type { HassWebSocket, HistoryResult } from '../../core/history.ts';
import { esc } from '../../core/text.ts';
import { ThermostatTargets } from '../../devices/climate/thermostat.ts';
import { switchLights } from '../../devices/light/lights.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import { VacuumControl } from '../../devices/vacuum/index.ts';
import { dragDial } from '../../features/climate/dial.ts';
import '../../features/health/health-card.ts';
import { runAction } from '../../features/actions/actions.ts';
import { Laundry } from '../../features/laundry/controller.ts';
import { LibraryHost, bindPlayer, tickPlayers } from '../../features/music/music.ts';
import { ForecastFeed } from '../../devices/weather.ts';
import type { ForecastHass } from '../../devices/weather.ts';
import { devicesOf } from '../../home/home.ts';
import { SectionCard, defineCard } from '../../ui/base-card.ts';
import { ConfirmTap } from '../../ui/confirm-tap.ts';
import { skyGradient, skyPhase } from '../../ui/sky.ts';
import { PAGE } from './layout.ts';
import { isShown, sections } from './sections.ts';

interface OverviewHass extends PlayerHass, HassServices, HassWebSocket, ForecastHass {
  locale?: { language?: string };
}

export class OverviewPanel extends SectionCard<object, OverviewHass> {
  vacuumControl = new VacuumControl(this);
  targets = new ThermostatTargets(this);
  confirm = new ConfirmTap(() => this.refresh());
  laundries: Laundry[] = [];
  feed = new ForecastFeed(['daily'], () => this.refresh());
  private history = new HistoryRequest();
  private library = new LibraryHost(this);
  private sigs: Record<string, string | null | undefined> = {}; // each section's signature when last drawn
  private built = false;
  private wired = false;
  private timers: ReturnType<typeof setInterval>[] = [];
  private historyLoaded = false;
  tempHistory: HistoryResult | null = null;
  volumeDragging = false;
  dragging = false;
  private phase: ReturnType<typeof skyPhase> | undefined;

  protected override get defaults() { return {}; }

  override reset() {
    this.sigs = {};
    this.built = false;
    this.phase = undefined;
    this.laundries.forEach((laundry) => laundry.stop());
    this.laundries = devicesOf(this.home, 'appliance').map((appliance) => new Laundry(this, appliance));
  }

  override getCardSize() {
    return 20;
  }

  override update() {
    this.subscribe();
    this.refresh();
    this.library.update();
  }

  override start() {
    this.timers = [
      setInterval(() => { if (this._hass) this.refresh(); }, 2e4),
      setInterval(() => this.loadHistory(), 6e5),
      setInterval(() => tickPlayers(this.shadowRoot, this._hass), 1e3),
    ];
    if (this._hass) this.update();
  }

  override stop(leaving: boolean) {
    this.timers.forEach(clearInterval);
    if (leaving) this.targets.flush();
    else this.targets.cancel();
    this.dragging = false;
    this.sigs.climate = null;
    this.feed.close();
    this.history.cancel();
    this.historyLoaded = false;
    this.tempHistory = null;
    this.confirm.clear();
    this.library.close();
  }

  private subscribe() {
    if (!this.isConnected) return;
    this.feed.connect(this.hass, this.home.weather);
    if (!this.historyLoaded && this.hass?.callWS) this.loadHistory();
  }

  private loadHistory() {
    if (!this.hass?.callWS || !isShown(this.home, 'history')) return;
    this.historyLoaded = true;
    void this.history.load(this.hass, this.home.chart.map((h) => h.entity), 864e5, (history) => {
      this.tempHistory = history;
      this.refresh();
    });
  }

  /** The page with empty sections, and the listeners for lists, the volume slider and the dials. */
  private build() {
    const root = this.shadowRoot;
    root.innerHTML = PAGE;
    this.built = true;
    if (this.wired) return;
    this.wired = true;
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
      library: (id) => this.library.open(id),
    }));
  }

  /** Draws the sections whose data changed (all of them the first time). */
  refresh() {
    const hass = this._hass;
    if (!hass) return;
    if (!this.built) this.build();
    const root = this.shadowRoot;
    const phase = skyPhase(attrOf(hass, this.home.sun, 'elevation'));
    if (phase !== this.phase) {
      this.phase = phase;
      const background = root.querySelector<HTMLElement>('.bg');
      if (background) background.style.background = skyGradient(phase);
    }
    for (const [name, section] of Object.entries(sections)) {
      if (section.paused?.(this)) continue;
      const el = root.getElementById('s-' + name);
      if (!el) continue;
      if (!isShown(this.home, name)) {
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
    this.laundries.forEach((laundry) => laundry.action(d));
    if (d.a !== 'action' && this.confirm.armed) this.confirm.clear();
    switch (d.a) {
      case 'info':
        if (d.e) openMoreInfo(this, d.e);
        break;
      case 'light':
        if (d.e) void this.call(...switchLights('toggle', d.e));
        break;
      case 'lock':
        if (d.e && canLock(stateOf(this.hass, d.e))) void this.report(this.call('lock', 'lock', { entity_id: d.e }), 'Locking…');
        break;
      case 'action': {
        const action = this.home.actions.find(({ run }) => run === d.e);
        if (action) runAction(this, action, this.confirm);
        this.refresh();
        break;
      }
      case 'tstep':
        if (d.e) this.targets.step(d.e, Number(d.d));
        break;
      case 'vgo': {
        const vacuum = devicesOf(this.home, 'vacuum').find(({ id }) => id === d.v);
        if (vacuum) void this.vacuumControl.toggle(vacuum);
        break;
      }
      case 'nav':
        if (d.p) navigate(d.p);
        break;
      case 'guest':
        void this.report(this.call('input_boolean', 'toggle', { entity_id: this.home.guestMode }), 'Guest mode switched');
        break;
      case 'cover': // data-s is the cover service
        if (d.s) void this.call('cover', d.s, { entity_id: d.e });
        break;
      default:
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

defineCard('overview-panel-card', OverviewPanel, { name: 'Overview panel', description: 'The home on one page, in sections' });
