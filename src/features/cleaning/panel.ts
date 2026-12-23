// vacuum-panel-card: the robot vacuum page (dashboard "vacuum-map"), in the Living Room panel style.
//
//   view.ts     the page as HTML
//   styles.ts   the page's CSS
//   index.ts    this file: the card element, and what each button does
//
// The robot's entities, state and drawing are shared: src/shared/robot.ts.

import { BaseCard, defineCard } from '../../ui/base-card.ts';
import { ConfirmTap } from '../../ui/confirm-tap.ts';
import { attrOf, openMoreInfo, stateOf } from '../../core/ha.ts';
import type { HassServices, HassStates } from '../../core/ha.ts';
import { Pending } from '../../core/pending.ts';
import { ROBOT, cleanMode, readPart, readRobot } from '../../devices/vacuum/robot.ts';
import type { VacuumConfig } from '../../devices/vacuum/robot.ts';
import { skyPhase } from '../../ui/sky.ts';
import { esc } from '../../core/text.ts';
import { VacuumControl } from '../../devices/vacuum/vacuum.ts';
import { styles } from './styles.ts';
import * as view from './view.ts';

interface VacuumHass extends HassStates, HassServices {
  hassUrl?(path: string): string;
}

class VacuumPanel extends BaseCard<VacuumConfig, VacuumHass> {
  pending: Pending;
  confirm: ConfirmTap;
  _mapSrc: string | undefined;
  private pendingMap: HTMLImageElement | undefined;
  private zoomed: HTMLElement | undefined;

  vacuumControl = new VacuumControl(this);

  protected override get defaults() { return VacuumPanel.defaults; }
  static defaults = ROBOT;
  static override styles = styles;

  constructor() {
    super();
    this.pending = new Pending(); // options and switches just picked, until HA confirms them
    this.confirm = new ConfirmTap(() => this.redraw()); // Reset on a maintenance part needs two taps
  }

  override getCardSize() {
    return 12;
  }

  private model?: ReturnType<VacuumPanel['readModel']>;

  private readModel(hass: VacuumHass | undefined) {
    const c = this.config;
    this.pending.settle(hass);
    return {
      robot: readRobot(hass, c),
      settings: c.settings.map(({ entity }) => attrOf(hass, entity, 'options')),
      parts: c.parts.map(part => readPart(hass, part)),
      values: [...c.settings, ...c.toggles].map(({ entity }) => this.pending.value(hass, entity)),
      armed: this.confirm.armed, busy: this.vacuumControl.busy,
      phase: skyPhase(attrOf(hass, c.sun, 'elevation')),
    } as const;
  }

  override signature(hass: VacuumHass | undefined) {
    this.model = this.readModel(hass);
    return JSON.stringify(this.model);
  }

  override render() {
    this.pendingMap = undefined;
    if (!this.config.vacuum) return '<div>No vacuum configured</div>';
    const hass = this.hass;
    const c = this.config;
    const { robot, parts, phase, settings } = this.model ?? this.readModel(hass);
    const shown = (id: string) => this.pending.value(hass, id);
    const dnd = c.toggles.find((t) => /no_disturb/.test(t.entity));
    this._mapSrc = this._mapUrl();
    return view.page({
      config: c,
      robot,
      status: this.vacuumControl.busy || robot.statusText,
      phase,
      mapUrl: this._mapSrc,
      chips: view.chips(robot, !!dnd && shown(dnd.entity) === 'on'),
      settings: c.settings.map((setting, i) => {
        if (c.only && setting === cleanMode(c)) return ''; // Chores has it beside the map
        const raw = settings[i];
        const options = Array.isArray(raw) ? raw.filter((value: unknown): value is string => typeof value === 'string') : [];
        return view.settingRow(setting, options, shown(setting.entity));
      }).join(''),
      toggles: view.toggleButtons(c.toggles, (id) => shown(id) === 'on'),
      parts: parts.map((p) => view.partRow(p, !!p.reset && this.confirm.isArmed(p.reset))).join(''),
    });
  }

  override afterRender() {
    const img = this.shadowRoot.querySelector<HTMLImageElement>('.map img');
    if (img)
      img.addEventListener('error', () => {
        if (img.parentElement) img.parentElement.innerHTML = view.NO_MAP;
      });
    if (this.zoomed) this._zoom(); // the redraw took the open map away
  }

