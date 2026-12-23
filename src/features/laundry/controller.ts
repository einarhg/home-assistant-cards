// What an appliance's section does: its buttons, and choices that the machine only offers after a while.

import type { HassStates, ServiceData } from '../../core/ha.ts';
import { Pending } from '../../core/pending.ts';
import { moduleOf } from '../../devices/appliance/index.ts';
import type { Appliance, ApplianceCommand } from '../../devices/appliance/index.ts';
import { ConfirmTap } from '../../ui/confirm-tap.ts';
import { laundrySection } from './view.ts';

interface LaundryHost {
  shadowRoot: ShadowRoot;
  hass?: HassStates | undefined;
  redraw(): void;
  toast(text: string): void;
  report(request: PromiseLike<boolean>, message: string): Promise<void>;
  call(domain: string, service: string, data: ServiceData): PromiseLike<boolean>;
}

/** One per appliance and host. The host owns placement, service calls and redraws. */
export class Laundry {
  private host: LaundryHost;
  private appliance: Appliance;
  private confirm = new ConfirmTap(() => this.host.redraw());
  private options = new Pending();
  /** A value that the machine doesn't offer yet. */
  private wanted: { id: string; value: string; until: number } | null = null;
  private loading = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(host: LaundryHost, appliance: Appliance) {
    this.host = host;
    this.appliance = appliance;
    host.shadowRoot.addEventListener('change', this.onChange);
  }

  /** The host no longer shows this appliance. */
  stop() {
    this.host.shadowRoot.removeEventListener('change', this.onChange);
    this.confirm.clear();
    clearTimeout(this.timer);
  }

  private send(command: ApplianceCommand) {
    const call = moduleOf(this.appliance).call(this.host.hass, this.appliance, command);
    return call ? this.host.call(...call) : Promise.resolve(false);
  }

  /** The program's own list comes first. */
  private get programId() {
    return moduleOf(this.appliance).choices(this.host.hass, this.appliance)[0]?.id;
  }

  render() {
    const { host: { hass }, options, programId } = this;
    this.retry();
    options.settle(hass);
    return laundrySection(hass, this.appliance, {
      shown: (id) => options.value(hass, id),
      program: programId && options.get(programId),
      loading: this.loading,
      stopArmed: this.confirm.isArmed('stop'),
    });
  }

  /** A tap on one of this appliance's buttons; anything else only disarms Stop. */
  action(d: DOMStringMap) {
    if (d.a !== 'wstop' || d.w !== this.appliance.id) this.disarm();
    if (d.w !== this.appliance.id) return;
    switch (d.a) {
      case 'emptied':
        void this.host.report(this.host.call('input_boolean', 'turn_off', { entity_id: this.appliance.waiting }), 'Marked as emptied');
        break;
      case 'wpower': void this.send({ do: 'power' }); break;
      case 'wstart': void this.send({ do: 'start' }); break;
      case 'wpause': void this.send({ do: 'pause' }); break;
      case 'wstop': {
        const confirmed = this.confirm.tap('stop');
        this.host.redraw();
        if (confirmed) void this.send({ do: 'stop' });
        break;
      }
      default:
    }
  }

  /** Another control was used: a first tap on Stop no longer counts. */
  disarm() {
    if (!this.confirm.armed) return;
    this.confirm.clear();
    this.host.redraw();
  }

  private onChange = (ev: Event) => {
    const el = ev.target;
    if (!(el instanceof HTMLSelectElement) || !el.dataset.sel || el.dataset.w !== this.appliance.id) return;
    const id = el.dataset.sel;
    el.blur();
    if (this.wanted && (id === this.wanted.id || id === this.programId)) {
      this.options.drop(this.wanted.id);
      this.wanted = null;
    }
    if (moduleOf(this.appliance).accepts(this.host.hass, this.appliance, id, el.value)) this.choose(id, el.value);
    else {
      // The machine's lists are out of date: refresh them, and choose once it offers the value (retry), within 25 s.
      this.options.set(id, el.value, 25e3);
      this.wanted = { id, value: el.value, until: Date.now() + 25e3 };
      this.host.toast('Refreshing the machine’s settings…');
      void this.send({ do: 'refresh' });
      this.host.redraw();
    }
    this.disarm();
  };

  private choose(id: string, value: string) {
    this.options.set(id, value);
    void this.options.track(this.host, id, this.send({ do: 'choose', id, value }));
    if (id !== this.programId) return;
    // The machine loads a new program's settings a moment later, so say so meanwhile.
    clearTimeout(this.timer);
    this.loading = true;
    this.timer = setTimeout(() => {
      this.loading = false;
      this.host.redraw();
    }, 3e3);
    this.host.redraw();
  }

  private retry() {
    const { wanted, host: { hass } } = this;
    if (!wanted || !hass) return;
    if (Date.now() > wanted.until) {
      this.wanted = null;
      this.options.drop(wanted.id);
      this.host.toast('The machine did not accept that setting');
    } else if (moduleOf(this.appliance).accepts(hass, this.appliance, wanted.id, wanted.value)) {
      this.wanted = null;
      this.choose(wanted.id, wanted.value);
    }
  }
}
