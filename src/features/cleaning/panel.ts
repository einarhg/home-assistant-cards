// vacuum-panel-card: a robot vacuum's page. On a dashboard `vacuum` says which robot, by its device ID; `only` shows one
// of its cards, for the popups in Chores on the Home Map.
//
//   view.ts     the page as HTML
//   styles.ts   the page's CSS
//   panel.ts    this file: the card element, and what each button does
//
// What a robot can do and says comes from its device module: src/devices/vacuum/.

import { attrOf, openMoreInfo } from '../../core/ha.ts';
import type { HassServices, HassStates } from '../../core/ha.ts';
import { Pending } from '../../core/pending.ts';
import { esc } from '../../core/text.ts';
import { VacuumControl, canDo, moduleOf, readVacuum } from '../../devices/vacuum/index.ts';
import type { Vacuum, VacuumCommand } from '../../devices/vacuum/index.ts';
import { devicesOf } from '../../home/home.ts';
import { BaseCard, defineCard } from '../../ui/base-card.ts';
import { ConfirmTap } from '../../ui/confirm-tap.ts';
import { skyPhase } from '../../ui/sky.ts';
import { styles } from './styles.ts';
import * as view from './view.ts';

interface VacuumHass extends HassStates, HassServices {
  hassUrl?(path: string): string;
}
interface Options { vacuum?: string; only?: 'settings' | 'dock' | 'parts' }

class VacuumPanel extends BaseCard<Options, VacuumHass> {
  private pending = new Pending(); // options and switches just picked, until HA confirms them
  private confirm = new ConfirmTap(() => this.redraw()); // Reset on a maintenance part needs two taps
  private control = new VacuumControl(this);
  private vacuums: Vacuum[] = [];
  private vacuum: Vacuum | undefined;
  private mapSrc: string | undefined;
  private pendingMap: HTMLImageElement | undefined;
  private zoomed: HTMLElement | undefined;
  private model?: ReturnType<VacuumPanel['readModel']>;

  protected override get defaults() { return {}; }
  static override styles = styles;

  override reset() {
    this.vacuums = devicesOf(this.home, 'vacuum');
    this.vacuum = this.vacuums.find(({ id }) => id === this.config.vacuum) ?? this.vacuums[0];
    this.pending = new Pending();
    this.confirm.clear();
  }

  override getCardSize() {
    return 12;
  }

  private readModel(hass: VacuumHass | undefined, vacuum: Vacuum) {
    this.pending.settle(hass);
    const module = moduleOf(vacuum);
    const can = (command: VacuumCommand) => canDo(hass, vacuum, command);
    return {
      robot: readVacuum(hass, vacuum),
      can: { pause: can({ do: 'pause' }), home: can({ do: 'home' }), locate: can({ do: 'locate' }) },
      choices: module.choices(hass, vacuum).map((choice) => ({ choice, shown: this.pending.get(choice.id) ?? choice.value })),
      switches: module.switches(hass, vacuum).map((item) => ({ ...item, on: (this.pending.get(item.id) ?? (item.on ? 'on' : 'off')) === 'on' })),
      parts: module.parts(hass, vacuum),
      name: String(attrOf(hass, vacuum.entity, 'friendly_name') ?? ''),
      armed: this.confirm.armed, busy: this.control.busy(vacuum),
      phase: skyPhase(attrOf(hass, this.home.sun, 'elevation')),
    } as const;
  }

  override signature(hass: VacuumHass | undefined) {
    if (!this.vacuum) return '';
    this.model = this.readModel(hass, this.vacuum);
    return JSON.stringify([this.vacuum.id, this.model]);
  }

  override render() {
    this.pendingMap = undefined;
    const { vacuum, hass } = this;
    if (!vacuum) return '<div class="card">This home has no robot vacuum in its settings</div>';
    const { robot, can, choices, switches, parts, phase, busy, name } = this.model ?? this.readModel(hass, vacuum);
    const { only } = this.config;
    const module = moduleOf(vacuum);
    this.mapSrc = this.mapUrl();
    return view.page({
      vacuum, vacuums: this.vacuums, only, robot, can, phase, units: this.home.units,
      model: name === vacuum.name ? '' : name.replace(/ (?:robot|vacuum) cleaner$/i, ''),
      status: busy || robot.text,
      mapUrl: vacuum.entities?.picture ? this.mapSrc : undefined,
      jobs: module.jobs(hass, vacuum), dockJobs: module.dockJobs(hass, vacuum),
      chips: view.chips(robot, switches.some((item) => item.quiet && item.on)),
      // Chores has the way to clean beside the map
      settings: choices.filter(({ choice }) => !(only && choice.how)).map(({ choice, shown }) => view.settingRow(choice, shown)).join(''),
      switches: view.toggleButtons(switches),
      parts: parts.map((part) => view.partRow(part, this.confirm.isArmed(part.id))).join(''),
    });
  }

