// What an appliance's section does: its buttons, and choices that the machine only offers after a while.

import { Pending } from '../../core/pending.ts';
import { say } from '../../core/say.ts';
import { accepts, choicesOf, commandOf, markEmptied, offerOf } from '../../devices/appliance/index.ts';
import type { Appliance, ApplianceCommand, Press } from '../../devices/appliance/index.ts';
import { ConfirmTap } from '../../ui/confirm-tap.ts';
import type { CardHost } from '../../ui/host.ts';
import { laundrySection } from './view.ts';

const PRESS: Readonly<Record<string, Press | undefined>> = { wpower: 'power', wstart: 'start', wpause: 'pause', wstop: 'stop' };
type LaundryHost = Omit<CardHost, 'home' | 'isConnected'>;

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

  get id() { return this.appliance.id; }

  /** The host no longer shows this appliance. */
  stop() {
    this.host.shadowRoot.removeEventListener('change', this.onChange);
    this.confirm.clear();
    clearTimeout(this.timer);
  }

  private send(command: ApplianceCommand) {
    const call = commandOf(this.host.hass, this.appliance, command);
    return call ? this.host.call(...call) : Promise.resolve(false);
  }

  /** The program's own list comes first. */
  private get programId() {
    return choicesOf(this.host.hass, this.appliance)[0]?.id;
  }

  render() {
    const { host: { hass }, options, programId } = this;
    this.retry();
    options.settle(hass);
    for (const press of Object.values(PRESS)) this.confirm.settle(press!, offerOf(hass, this.appliance, press!)?.does ?? '');
    return laundrySection(hass, this.appliance, {
      shown: (id) => options.value(hass, id),
      program: programId && options.get(programId),
      loading: this.loading,
      armed: this.confirm.armed,
    });
  }

  /** A tap on one of this appliance's buttons; on anything else the one that waits for its second tap no longer does. */
  action(d: DOMStringMap) {
    const press = PRESS[d.a ?? ''], own = d.w === this.appliance.id;
    if (!own || !press || !this.confirm.isFor(press)) this.disarm();
    if (!own) return;
    if (d.a === 'emptied') void this.host.report(this.host.call(...markEmptied(this.appliance)), say('Marked as emptied'));
    else if (press) this.press(press, d.to);
  }

  /** It may do something else by now than when the button was drawn: `to` is what that one said. */
  private press(press: Press, to: string | undefined) {
    const offer = offerOf(this.host.hass, this.appliance, press);
    if (!offer || offer.away || to !== offer.to) return;
    const sure = this.confirm.go(press, offer.does, offer.twice);
    if (offer.twice || !sure) this.host.redraw();
    if (sure) void this.host.call(...offer.call);
  }

  /** Another control was used: a first tap no longer counts. */
  disarm() {
    if (!this.confirm.armed) return;
    this.confirm.clear();
    this.host.redraw();
  }

  private onChange = (ev: Event) => {
    const el = ev.target;
    if (!(el instanceof HTMLSelectElement) || !el.dataset.sel || el.dataset.w !== this.appliance.id) return;
    const id = el.dataset.sel;
    if (this.wanted && (id === this.wanted.id || id === this.programId)) {
      this.options.drop(this.wanted.id);
      this.wanted = null;
    }
    if (accepts(this.host.hass, this.appliance, id, el.value)) {
      this.choose(id, el.value);
      this.host.redraw(); // the line above the lists says it too
    } else {
      // The machine's lists are out of date: refresh them, and choose once it offers the value (retry), within 25 s.
      this.options.set(id, el.value, 25e3);
      this.wanted = { id, value: el.value, until: Date.now() + 25e3 };
      this.host.toast(say('Refreshing the machine’s settings…'));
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
      this.host.toast(say('The machine did not accept that setting'));
    } else if (accepts(hass, this.appliance, wanted.id, wanted.value)) {
      this.wanted = null;
      this.choose(wanted.id, wanted.value);
    }
  }
}
