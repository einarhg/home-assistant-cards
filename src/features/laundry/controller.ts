import { ConfirmTap } from '../../ui/confirm-tap.ts';
import { Pending } from '../../core/pending.ts';
import { stateOf } from '../../core/ha.ts';
import type { HassStates, ServiceData } from '../../core/ha.ts';
import { WASHER_ENTRY } from '../../devices/appliance/washer.ts';
import type { LaundryConfig } from './config.ts';
import { laundrySection, optionsOf } from './view.ts';

interface LaundryHost {
  shadowRoot: ShadowRoot;
  config: LaundryConfig;
  hass?: HassStates | undefined;
  redraw(): void;
  toast(text: string): void;
  report(request: PromiseLike<boolean>, message: string): Promise<void>;
  call(domain: string, service: string, data: ServiceData): PromiseLike<boolean>;
}

// One instance per host. The host owns placement, service calls and redraws.
export class Laundry {
  host: LaundryHost;
  confirm: ConfirmTap;
  options: Pending;
  waitingPick: { id: string; v: string; until: number } | null | undefined;
  loading: boolean | undefined;
  _loadingTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(host: LaundryHost) {
    this.host = host;
    this.confirm = new ConfirmTap(() => this.refresh());
    this.options = new Pending();
    host.shadowRoot.addEventListener('change', (ev) => {
      const el = ev.target;
      if (!(el instanceof HTMLSelectElement) || !el.dataset.sel) return;
      if (this.waitingPick && (el.dataset.sel === this.waitingPick.id || el.dataset.sel === host.config.washer.program)) {
        this.options.drop(this.waitingPick.id);
        this.waitingPick = null;
      }
      if (!this._pickNotOffered(ev, el)) this._onChange(el);
      this.disarm();
    });
  }

  reset() {
    this.confirm.clear();
    this.waitingPick = null;
    this.loading = false;
    clearTimeout(this._loadingTimer);
    this.options = new Pending();
  }

  refresh() {
    this.host.redraw();
  }

  render() {
    const { hass, config: c } = this.host;
    this._retryPick();
    this.options.settle(hass);
    return laundrySection(hass, c.washer, {
      waiting: stateOf(hass, c.laundry) === 'on',
      shown: (id) => this.options.value(hass, id),
      pendingProgram: c.washer.program ? this.options.get(c.washer.program) : undefined,
      loading: this.loading,
      abortArmed: this.confirm.isArmed('abort'),
    });
  }

  action(d: DOMStringMap) {
    const c = this.host.config;
    if (d.a !== 'wabort') this.disarm();
    switch (d.a) {
      case 'emptied':
        this.host.report(this.host.call('input_boolean', 'turn_off', { entity_id: c.laundry }), 'Marked as emptied');
        break;
      case 'wpower':
        this.host.call('switch', 'toggle', { entity_id: c.washer.power_switch });
        break;
      case 'wbtn':
        this.host.call('button', 'press', { entity_id: d.e });
        break;
      case 'wabort': {
        const confirmed = this.confirm.tap('abort');
        this.refresh();
        if (confirmed) this.host.call('button', 'press', { entity_id: c.washer.abort });
        break;
      }
    }
  }

  /** Another control was used: a first tap on Abort no longer counts. */
  disarm() {
    if (!this.confirm.armed) return;
    this.confirm.clear();
    this.refresh();
  }

  /** A washer setting changed. */
  _onChange(el: HTMLSelectElement) {
    const c = this.host.config;
    if (el.dataset && el.dataset.sel) {
      try {
        el.blur();
      } catch (e) {
        /* nothing focused */
      }
      this.options.set(el.dataset.sel, el.value);
      this.options.track(this.host, el.dataset.sel, this.host.call('select', 'select_option', { entity_id: el.dataset.sel, option: el.value }));
    }
    // A new program: the washer loads its settings a moment later, so show "Updating…" meanwhile.
    if (el.dataset && c && c.washer && el.dataset.sel === c.washer.program) {
      clearTimeout(this._loadingTimer);
      this.loading = true;
      this._loadingTimer = setTimeout(() => {
        this.loading = false;
        this.refresh();
      }, 3e3);
      this.refresh();
    }
  }

  /**
   * The washer's temperature and spin lists freeze when its integration loads, so a value the new
   * program allows may not be offered yet. Then the washer is reloaded first, and the value is set
   * once it is offered (_retryPick), within 25 seconds.
   */
  _pickNotOffered(ev: Event, el: HTMLSelectElement) {
    const c = this.host.config;
    if (!(el && el.dataset && c && c.washer)) return;
    const id = el.dataset.sel;
    if (!id || (id !== c.washer.temp && id !== c.washer.spin)) return;
    if (optionsOf(this.host.hass, id).indexOf(el.value) > -1) return;
    ev.stopPropagation();
    try {
      el.blur();
    } catch (e) {
      /* nothing focused */
    }
    this.options.set(id, el.value, 25e3);
    this.waitingPick = { id, v: el.value, until: Date.now() + 25e3 };
    this.host.toast('Refreshing washer settings…');
    const entry_id = c.washer.entry_id || WASHER_ENTRY;
    if (entry_id) this.host.call('homeassistant', 'reload_config_entry', { entry_id });
    this.refresh();
    return true;
  }

  /** Sets a value picked in _pickNotOffered once the washer offers it, or gives up after 25 seconds. */
  _retryPick() {
    const p = this.waitingPick;
    const hass = this.host.hass;
    if (!p || !hass) return;
    if (Date.now() > p.until) {
      this.waitingPick = null;
      this.options.drop(p.id);
      this.host.toast('The washer did not accept that setting');
      return;
    }
    const s = hass.states?.[p.id];
    if (s && s.state !== 'unavailable' && optionsOf(hass, p.id).indexOf(p.v) > -1) {
      this.waitingPick = null;
      this.options.set(p.id, p.v);
      this.options.track(this.host, p.id, this.host.call('select', 'select_option', { entity_id: p.id, option: p.v }));
    }
  }

}