  override afterRender() {
    const img = this.shadowRoot.querySelector<HTMLImageElement>('.map img');
    if (img)
      img.addEventListener('error', () => {
        if (img.parentElement) img.parentElement.innerHTML = view.NO_MAP;
      });
    if (this.zoomed) this.zoom(); // the redraw took the open map away
  }

  /** A new map picture doesn't redraw the page: it is loaded first, then swapped in without a flicker. */
  override quietUpdate() {
    const url = this.mapUrl();
    if (url === this.mapSrc) {
      this.pendingMap = undefined;
      return;
    }
    if (!url) {
      this.pendingMap = undefined;
      this.mapSrc = '';
      const map = this.shadowRoot.querySelector('.map');
      if (map) map.innerHTML = view.NO_MAP;
      this.closeZoom();
      return;
    }
    if (this.pendingMap?.getAttribute('src') === url) return;
    const img = this.shadowRoot.querySelector<HTMLImageElement>('.map img');
    if (!img) {
      this.redraw();
      return;
    }
    const next = this.pendingMap = new Image();
    next.onload = () => {
      if (this.pendingMap !== next) return;
      this.pendingMap = undefined;
      img.src = url;
      this.mapSrc = url;
      if (this.zoomed) this.zoom();
    };
    next.onerror = () => {
      if (this.pendingMap === next) this.pendingMap = undefined;
    };
    next.src = url;
  }

  override stop() {
    this.pendingMap = undefined;
    this.closeZoom();
  }

  override onAction(d: DOMStringMap) {
    const { vacuum, control, pending } = this;
    if (!vacuum) return;
    const run = (command: VacuumCommand) => control.run(vacuum, command);
    switch (d.a) {
      case 'robot':
        this.vacuum = this.vacuums.find(({ id }) => id === d.e) ?? vacuum;
        this.confirm.clear();
        this.redraw();
        break;
      case 'go': void run({ do: 'start' }); break;
      case 'home':
      case 'pause':
      case 'resume': void run({ do: d.a }); break;
      case 'kind':
        if (d.e) void run({ do: 'job', id: d.e });
        break;
      case 'locate': void this.report(run({ do: 'locate' }), 'Robot is saying hello'); break;
      case 'press': // dock jobs
        if (d.e) void this.report(run({ do: 'dock', id: d.e }), (d.n || 'Done') + ' ✓');
        break;
      case 'opt':
        if (!d.e || d.v == null) break;
        pending.set(d.e, d.v);
        void pending.track(this, d.e, run({ do: 'choose', id: d.e, value: d.v }));
        this.redraw();
        break;
      case 'tog': {
        const item = this.model?.switches.find(({ id }) => id === d.e);
        if (!item) break;
        pending.set(item.id, item.on ? 'off' : 'on');
        void pending.track(this, item.id, run({ do: 'switch', id: item.id, on: !item.on }));
        this.redraw();
        break;
      }
      case 'reset':
        if (!d.e) break;
        if (this.confirm.tap(d.e)) void this.report(run({ do: 'reset', id: d.e }), (d.n || 'Part') + ' reset requested');
        this.redraw();
        break;
      case 'zoom':
        this.zoom();
        break;
      case 'info': openMoreInfo(this, vacuum.entity); break;
      default:
    }
  }

  private mapUrl() {
    const hass = this.hass;
    const pic = attrOf(hass, this.vacuum?.entities?.picture, 'entity_picture');
    if (typeof pic !== 'string' || !pic) return '';
    return hass?.hassUrl && pic.charAt(0) === '/' ? hass.hassUrl(pic) : pic;
  }

  /** Full-screen map, open until a tap anywhere closes it. Called again to show the latest picture. */
  private zoom() {
    const url = this.mapSrc;
    if (!url) return this.closeZoom();
    if (!this.zoomed) {
      this.zoomed = document.createElement('div');
      this.zoomed.className = 'zoom';
      this.zoomed.innerHTML = `<img src="${esc(url)}" alt="Map">`;
      this.zoomed.addEventListener('click', () => this.closeZoom());
    }
    const img = this.zoomed.querySelector('img')!;
    if (img.getAttribute('src') !== url) img.src = url;
    if (!this.zoomed.isConnected) this.shadowRoot.append(this.zoomed);
  }

  private closeZoom() {
    this.zoomed?.remove();
    this.zoomed = undefined;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'vacuum-panel-card': VacuumPanel;
  }
}

defineCard('vacuum-panel-card', VacuumPanel, { name: 'Vacuum panel', description: 'A robot vacuum with its map, settings, dock and upkeep' });