  /** A new map picture doesn't redraw the page: it is loaded first, then swapped in without a flicker. */
  override quietUpdate() {
    const url = this._mapUrl();
    if (url === this._mapSrc) {
      this.pendingMap = undefined;
      return;
    }
    if (!url) {
      this.pendingMap = undefined;
      this._mapSrc = '';
      const map = this.shadowRoot.querySelector('.map');
      if (map) map.innerHTML = view.NO_MAP;
      this._closeZoom();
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
      this._mapSrc = url;
      if (this.zoomed) this._zoom();
    };
    next.onerror = () => {
      if (this.pendingMap === next) this.pendingMap = undefined;
    };
    next.src = url;
  }

  disconnectedCallback() {
    this.pendingMap = undefined;
    this._closeZoom();
  }

  connectedCallback() {
    if (this.hass && this.config.vacuum) this.quietUpdate();
  }

  override onAction(d: DOMStringMap) {
    const c = this.config;
    const vacuum = c.vacuum;
    switch (d.a) {
      case 'go':
      case 'home':
      case 'pause':
      case 'resume':
        this.vacuumControl.run(d.a);
        break;
      case 'kind':
        this.vacuumControl.run('go', { button: d.e });
        break;
      case 'locate':
        this.report(this.call('button', 'press', { entity_id: c.locate }), 'Robot is saying hello');
        break;
      case 'press': // dock jobs
        this.report(this.call('button', 'press', { entity_id: d.e }), (d.n || 'Done') + ' ✓');
        break;
      case 'opt':
        if (!d.e || d.v == null) break;
        this.pending.set(d.e, d.v);
        this.pending.track(this, d.e, this.call('select', 'select_option', { entity_id: d.e, option: d.v }));
        this.redraw();
        break;
      case 'tog': {
        if (!d.e) break;
        const on = stateOf(this.hass, d.e) === 'on';
        this.pending.set(d.e, on ? 'off' : 'on');
        this.pending.track(this, d.e, this.call('switch', on ? 'turn_off' : 'turn_on', { entity_id: d.e }));
        this.redraw();
        break;
      }
      case 'reset':
        if (!d.e) break;
        if (this.confirm.tap(d.e)) {
          this.report(this._resetPart(d.e), (d.n || 'Part') + ' reset requested');
        }
        this.redraw();
        break;
      case 'zoom':
        this._zoom();
        break;
      case 'info': {
        const id = d.e || vacuum;
        if (id) openMoreInfo(this, id);
        break;
      }
      default:
    }
  }

  /** `reset` is a button entity or "miot:<siid>:<aiid>" (a MIoT action on the vacuum). */
  _resetPart(reset: string) {
    if (/^miot:/.test(reset)) {
      const [, siid, aiid] = reset.split(':');
      if (!siid || !aiid) return Promise.resolve(false);
      return this.call('xiaomi_miot', 'call_action', { entity_id: this.config.vacuum, siid: +siid, aiid: +aiid, params: [] });
    } else return this.call('button', 'press', { entity_id: reset });
  }

  _mapUrl() {
    const hass = this.hass;
    const pic = attrOf(hass, this.config.map, 'entity_picture');
    if (typeof pic !== 'string' || !pic) return '';
    return hass?.hassUrl && pic.charAt(0) === '/' ? hass.hassUrl(pic) : pic;
  }

  /** Full-screen map, open until a tap anywhere closes it. Called again to show the latest picture. */
  _zoom() {
    const url = this._mapSrc;
    if (!url) return this._closeZoom();
    if (!this.zoomed) {
      this.zoomed = document.createElement('div');
      this.zoomed.className = 'zoom';
      this.zoomed.innerHTML = `<img src="${esc(url)}" alt="Map">`;
      this.zoomed.addEventListener('click', () => this._closeZoom());
    }
    const img = this.zoomed.querySelector('img')!;
    if (img.getAttribute('src') !== url) img.src = url;
    if (!this.zoomed.isConnected) this.shadowRoot.append(this.zoomed);
  }

  _closeZoom() {
    this.zoomed?.remove();
    this.zoomed = undefined;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'vacuum-panel-card': VacuumPanel;
  }
}

defineCard('vacuum-panel-card', VacuumPanel, { name: 'Vacuum panel', description: 'Robot vacuum page in the Living Room panel style' });
